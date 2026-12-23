import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  searchDeezerAlbums,
  searchDeezerArtists,
  searchDeezerTracks,
  type DeezerResult,
} from '@/lib/catalog/deezer';
import type {
  DeezerAlbumSearchItem,
  DeezerArtistSearchItem,
  DeezerTrackSearchItem,
} from '@/lib/catalog/deezer-types';
import { getViewerMatchesByDeezerIds } from '@/lib/data/albums';
import { getFollowingIdSet } from '@/lib/data/profiles';
import { resolveAlbumYear } from '@/lib/domain/album';
import { isQueueItemVisible } from '@/lib/domain/listen-queue';
import {
  dedupeSongs,
  isHandleOnlySearch,
  isSimilarResult,
  normalizeSearchQuery,
  orderSearchSections,
  pickSearchArtistMatches,
  type SearchSectionKey,
  type SearchTab,
} from '@/lib/domain/search';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';

export interface SearchAlbumState {
  albumId: string;
  score: number | null;
  originalYear: number | null;
  inQueue: boolean;
}

export interface SearchAlbumItem {
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  localAlbumId: string | null;
  viewerScore: number | null;
  inQueue: boolean;
}

export interface SearchPersonItem {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  isFollowing: boolean;
}

export type SourceResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string }
  | { status: 'skipped' };

export interface UnifiedSearchData {
  query: string;
  tab: SearchTab;
  handleOnly: boolean;
  artists: SourceResult<DeezerArtistSearchItem[]>;
  albums: SourceResult<{ items: SearchAlbumItem[]; hasSimilar: boolean }>;
  songs: SourceResult<{ items: DeezerTrackSearchItem[]; hasSimilar: boolean }>;
  people: SourceResult<SearchPersonItem[]>;
  sectionOrder: SearchSectionKey[];
  peopleFirst: boolean;
  songsBeforeAlbums: boolean;
  allFailed: boolean;
}

/**
 * Batched lookup of local album metadata, viewer score, and visible queue membership
 * for a list of Deezer album IDs (at most 2 PostgREST queries, no N+1).
 */
export async function getSearchAlbumStates(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  deezerIds: readonly number[],
): Promise<Map<number, SearchAlbumState>> {
  const matches = await getViewerMatchesByDeezerIds(supabase, viewerId, deezerIds);
  if (matches.size === 0) {
    return new Map();
  }

  const albumIds = Array.from(new Set(Array.from(matches.values()).map((m) => m.albumId)));
  const { data: queueRows } = await supabase
    .from('listen_queue')
    .select('album_id, added_at')
    .eq('user_id', viewerId)
    .in('album_id', albumIds);

  const visibleQueueAlbumIds = new Set<string>();
  const reviewCreatedAtByAlbumId = new Map<string, string | null>();
  for (const match of matches.values()) {
    reviewCreatedAtByAlbumId.set(match.albumId, match.reviewCreatedAt);
  }

  for (const row of queueRows ?? []) {
    const reviewCreatedAt = reviewCreatedAtByAlbumId.get(row.album_id) ?? null;
    if (isQueueItemVisible(row.added_at, reviewCreatedAt)) {
      visibleQueueAlbumIds.add(row.album_id);
    }
  }

  const states = new Map<number, SearchAlbumState>();
  for (const [deezerId, match] of matches.entries()) {
    states.set(deezerId, {
      albumId: match.albumId,
      score: match.score,
      originalYear: match.originalYear,
      inQueue: visibleQueueAlbumIds.has(match.albumId),
    });
  }

  return states;
}

async function searchPeople(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  rawQuery: string,
  maxResults: number,
): Promise<{ ok: true; data: SearchPersonItem[] } | { ok: false; message: string }> {
  const peopleQuery = normalizeSearchQuery(rawQuery);
  if (!peopleQuery) {
    return { ok: true, data: [] };
  }

  const { data, error } = await supabase.rpc('search_profiles', {
    search_query: peopleQuery,
    max_results: maxResults,
  });

  if (error) {
    const locale = await getLocale();
    const t = getTranslator(locale, 'search');
    return { ok: false, message: t('peopleError') };
  }

  const filtered = (data ?? []).filter(
    (person) => person.id !== viewerId && Boolean(person.username),
  );
  const followingSet = await getFollowingIdSet(
    supabase,
    viewerId,
    filtered.map((person) => person.id),
  );

  return {
    ok: true,
    data: filtered.map((person) => ({
      id: person.id,
      username: person.username,
      displayName: person.display_name,
      avatarUrl: person.avatar_url,
      avatarColor: person.avatar_color,
      isFollowing: followingSet.has(person.id),
    })),
  };
}

function mapAlbumsWithStates(
  rawAlbums: readonly DeezerAlbumSearchItem[],
  states: ReadonlyMap<number, SearchAlbumState>,
): SearchAlbumItem[] {
  return rawAlbums.map((album) => {
    const state = states.get(album.deezerId);
    return {
      deezerId: album.deezerId,
      title: album.title,
      artist: album.artist,
      year: resolveAlbumYear({
        originalYear: state?.originalYear,
        year: album.year,
      }),
      coverUrl: album.coverUrl,
      localAlbumId: state?.albumId ?? null,
      viewerScore: state?.score ?? null,
      inQueue: state?.inQueue ?? false,
    };
  });
}

