import 'server-only';

import { filterCuratedLastfmTags, type CuratedGenreMatch, type LastfmRawTag } from './genres';

const LASTFM_API_BASE = 'https://ws.audioscrobbler.com/2.0/';
const LASTFM_TIMEOUT_MS = 4000;

interface LastfmTopTagsResponse {
  error?: number;
  toptags?: {
    tag?: LastfmRawTag | LastfmRawTag[];
  };
}

/**
 * Optional fine-genre enrichment via Last.fm `album.getTopTags`.
 * Silently returns an empty list if LASTFM_API_KEY is unset or if Last.fm fails.
 */
export async function fetchLastfmCuratedGenres(
  artist: string,
  albumTitle: string,
  options?: { fetchImpl?: typeof fetch },
): Promise<CuratedGenreMatch[]> {
  const apiKey = process.env.LASTFM_API_KEY?.trim();
  if (!apiKey) {
    return [];
  }

  const cleanArtist = artist.trim();
  const cleanTitle = albumTitle.trim();
  if (!cleanArtist || !cleanTitle) {
    return [];
  }

  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  const params = new URLSearchParams({
    method: 'album.gettoptags',
    artist: cleanArtist,
    album: cleanTitle,
    api_key: apiKey,
    format: 'json',
    autocorrect: '1',
  });

  try {
    const response = await fetchImpl(`${LASTFM_API_BASE}?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(LASTFM_TIMEOUT_MS),
      cache: 'no-store',
    });

    if (!response.ok) {
      return [];
    }

    const payload = (await response.json()) as LastfmTopTagsResponse;
    if (payload.error || !payload.toptags?.tag) {
      return [];
    }

    const rawTags = Array.isArray(payload.toptags.tag)
      ? payload.toptags.tag
      : [payload.toptags.tag];

    return filterCuratedLastfmTags(rawTags);
  } catch {
    return [];
  }
}
