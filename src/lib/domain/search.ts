export const SEARCH_QUERY_MAX_LENGTH = 60;

/**
 * Strips combining diacritical marks (accents) from a string.
 */
export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normalizes a people search query: trims, removes leading "@", collapses whitespace, and caps length.
 */
export function normalizeSearchQuery(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }

  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, ' ')
    .slice(0, SEARCH_QUERY_MAX_LENGTH)
    .trim();
}

/**
 * Escapes SQL LIKE/ILIKE wildcard characters (`\`, `%`, `_`) using `\` as the escape character.
 */
export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, (match) => `\\${match}`);
}
