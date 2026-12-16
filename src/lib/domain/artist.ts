import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import { resolveAlbumYear } from '@/lib/domain/album';

export interface ArtistLadoBAlbum {
  id: string;
  deezerId: number;
  title: string;
  coverUrl: string | null;
  year: number | null;
  reviewCount: number;
  averageScore: number | null;
  viewerScore: number | null;
}

export interface ArtistDiscographyAlbum {
  deezerId: number;
  localAlbumId: string | null;
  title: string;
  coverUrl: string | null;
  year: number | null;
}

export interface ViewerArtistStats {
  ratedCount: number;
  averageScore: number;
  topAlbum: {
    id: string;
    title: string;
    score: number;
  };
}

export interface ArtistLocalAlbumMatch {
  albumId: string;
  originalYear: number | null;
}

const EDITION_KEYWORD_RE = new RegExp(
  [
    '\\bremaster(?:ed|izado|izada|izacao)?\\b',
    '\\b(?:super\\s+)?deluxe\\b',
    '\\bexpanded(?:\\s+edition)?\\b',
    '\\bspecial\\s+edition\\b',
    "\\bcollector'?s?\\s+edition\\b",
    '\\banniversary\\b',
    '\\bcomemorativ[ao]\\b',
    '\\bedicao\\s+(?:especial|deluxe|comemorativa|expandida|limitada|de\\s+luxo)\\b',
    '\\bversao\\s+(?:especial|deluxe|estendida|expandida)\\b',
    '\\blimited\\s+edition\\b',
    '\\bbonus\\s+tracks?(?:\\s+version)?\\b',
    '\\breissue\\b',
    '\\brelancamento\\b',
    '\\b(?:legacy|standard|complete|definitive|platinum|gold)\\s+edition\\b',
    '\\bdigital\\s+master\\b',
    '\\b(?:19|20)\\d{2}\\s+(?:(?:stereo|mono)\\s+)?mix\\b',
    '^\\s*(?:explicit|clean|mono|stereo)\\s*$',
  ].join('|'),
);

const TRAILING_BRACKETED_RE = /\s*(?:\(([^()]*)\)|\[([^\[\]]*)\])\s*$/;
const TRAILING_DASH_RE = /\s+[-–—]\s+([^-–—]+)\s*$/;

/**
 * Parses a route parameter into a positive safe integer Deezer artist ID.
 */
export function parseDeezerArtistIdParam(raw: string): number | null {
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
 * Normalizes an album title for discography deduplication:
 * case/diacritics-insensitive, stripping trailing edition/remaster/deluxe suffixes.
 */
export function normalizeDiscographyTitle(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) {
    return '';
  }

  let current = base;

  while (true) {
    const bracketMatch = current.match(TRAILING_BRACKETED_RE);
    if (bracketMatch) {
      const inner = (bracketMatch[1] ?? bracketMatch[2] ?? '').trim();
      if (inner && EDITION_KEYWORD_RE.test(inner)) {
        const next = current.slice(0, bracketMatch.index).trim();
        if (next) {
          current = next;
          continue;
        }
      }
    }

    const dashMatch = current.match(TRAILING_DASH_RE);
    if (dashMatch) {
      const suffix = (dashMatch[1] ?? '').trim();
      if (suffix && EDITION_KEYWORD_RE.test(suffix)) {
        const next = current.slice(0, dashMatch.index).trim();
        if (next) {
          current = next;
          continue;
        }
      }
    }

    break;
  }

  return current.replace(/\s+/g, ' ').trim();
}

/**
 * Comparator for sorting artist albums by release year descending (nulls last),
 * breaking ties deterministically by title ascending.
 */
export function compareAlbumsByYearDesc(
  a: { year: number | null; title: string },
  b: { year: number | null; title: string },
): number {
  if (a.year !== null && b.year !== null && a.year !== b.year) {
    return b.year - a.year;
  }
  if (a.year !== null && b.year === null) {
    return -1;
  }
  if (a.year === null && b.year !== null) {
    return 1;
  }
  return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
}

/**
 * Sorts albums already on Lado B by year descending (nulls last).
 */
export function sortArtistLadoBAlbums(albums: readonly ArtistLadoBAlbum[]): ArtistLadoBAlbum[] {
  return [...albums].sort(compareAlbumsByYearDesc);
}

