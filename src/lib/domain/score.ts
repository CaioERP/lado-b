export const MIN_SCORE = 0;
export const MAX_SCORE = 10;
export const SCORE_STEP = 0.5;
export const SCORE_EMPTY_SYMBOL = '–';

/**
 * Returns true if `n` is a valid album score: 0 to 10 inclusive, in steps of 0.5.
 */
export function isValidScore(n: number): boolean {
  if (!Number.isFinite(n)) {
    return false;
  }

  if (n < MIN_SCORE || n > MAX_SCORE) {
    return false;
  }

  return Number.isInteger(n * 2);
}

/**
 * Formats a numeric score for display: "10" for 10, otherwise one decimal place (e.g. "9.0", "7.5").
 */
export function formatScore(n: number): string {
  if (!Number.isFinite(n)) {
    throw new RangeError('Score must be a finite number');
  }

  const normalized = n === 0 ? 0 : n;
  const fixed = normalized.toFixed(1);

  return fixed === '10.0' ? '10' : fixed;
}

/**
 * Builds the pt-BR accessible label for a score (using a decimal comma) or "Sem nota" when null.
 */
export function formatScoreAriaLabel(value: number | null): string {
  if (value === null) {
    return 'Sem nota';
  }

  const formatted = formatScore(value).replace('.', ',');
  return `Nota ${formatted} de 10`;
}
