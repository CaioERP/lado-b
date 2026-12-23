/** Maximum length, in seconds, of an album that counts as "Até 45 min" (inclusive). */
export const SHORT_ALBUM_MAX_SECONDS = 45 * 60;

/** Below this many albums the filter row is not worth showing. */
export const QUEUE_FILTERS_MIN_ITEMS = 4;

export type QueueFilter = 'all' | 'recommended' | 'short';

export interface QueueFilterCounts {
  all: number;
  recommended: number;
  short: number;
}

export interface QueueFilterable {
  recommendedBy: unknown | null;
  durationSeconds: number | null;
}

/**
 * Total album length in seconds. `null` when the album has no tracks or any track has no
 * duration: a partial sum would understate the album and wrongly pass "Até 45 min".
 */
export function sumTrackDurations(
  durations: ReadonlyArray<number | null | undefined>,
): number | null {
  if (durations.length === 0) {
    return null;
  }

  let total = 0;
  for (const duration of durations) {
    if (duration === null || duration === undefined || !Number.isFinite(duration) || duration < 0) {
      return null;
    }
    total += duration;
  }
  return total;
}

/**
 * Legacy rule: albums rated before the queue started removing them on the first rating still have
 * a `listen_queue` row. A rating created after `added_at` means the album was already heard, so it
 * is hidden. A rating older than `added_at` means the person saved it again to relisten.
 * Compares instants, not strings (Postgres timestamps differ in format and precision).
 */
export function isQueueItemVisible(addedAt: string, reviewCreatedAt: string | null): boolean {
  if (reviewCreatedAt === null) {
    return true;
  }

  const added = Date.parse(addedAt);
  const reviewed = Date.parse(reviewCreatedAt);
  if (Number.isNaN(added) || Number.isNaN(reviewed)) {
    return true;
  }

  return reviewed <= added;
}

export function matchesQueueFilter(item: QueueFilterable, filter: QueueFilter): boolean {
  switch (filter) {
    case 'recommended':
      return item.recommendedBy !== null;
    case 'short':
      return item.durationSeconds !== null && item.durationSeconds <= SHORT_ALBUM_MAX_SECONDS;
    default:
      return true;
  }
}

export function getQueueFilterCounts(items: readonly QueueFilterable[]): QueueFilterCounts {
  return {
    all: items.length,
    recommended: items.filter((item) => matchesQueueFilter(item, 'recommended')).length,
    short: items.filter((item) => matchesQueueFilter(item, 'short')).length,
  };
}

/**
 * Chips to render, in display order. Empty when the whole row should be hidden: fewer than
 * `QUEUE_FILTERS_MIN_ITEMS` albums, or no useful filter besides "Todos". A chip with 0 albums
 * is dropped.
 */
export function getVisibleQueueFilters(counts: QueueFilterCounts): QueueFilter[] {
  if (counts.all < QUEUE_FILTERS_MIN_ITEMS) {
    return [];
  }

  const useful: QueueFilter[] = [];
  if (counts.recommended > 0) {
    useful.push('recommended');
  }
  if (counts.short > 0) {
    useful.push('short');
  }

  return useful.length === 0 ? [] : ['all', ...useful];
}

/** The active filter, or "all" when it has no albums left (removed or rated). */
export function resolveActiveQueueFilter(
  active: QueueFilter,
  counts: QueueFilterCounts,
): QueueFilter {
  return counts[active] > 0 ? active : 'all';
}

/** "42 min" or "1 h 12 min". The same in pt-BR and English. `null` when the length is unknown. */
export function formatAlbumDuration(durationSeconds: number | null): string | null {
  if (durationSeconds === null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return null;
  }

  const totalMinutes = Math.max(1, Math.round(durationSeconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}