/**
 * Computes the viewer's personal stats for an artist across albums they have rated.
 * Returns null if the viewer has not rated any album by this artist.
 */
export function computeViewerArtistStats(
  albums: readonly Pick<ArtistLadoBAlbum, 'id' | 'title' | 'year' | 'viewerScore'>[],
): ViewerArtistStats | null {
  const rated = albums.filter(
    (album): album is Pick<ArtistLadoBAlbum, 'id' | 'title' | 'year'> & { viewerScore: number } =>
      album.viewerScore !== null && Number.isFinite(album.viewerScore),
  );

  if (rated.length === 0) {
    return null;
  }

  let sum = 0;
  let top = rated[0]!;

  for (const album of rated) {
    sum += album.viewerScore;

    const isHigherScore = album.viewerScore > top.viewerScore;
    const isSameScore = album.viewerScore === top.viewerScore;
    const isNewerTieBreak =
      isSameScore &&
      ((album.year !== null && top.year === null) ||
        (album.year !== null && top.year !== null && album.year > top.year) ||
        (album.year === top.year &&
          album.title.localeCompare(top.title, 'pt-BR', { sensitivity: 'base' }) < 0));

    if (isHigherScore || isNewerTieBreak) {
      top = album;
    }
  }

  return {
    ratedCount: rated.length,
    averageScore: sum / rated.length,
    topAlbum: {
      id: top.id,
      title: top.title,
      score: top.viewerScore,
    },
  };
}

function isOlderThan(candidate: DeezerArtistAlbum, existing: DeezerArtistAlbum): boolean {
  if (candidate.year !== null && existing.year === null) {
    return true;
  }
  if (candidate.year !== null && existing.year !== null && candidate.year < existing.year) {
    return true;
  }
  return false;
}

/**
 * Filters a Deezer artist's releases to full studio/live albums (`recordType === 'album'`)
 * and deduplicates reissues/remasters by normalized title, keeping the oldest (or first on ties).
 */
export function dedupeArtistDeezerAlbums(
  deezerAlbums: readonly DeezerArtistAlbum[],
): DeezerArtistAlbum[] {
  const byKey = new Map<string, DeezerArtistAlbum>();

  for (const album of deezerAlbums) {
    if (album.recordType.trim().toLowerCase() !== 'album') {
      continue;
    }

    const key = normalizeDiscographyTitle(album.title);
    if (!key) {
      continue;
    }

    const existing = byKey.get(key);
    if (!existing || isOlderThan(album, existing)) {
      byKey.set(key, album);
    }
  }

  return Array.from(byKey.values());
}

/**
 * Builds the remaining "Discografia" list:
 * - Only `recordType === 'album'`
 * - Deduplicated by normalized title (keeping oldest/first)
 * - Excludes albums already shown in "No Lado B" (by Deezer ID or normalized title)
 * - Enriches already-imported albums with local UUID and canonical year
 * - Sorted by year descending (nulls last)
 */
export function buildArtistDiscography(
  deezerAlbums: readonly DeezerArtistAlbum[],
  shownInLadoB: readonly Pick<ArtistLadoBAlbum, 'deezerId' | 'title'>[],
  localMatchesByDeezerId?: ReadonlyMap<number, ArtistLocalAlbumMatch>,
): ArtistDiscographyAlbum[] {
  const shownDeezerIds = new Set<number>(shownInLadoB.map((album) => album.deezerId));
  const shownNormalizedTitles = new Set<string>(
    shownInLadoB.map((album) => normalizeDiscographyTitle(album.title)).filter(Boolean),
  );

  const deduped = dedupeArtistDeezerAlbums(deezerAlbums);

  return deduped
    .filter((album) => {
      if (shownDeezerIds.has(album.id)) {
        return false;
      }
      const key = normalizeDiscographyTitle(album.title);
      return !shownNormalizedTitles.has(key);
    })
    .map((album) => {
      const localMatch = localMatchesByDeezerId?.get(album.id);
      return {
        deezerId: album.id,
        localAlbumId: localMatch?.albumId ?? null,
        title: album.title,
        coverUrl: album.coverUrl,
        year: resolveAlbumYear({
          originalYear: localMatch?.originalYear,
          year: album.year,
        }),
      };
    })
    .sort(compareAlbumsByYearDesc);
}
