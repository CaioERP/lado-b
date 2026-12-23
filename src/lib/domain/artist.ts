import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import { resolveAlbumYear } from '@/lib/domain/album';

export const ARTIST_ALBUM_KINDS = ['studio', 'live', 'compilation', 'other'] as const;
export type ArtistAlbumKind = (typeof ARTIST_ALBUM_KINDS)[number];

export type ArtistDiscographySort = 'newest' | 'oldest' | 'popular';

export type ArtistCatalogStatus = 'pending' | 'ready' | 'not_found';

export interface ArtistCatalogRelease {
  id: string;
  title: string;
  year: number | null;
  primaryType: string;
  secondaryTypes: string[];
}

export interface ArtistCatalogState {
  status: ArtistCatalogStatus;
  attemptedAt: string | null;
  fetchedAt: string | null;
}

export interface ArtistDiscographyItem {
  deezerId: number;
  localAlbumId: string | null;
  title: string;
  coverUrl: string | null;
  year: number | null;
  kind: ArtistAlbumKind;
  fans: number;
  viewerScore: number | null;
  inQueue: boolean;
}

export interface ArtistFriendReviewer {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface ArtistFriendReviewEntry extends ArtistFriendReviewer {
  score: number;
  createdAt: string;
}

export interface ArtistFriendAlbumInput {
  albumId: string;
  deezerId: number;
  title: string;
  coverUrl: string | null;
  year: number | null;
  fans: number;
  inQueue: boolean;
  viewerScore: number | null;
  reviews: readonly ArtistFriendReviewEntry[];
}

export interface ArtistFriendAlbumSummary {
  albumId: string;
  deezerId: number;
  title: string;
  coverUrl: string | null;
  year: number | null;
  fans: number;
  inQueue: boolean;
  viewerScore: number | null;
  friendCount: number;
  friendAverage: number;
  friends: ArtistFriendReviewer[];
}

export interface ArtistStarterSuggestion {
  deezerId: number;
  localAlbumId: string | null;
  title: string;
  coverUrl: string | null;
  year: number | null;
  friends: readonly ArtistFriendReviewer[];
  friendCount: number;
  friendAverage: number | null;
}

export interface ViewerArtistHeaderStats {
  ratedCount: number;
  averageScore: number;
}

export type FriendNamesDisplay =
  | { kind: 'one'; first: string }
  | { kind: 'two'; first: string; second: string }
  | { kind: 'three'; first: string; second: string; third: string }
  | { kind: 'many'; first: string; second: string; restCount: number };

export const ARTIST_CATALOG_PENDING_RETRY_MS = 10 * 60 * 1000;
export const ARTIST_CATALOG_READY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ARTIST_CATALOG_NOT_FOUND_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

const TITLE_LIVE_RE = /\b(ao vivo|live|acustico|unplugged|in concert)\b/;
const TITLE_COMPILATION_RE =
  /\b(coletanea|greatest hits|best of|the very best|essencial|essential|collection|anthology|antologia|o melhor de|as melhores|grandes sucessos)\b/;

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

function normalizeHeuristicTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Determines whether the artist catalog should be fetched (or retried) in the background.
 * - missing row -> true
 * - pending with attempted_at > 10 min ago -> true
 * - ready with fetched_at > 30 days ago -> true
 * - not_found with fetched_at (or attempted_at) > 7 days ago -> true
 */
export function shouldFetchArtistCatalog(
  catalog: ArtistCatalogState | null,
  nowMs: number = Date.now(),
): boolean {
  if (!catalog) {
    return true;
  }

  const parseTimestamp = (iso: string | null): number | null => {
    if (!iso) {
      return null;
    }
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
  };

  if (catalog.status === 'pending') {
    const attemptedMs = parseTimestamp(catalog.attemptedAt);
    if (attemptedMs === null) {
      return true;
    }
    return nowMs - attemptedMs > ARTIST_CATALOG_PENDING_RETRY_MS;
  }

  if (catalog.status === 'ready') {
    const fetchedMs = parseTimestamp(catalog.fetchedAt);
    if (fetchedMs === null) {
      return true;
    }
    return nowMs - fetchedMs > ARTIST_CATALOG_READY_TTL_MS;
  }

  const refMs = parseTimestamp(catalog.fetchedAt) ?? parseTimestamp(catalog.attemptedAt);
  if (refMs === null) {
    return true;
  }
  return nowMs - refMs > ARTIST_CATALOG_NOT_FOUND_TTL_MS;
}

/**
 * Maps a MusicBrainz release-group's primary/secondary types into our 4 discography buckets.
 * `Live` -> live; `Compilation` -> compilation; Album with no secondary types -> studio; rest -> other.
 */
export function classifyReleaseKind(
  release: Pick<ArtistCatalogRelease, 'primaryType' | 'secondaryTypes'>,
): ArtistAlbumKind {
  const secondary = new Set(
    release.secondaryTypes.map((value) => value.trim().toLowerCase()).filter(Boolean),
  );
  if (secondary.has('live')) {
    return 'live';
  }
  if (secondary.has('compilation')) {
    return 'compilation';
  }
  if (release.primaryType.trim().toLowerCase() === 'album' && secondary.size === 0) {
    return 'studio';
  }
  return 'other';
}

/**
 * Fallback classification from title keywords when no MusicBrainz release-group candidate exists.
 */
export function inferAlbumKindFromTitle(title: string): ArtistAlbumKind {
  const normalized = normalizeHeuristicTitle(title);
  if (!normalized) {
    return 'other';
  }
  if (TITLE_LIVE_RE.test(normalized)) {
    return 'live';
  }
  if (TITLE_COMPILATION_RE.test(normalized)) {
    return 'compilation';
  }
  return 'other';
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
 * Comparator for sorting artist albums by release year ascending (nulls last),
 * breaking ties deterministically by title ascending.
 */
export function compareAlbumsByYearAsc(
  a: { year: number | null; title: string },
  b: { year: number | null; title: string },
): number {
  if (a.year !== null && b.year !== null && a.year !== b.year) {
    return a.year - b.year;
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
 * Comparator for sorting artist albums by Deezer popularity descending,
 * then release year descending (nulls last), then title ascending.
 */
export function compareAlbumsByPopularity(
  a: { fans: number; year: number | null; title: string },
  b: { fans: number; year: number | null; title: string },
): number {
  if (a.fans !== b.fans) {
    return b.fans - a.fans;
  }
  return compareAlbumsByYearDesc(a, b);
}

/**
 * Counts albums per discography kind.
 */
export function getArtistDiscographyCounts(
  albums: readonly Pick<ArtistDiscographyItem, 'kind'>[],
): Record<ArtistAlbumKind, number> {
  const counts: Record<ArtistAlbumKind, number> = {
    studio: 0,
    live: 0,
    compilation: 0,
    other: 0,
  };

  for (const album of albums) {
    counts[album.kind] += 1;
  }

  return counts;
}

/**
 * Returns non-zero discography kinds in canonical display order.
 * UI hides the chip row when fewer than 2 kinds are present.
 */
export function getVisibleArtistKindChips(
  counts: Record<ArtistAlbumKind, number>,
): ArtistAlbumKind[] {
  return ARTIST_ALBUM_KINDS.filter((kind) => counts[kind] > 0);
}

/**
 * Resolves the initial active kind chip: Studio if non-empty, otherwise the first non-empty kind.
 */
export function resolveInitialArtistKind(counts: Record<ArtistAlbumKind, number>): ArtistAlbumKind {
  if (counts.studio > 0) {
    return 'studio';
  }
  return ARTIST_ALBUM_KINDS.find((kind) => counts[kind] > 0) ?? 'studio';
}

/**
 * Applies kind filtering and sorting to the artist's discography.
 * When `hasCatalogTypes` is false (catalog pending or not_found), returns all albums sorted by popularity.
 */
export function filterAndSortArtistDiscography(
  albums: readonly ArtistDiscographyItem[],
  options: {
    kind: ArtistAlbumKind;
    sort: ArtistDiscographySort;
    hasCatalogTypes: boolean;
  },
): ArtistDiscographyItem[] {
  if (!options.hasCatalogTypes) {
    return [...albums].sort(compareAlbumsByPopularity);
  }

  const filtered = albums.filter((album) => album.kind === options.kind);
  switch (options.sort) {
    case 'oldest':
      return filtered.sort(compareAlbumsByYearAsc);
    case 'popular':
      return filtered.sort(compareAlbumsByPopularity);
    case 'newest':
    default:
      return filtered.sort(compareAlbumsByYearDesc);
  }
}

/**
 * Summarizes visible friend reviews per album, strictly excluding `viewerId` from friend averages.
 * Sorted by friend average desc, then friend count desc, then title asc.
 */
export function summarizeArtistFriendAlbums(
  albums: readonly ArtistFriendAlbumInput[],
  viewerId: string,
): ArtistFriendAlbumSummary[] {
  const summaries: ArtistFriendAlbumSummary[] = [];

  for (const album of albums) {
    const byUser = new Map<string, ArtistFriendReviewEntry>();
    for (const review of album.reviews) {
      if (review.id === viewerId) {
        continue;
      }
      if (!Number.isFinite(review.score)) {
        continue;
      }
      if (!byUser.has(review.id)) {
        byUser.set(review.id, review);
      }
    }

    if (byUser.size === 0) {
      continue;
    }

    const orderedFriends = Array.from(byUser.values()).sort((a, b) => {
      const dateCmp = b.createdAt.localeCompare(a.createdAt);
      if (dateCmp !== 0) {
        return dateCmp;
      }
      const nameCmp = a.displayName.localeCompare(b.displayName, 'pt-BR', {
        sensitivity: 'base',
      });
      if (nameCmp !== 0) {
        return nameCmp;
      }
      return a.username.localeCompare(b.username, 'pt-BR', { sensitivity: 'base' });
    });

    const sum = orderedFriends.reduce((acc, item) => acc + item.score, 0);
    const friendCount = orderedFriends.length;

    summaries.push({
      albumId: album.albumId,
      deezerId: album.deezerId,
      title: album.title,
      coverUrl: album.coverUrl,
      year: album.year,
      fans: album.fans,
      inQueue: album.inQueue,
      viewerScore: album.viewerScore,
      friendCount,
      friendAverage: sum / friendCount,
      friends: orderedFriends.map(({ id, username, displayName, avatarUrl, avatarColor }) => ({
        id,
        username,
        displayName,
        avatarUrl,
        avatarColor,
      })),
    });
  }

  return summaries.sort((a, b) => {
    if (a.friendAverage !== b.friendAverage) {
      return b.friendAverage - a.friendAverage;
    }
    if (a.friendCount !== b.friendCount) {
      return b.friendCount - a.friendCount;
    }
    return a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
  });
}

/**
 * Formats a list of friend names into structured parts for localized rendering:
 * - 1: "Nina"
 * - 2: "Nina e Léo"
 * - 3: "Nina, Léo e Bia"
 * - 4+: "Nina, Léo e mais 4"
 */
export function getFriendNamesDisplay(names: readonly string[]): FriendNamesDisplay | null {
  if (names.length === 0) {
    return null;
  }
  if (names.length === 1) {
    return { kind: 'one', first: names[0]! };
  }
  if (names.length === 2) {
    return { kind: 'two', first: names[0]!, second: names[1]! };
  }
  if (names.length === 3) {
    return { kind: 'three', first: names[0]!, second: names[1]!, third: names[2]! };
  }
  return {
    kind: 'many',
    first: names[0]!,
    second: names[1]!,
    restCount: names.length - 2,
  };
}

/**
 * Computes the viewer's header summary (rated album count and average score) for an artist.
 * Returns null if the viewer has no ratings for this artist.
 */
export function computeViewerArtistHeaderStats(
  scores: readonly (number | null | undefined)[],
): ViewerArtistHeaderStats | null {
  const valid = scores.filter(
    (score): score is number => typeof score === 'number' && Number.isFinite(score),
  );

  if (valid.length === 0) {
    return null;
  }

  const sum = valid.reduce((acc, score) => acc + score, 0);
  return {
    ratedCount: valid.length,
    averageScore: sum / valid.length,
  };
}

/**
 * Picks the "Comece por este" suggestion among albums the viewer has neither rated nor queued:
 * 1. Highest friend average -> more friend reviews -> more Deezer fans -> title asc
 * 2. Studio album with most Deezer fans (when catalog types are known: `kind === 'studio'`;
 *    when unknown: excludes titles that look like live/compilation albums) -> year desc -> title asc
 * Returns null when no candidate is eligible.
 */
export function pickArtistStarterAlbum(options: {
  discography: readonly ArtistDiscographyItem[];
  friendAlbums: readonly ArtistFriendAlbumSummary[];
  hasCatalogTypes: boolean;
}): ArtistStarterSuggestion | null {
  const { discography, friendAlbums, hasCatalogTypes } = options;

  const discoByAlbumId = new Map<string, ArtistDiscographyItem>();
  const discoByDeezerId = new Map<number, ArtistDiscographyItem>();
  for (const item of discography) {
    if (item.localAlbumId) {
      discoByAlbumId.set(item.localAlbumId, item);
    }
    if (!discoByDeezerId.has(item.deezerId)) {
      discoByDeezerId.set(item.deezerId, item);
    }
  }

  const eligibleFriends = friendAlbums
    .filter((album) => {
      const disco = discoByAlbumId.get(album.albumId) ?? discoByDeezerId.get(album.deezerId);
      const isRated =
        album.viewerScore !== null || (disco !== undefined && disco.viewerScore !== null);
      const isQueued = album.inQueue || (disco !== undefined && disco.inQueue);
      return !isRated && !isQueued;
    })
    .map((album) => {
      const disco = discoByAlbumId.get(album.albumId) ?? discoByDeezerId.get(album.deezerId);
      return {
        album,
        fans: Math.max(album.fans, disco?.fans ?? 0),
        year: album.year ?? disco?.year ?? null,
      };
    })
    .sort((a, b) => {
      if (a.album.friendAverage !== b.album.friendAverage) {
        return b.album.friendAverage - a.album.friendAverage;
      }
      if (a.album.friendCount !== b.album.friendCount) {
        return b.album.friendCount - a.album.friendCount;
      }
      if (a.fans !== b.fans) {
        return b.fans - a.fans;
      }
      return a.album.title.localeCompare(b.album.title, 'pt-BR', { sensitivity: 'base' });
    });

  const bestFriend = eligibleFriends[0];
  if (bestFriend) {
    return {
      deezerId: bestFriend.album.deezerId,
      localAlbumId: bestFriend.album.albumId,
      title: bestFriend.album.title,
      coverUrl: bestFriend.album.coverUrl,
      year: bestFriend.year,
      friends: bestFriend.album.friends,
      friendCount: bestFriend.album.friendCount,
      friendAverage: bestFriend.album.friendAverage,
    };
  }

  const eligibleStudio = discography
    .filter((album) => {
      if (album.viewerScore !== null || album.inQueue) {
        return false;
      }
      if (hasCatalogTypes) {
        return album.kind === 'studio';
      }
      return inferAlbumKindFromTitle(album.title) === 'other';
    })
    .sort(compareAlbumsByPopularity);

  const bestStudio = eligibleStudio[0];
  if (!bestStudio) {
    return null;
  }

  return {
    deezerId: bestStudio.deezerId,
    localAlbumId: bestStudio.localAlbumId,
    title: bestStudio.title,
    coverUrl: bestStudio.coverUrl,
    year: bestStudio.year,
    friends: [],
    friendCount: 0,
    friendAverage: null,
  };
}

// Legacy helpers kept until Stages 4-5 replace `src/lib/data/artists.ts` and `artista/[id]/page.tsx`.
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

export function sortArtistLadoBAlbums(albums: readonly ArtistLadoBAlbum[]): ArtistLadoBAlbum[] {
  return [...albums].sort(compareAlbumsByYearDesc);
}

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

export function buildArtistDiscography(
  deezerAlbums: readonly DeezerArtistAlbum[],
  shownInLadoB: readonly Pick<ArtistLadoBAlbum, 'deezerId' | 'title'>[],
  localMatchesByDeezerId?: ReadonlyMap<number, ArtistLocalAlbumMatch>,
) {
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
