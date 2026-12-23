import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import { lookupMusicBrainzArtistCatalog } from '@/lib/catalog/musicbrainz';
import type {
  ArtistCatalogRelease,
  ArtistCatalogState,
  ArtistCatalogStatus,
} from '@/lib/domain/artist';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/database.types';

export interface ArtistCatalogData extends ArtistCatalogState {
  deezerArtistId: number;
  musicbrainzArtistId: string | null;
  releases: ArtistCatalogRelease[];
}

export type ArtistCatalogReadResult =
  { ok: true; catalog: ArtistCatalogData | null } | { ok: false; catalog: null };

function parseCatalogStatus(value: unknown): ArtistCatalogStatus {
  if (value === 'ready' || value === 'not_found' || value === 'pending') {
    return value;
  }
  return 'pending';
}

function parseReleasesJson(raw: Json | null | undefined): ArtistCatalogRelease[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const parsed: ArtistCatalogRelease[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id.trim() : '';
    const title = typeof row.title === 'string' ? row.title.trim() : '';
    if (!id || !title) {
      continue;
    }
    const year = typeof row.year === 'number' && Number.isInteger(row.year) ? row.year : null;
    const primaryType = typeof row.primaryType === 'string' ? row.primaryType : '';
    const secondaryTypes = Array.isArray(row.secondaryTypes)
      ? row.secondaryTypes.filter((t): t is string => typeof t === 'string')
      : [];

    parsed.push({
      id,
      title,
      year,
      primaryType,
      secondaryTypes,
    });
  }

  return parsed;
}

/**
 * Reads an artist's cached MusicBrainz catalog using the user's RLS-scoped Supabase client.
 * Never throws: if the table does not exist yet or the query fails, treats it as missing data.
 */
export async function readArtistCatalog(
  supabase: SupabaseClient<Database>,
  deezerArtistId: number,
): Promise<ArtistCatalogReadResult> {
  try {
    const { data, error } = await supabase
      .from('artist_catalogs')
      .select('deezer_artist_id, musicbrainz_artist_id, releases, status, attempted_at, fetched_at')
      .eq('deezer_artist_id', deezerArtistId)
      .maybeSingle();

    if (error) {
      return { ok: false, catalog: null };
    }

    if (!data) {
      return { ok: true, catalog: null };
    }

    return {
      ok: true,
      catalog: {
        deezerArtistId: data.deezer_artist_id,
        musicbrainzArtistId: data.musicbrainz_artist_id,
        releases: parseReleasesJson(data.releases),
        status: parseCatalogStatus(data.status),
        attemptedAt: data.attempted_at,
        fetchedAt: data.fetched_at,
      },
    };
  } catch {
    return { ok: false, catalog: null };
  }
}

/**
 * Background task (called inside Next.js `after()`) that atomically reserves a fetch attempt
 * and queries MusicBrainz for the artist's release-groups.
 * Failures leave existing data intact; partial results are never stored as `ready`.
 */
export async function runArtistCatalogFetch(input: {
  deezerArtistId: number;
  artistName: string | null;
  deezerAlbums: readonly DeezerArtistAlbum[];
}): Promise<void> {
  try {
    const admin = createCatalogAdminClient();
    if (!admin) {
      return;
    }

    const { data: reserved, error: reserveError } = await admin.rpc(
      'reserve_artist_catalog_fetch',
      {
        p_deezer_artist_id: input.deezerArtistId,
      },
    );

    if (reserveError || !reserved) {
      return;
    }

    const deezerAlbumTitles = input.deezerAlbums
      .filter((album) => album.recordType.trim().toLowerCase() === 'album')
      .map((album) => album.title);

    const result = await lookupMusicBrainzArtistCatalog({
      deezerArtistId: input.deezerArtistId,
      artistName: input.artistName,
      deezerAlbumTitles,
    });

    if (result.status === 'ready') {
      await admin
        .from('artist_catalogs')
        .update({
          musicbrainz_artist_id: result.musicbrainzArtistId,
          releases: result.releases as unknown as NonNullable<Json>,
          status: 'ready',
          fetched_at: new Date().toISOString(),
        })
        .eq('deezer_artist_id', input.deezerArtistId);
      return;
    }

    if (result.status === 'not_found') {
      const fetchedAt = new Date().toISOString();
      // A failed revalidation must not discard a good catalog: only postpone its next refresh.
      await admin
        .from('artist_catalogs')
        .update({ fetched_at: fetchedAt })
        .eq('deezer_artist_id', input.deezerArtistId)
        .eq('status', 'ready');
      await admin
        .from('artist_catalogs')
        .update({ status: 'not_found', fetched_at: fetchedAt })
        .eq('deezer_artist_id', input.deezerArtistId)
        .neq('status', 'ready');
    }
  } catch {
    // Best-effort post-response enrichment; ignore errors silently.
  }
}
