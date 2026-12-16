import 'server-only';

import { after } from 'next/server';
import { DEFAULT_LOCALE } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import { fetchDeezerAlbumWithTracks } from './deezer';
import { fetchLastfmCuratedGenres } from './lastfm';
import { lookupMusicBrainzOriginalYearWithStatus } from './musicbrainz';

/**
 * Schedules post-response MusicBrainz original-year enrichment via Next.js `after()`
 * (with a detached-promise fallback outside request scopes) so album import and page
 * renders are never delayed by MusicBrainz latency or rate limiting.
 */
function scheduleOriginalYearEnrichment(albumId: string, artist: string, title: string): void {
  const runEnrichment = async () => {
    try {
      const result = await lookupMusicBrainzOriginalYearWithStatus(artist, title);
      if (result.status === 'error') {
        return;
      }

      const admin = createCatalogAdminClient();
      if (!admin) {
        return;
      }

      const checkedAt = new Date().toISOString();
      if (result.status === 'matched') {
        await admin
          .from('albums')
          .update({
            original_year: result.originalYear,
            musicbrainz_release_group_id: result.releaseGroupId,
            musicbrainz_checked_at: checkedAt,
          })
          .eq('id', albumId);
      } else {
        await admin
          .from('albums')
          .update({
            musicbrainz_checked_at: checkedAt,
          })
          .eq('id', albumId);
      }
    } catch {
      // Never propagate background enrichment failures.
    }
  };

  try {
    after(runEnrichment);
  } catch {
    void runEnrichment();
  }
}

export type ImportAlbumResult =
  | { ok: true; albumId: string; imported: boolean }
  | {
      ok: false;
      reason: 'invalid_id' | 'not_found' | 'not_configured' | 'upstream_error';
      message: string;
    };

/**
 * Parses a route parameter into a positive numeric Deezer album ID.
 */
export function parseDeezerIdParam(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d{1,15}$/.test(trimmed)) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

/**
 * Ensures an album from Deezer exists in our catalog tables (`albums`, `tracks`, `genres`,
 * `album_genres`), fetching from Deezer (and optionally Last.fm) on first use.
 *
 * Idempotent and safe under concurrent requests via `onConflict` upserts.
 */
async function getCatalogTranslator() {
  try {
    const locale = await getLocale();
    return getTranslator(locale, 'album');
  } catch {
    return getTranslator(DEFAULT_LOCALE, 'album');
  }
}

