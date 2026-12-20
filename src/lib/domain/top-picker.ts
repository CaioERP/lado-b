export interface PinnableAlbumOption {
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  score: number;
}

export interface PinnableTrackOption {
  trackId: string;
  albumId: string;
  title: string;
  artist: string;
  albumTitle: string;
  coverUrl: string | null;
  score: number;
}

export const TOP_PICKER_RENDER_LIMIT = 40;

/**
 * Normalizes a picker search string or target field by removing diacritics,
 * lowercasing, collapsing internal whitespace, and trimming.
 */
export function normalizePickerQuery(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function filterPinnableItems<T>(
  items: readonly T[],
  query: string,
  getSearchText: (item: T) => string,
): T[] {
  const normalized = normalizePickerQuery(query);
  if (!normalized) {
    return [...items];
  }

  const tokens = normalized.split(' ');
  return items.filter((item) => {
    const haystack = normalizePickerQuery(getSearchText(item));
    return tokens.every((token) => haystack.includes(token));
  });
}

/**
 * Filters rated album options so every whitespace-separated token in `query`
 * appears in the normalized album title or artist name.
 */
export function filterPinnableAlbums(
  items: readonly PinnableAlbumOption[],
  query: string,
): PinnableAlbumOption[] {
  return filterPinnableItems(items, query, (item) => `${item.title} ${item.artist}`);
}

/**
 * Filters rated track options so every whitespace-separated token in `query`
 * appears in the normalized track title, artist name, or album title.
 */
export function filterPinnableTracks(
  items: readonly PinnableTrackOption[],
  query: string,
): PinnableTrackOption[] {
  return filterPinnableItems(
    items,
    query,
    (item) => `${item.title} ${item.artist} ${item.albumTitle}`,
  );
}
