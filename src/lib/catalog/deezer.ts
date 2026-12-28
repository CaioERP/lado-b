import 'server-only';

import { DEFAULT_LOCALE } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import {
  extractDeezerError,
  mapDeezerAlbumBundle,
  mapDeezerAlbumSummary,
  mapDeezerArtist,
  mapDeezerArtistAlbums,
  mapDeezerArtistSearchResponse,
  mapDeezerGenres,
  mapDeezerRelatedArtists,
  mapDeezerSearchResponse,
  mapDeezerTrackSearchResponse,
  type DeezerAlbumBundle,
  type DeezerAlbumSearchItem,
  type DeezerTrackSearchItem,
  type DeezerAlbumSummary,
  type DeezerArtist,
  type DeezerArtistAlbum,
  type DeezerArtistSearchItem,
  type DeezerGenreEntry,
  type DeezerRelatedArtist,
} from './deezer-types';

const DEEZER_API_BASE = 'https://api.deezer.com';
const DEEZER_TIMEOUT_MS = 8000;
const DEEZER_SEARCH_CACHE_SECONDS = 300;
const DEEZER_DISCOVERY_CACHE_SECONDS = 604800; // 7 days
const DEEZER_QUOTA_ERROR_CODE = 4;
const DEEZER_NOT_FOUND_ERROR_CODE = 800;

export type DeezerResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason: 'invalid_input' | 'not_found' | 'rate_limited' | 'timeout' | 'upstream_error';
      message: string;
    };

async function getCatalogTranslator() {
  try {
    const locale = await getLocale();
    return getTranslator(locale, 'album');
  } catch {
    return getTranslator(DEFAULT_LOCALE, 'album');
  }
}

export interface DeezerCatalog {
  searchDeezerAlbums(
    rawQuery: string,
    limit?: number,
  ): Promise<DeezerResult<DeezerAlbumSearchItem[]>>;
  searchDeezerArtists(
    rawQuery: string,
    limit?: number,
  ): Promise<DeezerResult<DeezerArtistSearchItem[]>>;
  fetchDeezerAlbumWithTracks(deezerId: number): Promise<DeezerResult<DeezerAlbumBundle>>;
  fetchDeezerRelatedArtists(
    artistId: number,
    limit?: number,
  ): Promise<DeezerResult<DeezerRelatedArtist[]>>;
  fetchDeezerArtistAlbums(
    artistId: number,
    limit?: number,
  ): Promise<DeezerResult<DeezerArtistAlbum[]>>;
  fetchDeezerArtist(artistId: number): Promise<DeezerResult<DeezerArtist>>;
  fetchDeezerArtistFans(artistId: number): Promise<DeezerResult<number>>;
  fetchDeezerGenres(): Promise<DeezerResult<DeezerGenreEntry[]>>;
  fetchDeezerAlbumSummary(deezerId: number): Promise<DeezerResult<DeezerAlbumSummary>>;
  searchDeezerTracks(
    rawQuery: string,
    limit?: number,
  ): Promise<DeezerResult<DeezerTrackSearchItem[]>>;
}