export async function importOrGetAlbumByDeezerId(deezerId: number): Promise<ImportAlbumResult> {
  const t = await getCatalogTranslator();
  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return {
      ok: false,
      reason: 'invalid_id',
      message: t('catalogInvalidAlbumId'),
    };
  }

  const admin = createCatalogAdminClient();
  if (!admin) {
    return {
      ok: false,
      reason: 'not_configured',
      message: t('catalogUnavailable'),
    };
  }

  // Fast path: already imported with at least one track (or trackless album) in a single query.
  const { data: existingAlbum } = await admin
    .from('albums')
    .select('id, track_count, tracks!tracks_album_id_fkey(id)')
    .eq('deezer_id', deezerId)
    .limit(1, { referencedTable: 'tracks' })
    .maybeSingle();

  if (existingAlbum) {
    if (existingAlbum.track_count === 0 || (existingAlbum.tracks?.length ?? 0) > 0) {
      return { ok: true, albumId: existingAlbum.id, imported: false };
    }
  }

  const deezerResult = await fetchDeezerAlbumWithTracks(deezerId);
  if (!deezerResult.ok) {
    return {
      ok: false,
      reason: deezerResult.reason === 'not_found' ? 'not_found' : 'upstream_error',
      message: deezerResult.message,
    };
  }

  const bundle = deezerResult.data;

  // Start optional Last.fm genre lookup in parallel with the album upsert so external HTTP I/O
  // overlaps with database writes.
  const curatedGenresPromise = fetchLastfmCuratedGenres(bundle.artist, bundle.title);

  // Upsert album (safe under concurrency via unique deezer_id).
  const { data: upsertedAlbum, error: albumError } = await admin
    .from('albums')
    .upsert(
      {
        deezer_id: bundle.deezerId,
        deezer_artist_id: bundle.artistDeezerId,
        title: bundle.title,
        artist: bundle.artist,
        year: bundle.year,
        cover_url: bundle.coverUrl,
        track_count: bundle.trackCount,
        deezer_url: bundle.deezerUrl,
      },
      { onConflict: 'deezer_id' },
    )
    .select('id')
    .single();

  if (albumError || !upsertedAlbum) {
    return {
      ok: false,
      reason: 'upstream_error',
      message: t('catalogSaveAlbumError'),
    };
  }

  const albumId = upsertedAlbum.id;

  // Run tracks upsert and genre enrichment/upserts concurrently; both only depend on `albumId`.
  const tracksPromise =
    bundle.tracks.length > 0
      ? admin.from('tracks').upsert(
          bundle.tracks.map((track) => ({
            album_id: albumId,
            deezer_id: track.deezerId,
            disc_number: track.discNumber,
            position: track.position,
            title: track.title,
            duration_s: track.durationS,
          })),
          {
            onConflict: 'album_id,disc_number,position',
          },
        )
      : Promise.resolve({ error: null });

  const genresPromise = (async () => {
    const curatedGenres = await curatedGenresPromise;

    // 1) Broad genres (from Deezer + parent genres required by curated Last.fm tags).
    const broadMap = new Map<
      string,
      { slug: string; name: string; source: 'deezer' | 'curated' }
    >();
    for (const genre of bundle.genres) {
      broadMap.set(genre.slug, { slug: genre.slug, name: genre.name, source: 'deezer' });
    }
    for (const fine of curatedGenres) {
      if (!broadMap.has(fine.parentSlug)) {
        broadMap.set(fine.parentSlug, {
          slug: fine.parentSlug,
          name: fine.parentName,
          source: 'curated',
        });
      }
    }

    const broadIdBySlug = new Map<string, string>();
    if (broadMap.size > 0) {
      const { data: upsertedBroad } = await admin
        .from('genres')
        .upsert(
          Array.from(broadMap.values()).map((g) => ({
            slug: g.slug,
            name: g.name,
            source: g.source,
          })),
          { onConflict: 'slug' },
        )
        .select('id, slug');

      for (const row of upsertedBroad ?? []) {
        broadIdBySlug.set(row.slug, row.id);
      }
    }

    // 2) Curated fine genres linked to their broad parent.
    const fineIdBySlug = new Map<string, string>();
    if (curatedGenres.length > 0) {
      const fineRows = curatedGenres
        .filter((fine) => fine.slug !== fine.parentSlug)
        .map((fine) => ({
          slug: fine.slug,
          name: fine.name,
          parent_id: broadIdBySlug.get(fine.parentSlug) ?? null,
          source: 'curated',
        }));

      if (fineRows.length > 0) {
        const { data: upsertedFine } = await admin
          .from('genres')
          .upsert(fineRows, { onConflict: 'slug' })
          .select('id, slug');

        for (const row of upsertedFine ?? []) {
          fineIdBySlug.set(row.slug, row.id);
        }
      }
    }

    // 3) Link album_genres (weight 0.50 for broad Deezer genres, 1.00 for curated fine genres).
    const albumGenreRows = new Map<
      string,
      { album_id: string; genre_id: string; weight: number }
    >();

    for (const genre of bundle.genres) {
      const genreId = broadIdBySlug.get(genre.slug);
      if (genreId) {
        albumGenreRows.set(genreId, { album_id: albumId, genre_id: genreId, weight: 0.5 });
      }
    }

    for (const fine of curatedGenres) {
      const genreId = fineIdBySlug.get(fine.slug) ?? broadIdBySlug.get(fine.slug);
      if (genreId) {
        albumGenreRows.set(genreId, { album_id: albumId, genre_id: genreId, weight: 1.0 });
      }
    }

    if (albumGenreRows.size > 0) {
      await admin.from('album_genres').upsert(Array.from(albumGenreRows.values()), {
        onConflict: 'album_id,genre_id',
      });
    }
  })();

  const [tracksResult] = await Promise.all([tracksPromise, genresPromise]);
  if (tracksResult.error) {
    return {
      ok: false,
      reason: 'upstream_error',
      message: t('catalogImportTracksError'),
    };
  }

  // Enrich original release year via MusicBrainz after the response is sent.
  scheduleOriginalYearEnrichment(albumId, bundle.artist, bundle.title);

  return { ok: true, albumId, imported: true };
}
