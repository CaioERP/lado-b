import 'server-only';

import {
  extractDeezerError,
  mapDeezerAlbumBundle,
  mapDeezerSearchResponse,
  type DeezerAlbumBundle,
  type DeezerAlbumSearchItem,
} from './deezer-types';

const DEEZER_API_BASE = 'https://api.deezer.com';
const DEEZER_TIMEOUT_MS = 8000;
const DEEZER_SEARCH_CACHE_SECONDS = 300;
const DEEZER_QUOTA_ERROR_CODE = 4;
const DEEZER_NOT_FOUND_ERROR_CODE = 800;

export type DeezerResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason: 'invalid_input' | 'not_found' | 'rate_limited' | 'timeout' | 'upstream_error';
      message: string;
    };

async function fetchDeezerJson(
  path: string,
  options?: { revalidateSeconds?: number },
): Promise<DeezerResult<unknown>> {
  const url = `${DEEZER_API_BASE}${path}`;

  try {
    const response = await fetch(url, {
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
        message: 'Álbum não encontrado no Deezer.',
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        reason: 'rate_limited',
        message: 'O catálogo do Deezer recebeu muitas buscas agora. Tente de novo em alguns segundos.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        reason: 'upstream_error',
        message: 'Não foi possível consultar o catálogo do Deezer agora. Tente novamente em instantes.',
      };
    }

    const payload: unknown = await response.json();
    const apiError = extractDeezerError(payload);

    if (apiError) {
      if (apiError.code === DEEZER_NOT_FOUND_ERROR_CODE) {
        return {
          ok: false,
          reason: 'not_found',
          message: 'Álbum não encontrado no Deezer.',
        };
      }

      if (apiError.code === DEEZER_QUOTA_ERROR_CODE) {
        return {
          ok: false,
          reason: 'rate_limited',
          message: 'O catálogo do Deezer está temporariamente ocupado. Tente de novo em instantes.',
        };
      }

      return {
        ok: false,
        reason: 'upstream_error',
        message: 'O Deezer retornou um erro ao buscar este conteúdo. Tente novamente em instantes.',
      };
    }

    return { ok: true, data: payload };
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      return {
        ok: false,
        reason: 'timeout',
        message: 'O catálogo do Deezer demorou demais para responder. Tente novamente.',
      };
    }

    return {
      ok: false,
      reason: 'upstream_error',
      message: 'Não foi possível conectar ao catálogo do Deezer agora. Tente novamente em instantes.',
    };
  }
}

/**
 * Searches albums on Deezer in a single request (no per-result fan-out), cached briefly
 * via Next's fetch cache.
 */
export async function searchDeezerAlbums(
  rawQuery: string,
  limit = 15,
): Promise<DeezerResult<DeezerAlbumSearchItem[]>> {
  const query = rawQuery.trim();
  if (!query) {
    return { ok: true, data: [] };
  }

  const boundedLimit = Math.min(25, Math.max(1, Math.trunc(limit)));
  const encodedQuery = encodeURIComponent(query);

  const response = await fetchDeezerJson(`/search/album?q=${encodedQuery}&limit=${boundedLimit}`, {
    revalidateSeconds: DEEZER_SEARCH_CACHE_SECONDS,
  });

  if (!response.ok) {
    return response;
  }

  return {
    ok: true,
    data: mapDeezerSearchResponse(response.data),
  };
}

/**
 * Fetches an album and all of its tracks (`/album/{id}` + `/album/{id}/tracks?limit=500`)
 * from Deezer.
 */
export async function fetchDeezerAlbumWithTracks(
  deezerId: number,
): Promise<DeezerResult<DeezerAlbumBundle>> {
  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return {
      ok: false,
      reason: 'invalid_input',
      message: 'Identificador de álbum inválido.',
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
      message: 'Álbum não encontrado no Deezer.',
    };
  }

  return { ok: true, data: bundle };
}
