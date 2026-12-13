import { describe, expect, it } from 'vitest';
import {
  formatTrackDuration,
  isValidReviewTag,
  REVIEW_BODY_MAX_LENGTH,
  REVIEW_QUICK_TAGS,
  validateReviewBody,
  validateReviewTags,
} from './review';

describe('review domain helpers', () => {
  it('validates allowed pt-BR quick tags and rejects unknown tags', () => {
    expect(REVIEW_QUICK_TAGS).toHaveLength(8);
    expect(isValidReviewTag('Viciante')).toBe(true);
    expect(isValidReviewTag('Clássico')).toBe(true);
    expect(isValidReviewTag('Tag inventada')).toBe(false);

    const valid = validateReviewTags(['Viciante', 'Viciante', 'Clássico']);
    expect(valid).toEqual({ ok: true, value: ['Viciante', 'Clássico'] });

    const invalid = validateReviewTags(['Viciante', 'Inválida']);
    expect(invalid.ok).toBe(false);
  });

  it('validates review body trimming and max length', () => {
    expect(validateReviewBody('')).toEqual({ ok: true, value: null });
    expect(validateReviewBody('   ')).toEqual({ ok: true, value: null });
    expect(validateReviewBody('  Disco incrível  ')).toEqual({
      ok: true,
      value: 'Disco incrível',
    });
    expect(validateReviewBody('a'.repeat(REVIEW_BODY_MAX_LENGTH)).ok).toBe(true);
    expect(validateReviewBody('a'.repeat(REVIEW_BODY_MAX_LENGTH + 1)).ok).toBe(false);
  });

  it('formats track durations in tabular m:ss and h:mm:ss', () => {
    expect(formatTrackDuration(0)).toBe('0:00');
    expect(formatTrackDuration(65)).toBe('1:05');
    expect(formatTrackDuration(177)).toBe('2:57');
    expect(formatTrackDuration(3661)).toBe('1:01:01');
    expect(formatTrackDuration(null)).toBe('–');
    expect(formatTrackDuration(-5)).toBe('–');
  });
});