export function createDeezerCatalog(fetchImpl?: typeof fetch): DeezerCatalog {
  async function fetchDeezerJson(
    path: string,
    options?: { revalidateSeconds?: number },
  ): Promise<DeezerResult<unknown>> {
    const url = `${DEEZER_API_BASE}${path}`;
    const t = await getCatalogTranslator();
    const activeFetch = fetchImpl ?? globalThis.fetch;

    try {
      const response = await activeFetch(url, {
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(DEEZER_TIMEOUT_MS),
        ...(options?.revalidateSeconds
          ? { next: { revalidate: options.revalidateSeconds } }
          : { cache: 'no-store' }),
      });

      if (response.status === 404) {
        return {
          ok: false,
          reason: 'not_found',
          message: t('catalogAlbumNotFound'),
        };
      }

      if (response.status === 429) {
        return {
          ok: false,
          reason: 'rate_limited',
          message: t('catalogRateLimited'),
        };
      }

      if (!response.ok) {
        return {
          ok: false,
          reason: 'upstream_error',
          message: t('catalogFetchError'),
        };
      }

      const payload: unknown = await response.json();
      const apiError = extractDeezerError(payload);

      if (apiError) {
        if (apiError.code === DEEZER_NOT_FOUND_ERROR_CODE) {
          return {
            ok: false,
            reason: 'not_found',
            message: t('catalogAlbumNotFound'),
          };
        }

        if (apiError.code === DEEZER_QUOTA_ERROR_CODE) {
          return {
            ok: false,
            reason: 'rate_limited',
            message: t('catalogBusy'),
          };
        }

        return {
          ok: false,
          reason: 'upstream_error',
          message: t('catalogApiError'),
        };
      }

      return { ok: true, data: payload };
    } catch (error) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        return {
          ok: false,
          reason: 'timeout',
          message: t('catalogTimeout'),
        };
      }

      return {
        ok: false,
        reason: 'upstream_error',
        message: t('catalogConnectError'),
      };
    }
  }

  return {
    async searchDeezerAlbums(rawQuery, limit = 15) {
      const query = rawQuery.trim();
      if (!query) {
        return { ok: true, data: [] };
      }

      const boundedLimit = Math.min(25, Math.max(1, Math.trunc(limit)));
      const encodedQuery = encodeURIComponent(query);

      const response = await fetchDeezerJson(
        `/search/album?q=${encodedQuery}&limit=${boundedLimit}`,
        {
          revalidateSeconds: DEEZER_SEARCH_CACHE_SECONDS,
        },
      );

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        data: mapDeezerSearchResponse(response.data),
      };
    },

    async searchDeezerArtists(rawQuery, limit = 5) {
      const query = rawQuery.trim();
      if (!query) {
        return { ok: true, data: [] };
      }

      const boundedLimit = Math.min(10, Math.max(1, Math.trunc(limit)));
      const encodedQuery = encodeURIComponent(query);

      const response = await fetchDeezerJson(
        `/search/artist?q=${encodedQuery}&limit=${boundedLimit}`,
        {
          revalidateSeconds: DEEZER_SEARCH_CACHE_SECONDS,
        },
      );

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        data: mapDeezerArtistSearchResponse(response.data),
      };
    },

    async fetchDeezerAlbumWithTracks(deezerId) {
      const t = await getCatalogTranslator();
      if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
        return {
          ok: false,
          reason: 'invalid_input',
          message: t('catalogInvalidAlbumId'),
        };
      }

      const [albumResult, tracksResult] = await Promise.all([
        fetchDeezerJson(`/album/${deezerId}`),
        fetchDeezerJson(`/album/${deezerId}/tracks?limit=500`),
      ]);

      if (!albumResult.ok) {
        return albumResult;
      }

      const bundle = mapDeezerAlbumBundle(
        albumResult.data,
        tracksResult.ok ? tracksResult.data : null,
      );

      if (!bundle) {
        return {
          ok: false,
          reason: 'not_found',
          message: t('catalogAlbumNotFound'),
        };
      }

      return { ok: true, data: bundle };
    },

    async fetchDeezerRelatedArtists(artistId, limit = 20) {
      if (!Number.isSafeInteger(artistId) || artistId <= 0) {
        const t = await getCatalogTranslator();
        return {
          ok: false,
          reason: 'invalid_input',
          message: t('catalogInvalidArtistId'),
        };
      }

      const boundedLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
      const response = await fetchDeezerJson(`/artist/${artistId}/related?limit=${boundedLimit}`, {
        revalidateSeconds: DEEZER_DISCOVERY_CACHE_SECONDS,
      });

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        data: mapDeezerRelatedArtists(response.data),
      };
    },

    async fetchDeezerArtistAlbums(artistId, limit = 50) {
      if (!Number.isSafeInteger(artistId) || artistId <= 0) {
        const t = await getCatalogTranslator();
        return {
          ok: false,
          reason: 'invalid_input',
          message: t('catalogInvalidArtistId'),
        };
      }

      const boundedLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
      const response = await fetchDeezerJson(`/artist/${artistId}/albums?limit=${boundedLimit}`, {
        revalidateSeconds: DEEZER_DISCOVERY_CACHE_SECONDS,
      });

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        data: mapDeezerArtistAlbums(response.data),
      };
    },

    async fetchDeezerArtist(artistId) {
      if (!Number.isSafeInteger(artistId) || artistId <= 0) {
        const t = await getCatalogTranslator();
        return {
          ok: false,
          reason: 'invalid_input',
          message: t('catalogInvalidArtistId'),
        };
      }

      const response = await fetchDeezerJson(`/artist/${artistId}`, {
        revalidateSeconds: DEEZER_DISCOVERY_CACHE_SECONDS,
      });

      if (!response.ok) {
        return response;
      }

      const artist = mapDeezerArtist(response.data);
      if (!artist) {
        const t = await getCatalogTranslator();
        return {
          ok: false,
          reason: 'not_found',
          message: t('catalogArtistNotFound'),
        };
      }

      return { ok: true, data: artist };
    },

    async fetchDeezerArtistFans(artistId) {
      if (!Number.isSafeInteger(artistId) || artistId <= 0) {
        const t = await getCatalogTranslator();
        return {
          ok: false,
          reason: 'invalid_input',
          message: t('catalogInvalidArtistId'),
        };
      }

      const response = await fetchDeezerJson(`/artist/${artistId}`, {
        revalidateSeconds: DEEZER_DISCOVERY_CACHE_SECONDS,
      });
      if (!response.ok) {
        return response;
      }

      const payload = response.data as { nb_fan?: unknown };
      const fans = typeof payload.nb_fan === 'number' ? payload.nb_fan : Number(payload.nb_fan);
      if (!Number.isFinite(fans) || fans < 0) {
        const t = await getCatalogTranslator();
        return { ok: false, reason: 'upstream_error', message: t('catalogUnexpectedResponse') };
      }
      return { ok: true, data: Math.round(fans) };
    },

    async fetchDeezerGenres() {
      const response = await fetchDeezerJson('/genre', {
        revalidateSeconds: DEEZER_DISCOVERY_CACHE_SECONDS,
      });

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        data: mapDeezerGenres(response.data),
      };
    },

    async fetchDeezerAlbumSummary(deezerId) {
      const t = await getCatalogTranslator();
      if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
        return {
          ok: false,
          reason: 'invalid_input',
          message: t('catalogInvalidAlbumId'),
        };
      }

      const response = await fetchDeezerJson(`/album/${deezerId}`, {
        revalidateSeconds: DEEZER_DISCOVERY_CACHE_SECONDS,
      });

      if (!response.ok) {
        return response;
      }

      const summary = mapDeezerAlbumSummary(response.data);
      if (!summary) {
        return {
          ok: false,
          reason: 'not_found',
          message: t('catalogAlbumNotFound'),
        };
      }

      return { ok: true, data: summary };
    },

    async searchDeezerTracks(rawQuery, limit = 15) {
      const query = rawQuery.trim();
      if (!query) {
        return { ok: true, data: [] };
      }

      const boundedLimit = Math.min(25, Math.max(1, Math.trunc(limit)));
      const encodedQuery = encodeURIComponent(query);

      const response = await fetchDeezerJson(
        `/search/track?q=${encodedQuery}&limit=${boundedLimit}`,
        {
          revalidateSeconds: DEEZER_SEARCH_CACHE_SECONDS,
        },
      );

      if (!response.ok) {
        return response;
      }

      return {
        ok: true,
        data: mapDeezerTrackSearchResponse(response.data),
      };
    },
  };
}

