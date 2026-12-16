import type { ValidationResult } from '@/lib/domain/profile';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const TOP_ALBUMS_MODES = ['auto', 'manual'] as const;
export type TopAlbumsMode = (typeof TOP_ALBUMS_MODES)[number];

export const DEFAULT_TOP_ALBUMS_MODE: TopAlbumsMode = 'auto';
export const TOP_ALBUMS_SIZES = [4, 8, 10] as const;
export type TopAlbumsSize = (typeof TOP_ALBUMS_SIZES)[number];
export const DEFAULT_TOP_ALBUMS_SIZE: TopAlbumsSize = 4;
export const TOP_ALBUMS_LIMIT = 10;

export interface AutoTopAlbumCandidate {
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  score: number;
  createdAt: string;
}

export interface ProfileTopAlbumDisplayItem {
  position: number;
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  score?: number | null;
}

export function isTopAlbumsMode(value: unknown): value is TopAlbumsMode {
  return value === 'auto' || value === 'manual';
}

export function resolveTopAlbumsMode(raw: string | null | undefined): TopAlbumsMode {
  return raw === 'manual' ? 'manual' : 'auto';
}

export function isTopAlbumsSize(value: unknown): value is TopAlbumsSize {
  return value === 4 || value === 8 || value === 10;
}

export function resolveTopAlbumsSize(raw: unknown): TopAlbumsSize {
  return isTopAlbumsSize(raw) ? raw : DEFAULT_TOP_ALBUMS_SIZE;
}

export function validateTopAlbumsMode(
  raw: unknown,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<TopAlbumsMode> {
  const t = getTranslator(locale, 'profileEdit');
  if (typeof raw !== 'string') {
    return { ok: false, error: t('errTopAlbumsModeInvalid') };
  }

  const normalized = raw.trim().toLowerCase();
  if (!isTopAlbumsMode(normalized)) {
    return { ok: false, error: t('errTopAlbumsModeInvalid') };
  }

  return { ok: true, value: normalized };
}

function compareCreatedAtDesc(aIso: string, bIso: string): number {
  const aMs = Date.parse(aIso);
  const bMs = Date.parse(bIso);

  if (Number.isFinite(aMs) && Number.isFinite(bMs) && aMs !== bMs) {
    return bMs - aMs;
  }

  if (aIso === bIso) {
    return 0;
  }

  return bIso.localeCompare(aIso);
}

/**
 * Selects up to `limit` (default 4) highest-scored albums from visible reviews.
 * Ordering: highest score first; ties broken by most recent review (`createdAt` desc),
 * with `albumId` ascending as a deterministic final tie-breaker.
 * Never mutates the input array.
 */
export function selectAutoTopAlbums(
  candidates: readonly AutoTopAlbumCandidate[],
  limit = DEFAULT_TOP_ALBUMS_SIZE,
): ProfileTopAlbumDisplayItem[] {
  const maxItems = Math.max(0, Math.trunc(limit));
  if (maxItems === 0 || candidates.length === 0) {
    return [];
  }

  const valid = candidates.filter(
    (item) => typeof item.score === 'number' && Number.isFinite(item.score),
  );

  const sorted = [...valid].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }

    const byDate = compareCreatedAtDesc(a.createdAt, b.createdAt);
    if (byDate !== 0) {
      return byDate;
    }

    return a.albumId.localeCompare(b.albumId);
  });

  const seenAlbums = new Set<string>();
  const selected: ProfileTopAlbumDisplayItem[] = [];

  for (const item of sorted) {
    if (seenAlbums.has(item.albumId)) {
      continue;
    }
    seenAlbums.add(item.albumId);

    selected.push({
      position: selected.length + 1,
      albumId: item.albumId,
      title: item.title,
      artist: item.artist,
      year: item.year,
      coverUrl: item.coverUrl,
      score: item.score,
    });

    if (selected.length >= maxItems) {
      break;
    }
  }

  return selected;
}