/**
 * Runs the unified search across Deezer (artists, albums, songs) and Supabase (people)
 * concurrently, returning per-source success or error states so one failing source does not
 * break the others.
 */
export async function runUnifiedSearch(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  query: string,
  tab: SearchTab,
): Promise<UnifiedSearchData> {
  const handleOnly = isHandleOnlySearch(query);
  const fetchArtists = tab === 'tudo' && !handleOnly;
  const fetchAlbums = tab === 'albuns' || (tab === 'tudo' && !handleOnly);
  const fetchSongs = tab === 'musicas' || (tab === 'tudo' && !handleOnly);
  const fetchPeople = tab === 'pessoas' || tab === 'tudo';

  const peopleLimit = tab === 'pessoas' ? 20 : 10;

  const [artistsRes, albumsRes, songsRes, peopleRes]: [
    DeezerResult<DeezerArtistSearchItem[]> | null,
    DeezerResult<DeezerAlbumSearchItem[]> | null,
    DeezerResult<DeezerTrackSearchItem[]> | null,
    { ok: true; data: SearchPersonItem[] } | { ok: false; message: string } | null,
  ] = await Promise.all([
    fetchArtists ? searchDeezerArtists(query, 5) : Promise.resolve(null),
    fetchAlbums ? searchDeezerAlbums(query, 15) : Promise.resolve(null),
    fetchSongs ? searchDeezerTracks(query, 15) : Promise.resolve(null),
    fetchPeople ? searchPeople(supabase, viewerId, query, peopleLimit) : Promise.resolve(null),
  ]);

  let albumsSource: SourceResult<{ items: SearchAlbumItem[]; hasSimilar: boolean }> = {
    status: 'skipped',
  };
  let rawAlbumsForArtist: DeezerAlbumSearchItem[] = [];

  if (albumsRes) {
    if (!albumsRes.ok) {
      albumsSource = { status: 'error', message: albumsRes.message };
    } else {
      rawAlbumsForArtist = albumsRes.data;
      const hasSimilar = albumsRes.data.some((album) =>
        isSimilarResult(query, [album.title, album.artist]),
      );
      const shouldResolveStates =
        albumsRes.data.length > 0 && (tab === 'albuns' || hasSimilar);
      const states = shouldResolveStates
        ? await getSearchAlbumStates(
            supabase,
            viewerId,
            albumsRes.data.map((album) => album.deezerId),
          )
        : new Map<number, SearchAlbumState>();

      albumsSource = {
        status: 'ok',
        data: {
          items: mapAlbumsWithStates(albumsRes.data, states),
          hasSimilar,
        },
      };
    }
  }

  let artistsSource: SourceResult<DeezerArtistSearchItem[]> = { status: 'skipped' };
  if (artistsRes) {
    if (!artistsRes.ok) {
      artistsSource = { status: 'error', message: artistsRes.message };
    } else {
      artistsSource = {
        status: 'ok',
        data: pickSearchArtistMatches(query, artistsRes.data, rawAlbumsForArtist),
      };
    }
  }

  let songsSource: SourceResult<{ items: DeezerTrackSearchItem[]; hasSimilar: boolean }> = {
    status: 'skipped',
  };
  if (songsRes) {
    if (!songsRes.ok) {
      songsSource = { status: 'error', message: songsRes.message };
    } else {
      const hasSimilar = songsRes.data.some((song) =>
        isSimilarResult(query, [song.title, song.artist]),
      );
      songsSource = {
        status: 'ok',
        data: {
          items: tab === 'tudo' ? dedupeSongs(songsRes.data, formatTrackDisplayTitle) : songsRes.data,
          hasSimilar,
        },
      };
    }
  }

  let peopleSource: SourceResult<SearchPersonItem[]> = { status: 'skipped' };
  if (peopleRes) {
    if (!peopleRes.ok) {
      peopleSource = { status: 'error', message: peopleRes.message };
    } else {
      peopleSource = { status: 'ok', data: peopleRes.data };
    }
  }

  const activeSources = [artistsSource, albumsSource, songsSource, peopleSource].filter(
    (source) => source.status !== 'skipped',
  );
  const allFailed =
    activeSources.length > 0 && activeSources.every((source) => source.status === 'error');

  const visibleArtists = artistsSource.status === 'ok' ? artistsSource.data : [];
  const visibleAlbums =
    albumsSource.status === 'ok' && albumsSource.data.hasSimilar ? albumsSource.data.items : [];
  const visibleSongs =
    songsSource.status === 'ok' && songsSource.data.hasSimilar ? songsSource.data.items : [];
  const visiblePeople = peopleSource.status === 'ok' ? peopleSource.data : [];

  const ordered = orderSearchSections({
    query,
    artistCount: visibleArtists.length,
    albums: visibleAlbums,
    songs: visibleSongs,
    people: visiblePeople,
    normalizeSongTitle: formatTrackDisplayTitle,
  });

  return {
    query,
    tab,
    handleOnly,
    artists: artistsSource,
    albums: albumsSource,
    songs: songsSource,
    people: peopleSource,
    sectionOrder: ordered.order,
    peopleFirst: ordered.peopleFirst,
    songsBeforeAlbums: ordered.songsBeforeAlbums,
    allFailed,
  };
}