const defaultCatalog = createDeezerCatalog();

/**
 * Searches albums on Deezer in a single request (no per-result fan-out), cached briefly
 * via Next's fetch cache.
 */
export async function searchDeezerAlbums(
  rawQuery: string,
  limit = 15,
): Promise<DeezerResult<DeezerAlbumSearchItem[]>> {
  return defaultCatalog.searchDeezerAlbums(rawQuery, limit);
}

/**
 * Searches artists on Deezer (`/search/artist`) in a single request, cached briefly like album
 * search. Used to surface a matching artist above album results.
 */
export async function searchDeezerArtists(
  rawQuery: string,
  limit = 5,
): Promise<DeezerResult<DeezerArtistSearchItem[]>> {
  return defaultCatalog.searchDeezerArtists(rawQuery, limit);
}

/**
 * Fetches an album and all of its tracks (`/album/{id}` + `/album/{id}/tracks?limit=500`)
 * from Deezer.
 */
export async function fetchDeezerAlbumWithTracks(
  deezerId: number,
): Promise<DeezerResult<DeezerAlbumBundle>> {
  return defaultCatalog.fetchDeezerAlbumWithTracks(deezerId);
}

/**
 * Fetches related artists for an artist ID (`/artist/{id}/related?limit=20`),
 * cached for 7 days via Next's fetch cache.
 */
