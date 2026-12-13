export interface AlbumYearSource {
  original_year?: number | null;
  originalYear?: number | null;
  year?: number | null;
}

const MIN_ALBUM_YEAR = 1900;
const MAX_ALBUM_YEAR = 2100;

function normalizeValidYear(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return null;
  }

  if (value < MIN_ALBUM_YEAR || value > MAX_ALBUM_YEAR) {
    return null;
  }

  return value;
}

/**
 * Returns the canonical display year for an album: `original_year ?? year`.
 * Accepts both snake_case DB rows (`original_year`) and camelCase view models (`originalYear`).
 */
export function resolveAlbumYear(album: AlbumYearSource | null | undefined): number | null {
  if (!album) {
    return null;
  }

  return (
    normalizeValidYear(album.original_year) ??
    normalizeValidYear(album.originalYear) ??
    normalizeValidYear(album.year)
  );
}
