import { formatTrackDisplayTitle } from './track-rating';

export interface TrackMatchCandidate {
  id: string;
  deezerId: number | null;
  title: string;
  durationS: number | null;
}

export interface TrackMatchHint {
  deezerTrackId: number | null;
  title: string | null;
  durationS: number | null;
}

const MAX_HINT_TITLE_LENGTH = 200;
const MAX_HINT_DURATION_S = 7200;

/**
 * Normalizes a track title for fuzzy matching: strips edition/remaster suffixes
 * (same helper as the tracklist display), strips diacritics (NFD), lowercases,
 * and collapses whitespace.
 */
export function normalizeTrackTitleForMatch(title: string): string {
  const display = formatTrackDisplayTitle(title);
  if (!display) {
    return '';
  }

  return display
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolves a song-search hint to an internal track ID on the album:
 * 1. Exact `deezerId` match first.
 * 2. Normalized-title match, breaking ties by smallest `|duration diff|`.
 * 3. `null` if no match.
 */
export function matchTrackForHint(
  tracks: readonly TrackMatchCandidate[],
  hint: TrackMatchHint,
): string | null {
  if (tracks.length === 0) {
    return null;
  }

  if (
    hint.deezerTrackId !== null &&
    Number.isSafeInteger(hint.deezerTrackId) &&
    hint.deezerTrackId > 0
  ) {
    const byDeezerId = tracks.find((track) => track.deezerId === hint.deezerTrackId);
    if (byDeezerId) {
      return byDeezerId.id;
    }
  }

  if (!hint.title) {
    return null;
  }

  const normalizedHint = normalizeTrackTitleForMatch(hint.title);
  if (!normalizedHint) {
    return null;
  }

  const titleMatches = tracks.filter(
    (track) => normalizeTrackTitleForMatch(track.title) === normalizedHint,
  );

  if (titleMatches.length === 0) {
    return null;
  }

  if (titleMatches.length === 1 || hint.durationS === null || !Number.isFinite(hint.durationS)) {
    return titleMatches[0]!.id;
  }

  const targetDuration = hint.durationS;
  let best = titleMatches[0]!;
  let bestDiff =
    best.durationS !== null && Number.isFinite(best.durationS)
      ? Math.abs(best.durationS - targetDuration)
      : Number.POSITIVE_INFINITY;

  for (let i = 1; i < titleMatches.length; i += 1) {
    const candidate = titleMatches[i]!;
    const diff =
      candidate.durationS !== null && Number.isFinite(candidate.durationS)
        ? Math.abs(candidate.durationS - targetDuration)
        : Number.POSITIVE_INFINITY;
    if (diff < bestDiff) {
      best = candidate;
      bestDiff = diff;
    }
  }

  return best.id;
}

/**
 * Validates and parses the song-search landing params (`faixa`, `t`, `d`):
 * - `faixa`: positive safe integer (Deezer track id)
 * - `t`: non-empty string up to 200 chars
 * - `d`: integer in [0, 7200] seconds
 */
export function parseTrackHintParams(params: {
  faixa?: string;
  t?: string;
  d?: string;
}): TrackMatchHint | null {
  let deezerTrackId: number | null = null;
  const rawFaixa = (params.faixa ?? '').trim();
  if (/^\d{1,15}$/.test(rawFaixa)) {
    const parsed = Number(rawFaixa);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      deezerTrackId = parsed;
    }
  }

  let title: string | null = null;
  const rawTitle = (params.t ?? '').trim();
  if (rawTitle.length > 0 && rawTitle.length <= MAX_HINT_TITLE_LENGTH) {
    title = rawTitle;
  }

  let durationS: number | null = null;
  const rawDuration = (params.d ?? '').trim();
  if (/^\d{1,4}$/.test(rawDuration)) {
    const parsed = Number(rawDuration);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_HINT_DURATION_S) {
      durationS = parsed;
    }
  }

  if (deezerTrackId === null && title === null) {
    return null;
  }

  return { deezerTrackId, title, durationS };
}

/**
 * Encodes a validated track hint into a URL query string (without leading `?`).
 */
export function encodeTrackHintQuery(hint: TrackMatchHint): string {
  const parts: string[] = [];
  if (
    hint.deezerTrackId !== null &&
    Number.isSafeInteger(hint.deezerTrackId) &&
    hint.deezerTrackId > 0
  ) {
    parts.push(`faixa=${hint.deezerTrackId}`);
  }
  if (hint.title) {
    const trimmed = hint.title.trim().slice(0, MAX_HINT_TITLE_LENGTH);
    if (trimmed) {
      parts.push(`t=${encodeURIComponent(trimmed)}`);
    }
  }
  if (
    hint.durationS !== null &&
    Number.isInteger(hint.durationS) &&
    hint.durationS >= 0 &&
    hint.durationS <= MAX_HINT_DURATION_S
  ) {
    parts.push(`d=${hint.durationS}`);
  }
  return parts.join('&');
}

/**
 * Builds the `/album/deezer/<albumDeezerId>?faixa=<deezerTrackId>&t=<title>&d=<durationS>` link
 * for a song search result row.
 */
export function buildSongSearchAlbumHref(track: {
  albumDeezerId: number;
  deezerTrackId: number;
  title: string;
  durationS: number | null;
}): string {
  const qs = encodeTrackHintQuery({
    deezerTrackId: track.deezerTrackId,
    title: track.title,
    durationS: track.durationS,
  });
  return qs ? `/album/deezer/${track.albumDeezerId}?${qs}` : `/album/deezer/${track.albumDeezerId}`;
}