export async function fetchDeezerRelatedArtists(
  artistId: number,
  limit = 20,
): Promise<DeezerResult<DeezerRelatedArtist[]>> {
  return defaultCatalog.fetchDeezerRelatedArtists(artistId, limit);
}

/**
 * Fetches albums for an artist ID (`/artist/{id}/albums?limit=50`),
 * cached for 7 days via Next's fetch cache.
 */
export async function fetchDeezerArtistAlbums(
  artistId: number,
  limit = 50,
): Promise<DeezerResult<DeezerArtistAlbum[]>> {
  return defaultCatalog.fetchDeezerArtistAlbums(artistId, limit);
}

/**
 * Fetches basic artist profile metadata (`/artist/{id}` → `{ id, name, pictureUrl }`),
 * cached for 7 days via Next's fetch cache.
 */
export async function fetchDeezerArtist(artistId: number): Promise<DeezerResult<DeezerArtist>> {
  return defaultCatalog.fetchDeezerArtist(artistId);
}

/**
 * Fetches an artist's Deezer fan count (`/artist/{id}` → `nb_fan`), cached for 7 days.
 * Used to price friend recommendations, whose popularity isn't in the related-artists payload.
 */
export async function fetchDeezerArtistFans(artistId: number): Promise<DeezerResult<number>> {
  return defaultCatalog.fetchDeezerArtistFans(artistId);
}

/**
 * Fetches the Deezer top-level genre dictionary (`/genre`), cached for 7 days.
 */
export async function fetchDeezerGenres(): Promise<DeezerResult<DeezerGenreEntry[]>> {
  return defaultCatalog.fetchDeezerGenres();
}

/**
 * Fetches lightweight album metadata (`/album/{id}`), cached for 7 days,
 * used to resolve missing `deezer_artist_id` and friend-candidate popularity.
 */
export async function fetchDeezerAlbumSummary(
  deezerId: number,
): Promise<DeezerResult<DeezerAlbumSummary>> {
  return defaultCatalog.fetchDeezerAlbumSummary(deezerId);
}

/**
 * Searches tracks on Deezer in a single request (`/search/track`), cached briefly
 * via Next's fetch cache.
 */
export async function searchDeezerTracks(
  rawQuery: string,
  limit = 15,
): Promise<DeezerResult<DeezerTrackSearchItem[]>> {
  return defaultCatalog.searchDeezerTracks(rawQuery, limit);
}
