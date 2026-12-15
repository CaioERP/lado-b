import { describe, expect, it } from 'vitest';
import {
  formatReviewTag,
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

  it('translates stored pt-BR quick tags at display time and preserves unknown tags', () => {
    expect(formatReviewTag('Viciante', 'pt-BR')).toBe('Viciante');
    expect(formatReviewTag('Viciante', 'en')).toBe('Addictive');
    expect(formatReviewTag('Produção impecável', 'en')).toBe('Impeccable production');
    expect(formatReviewTag('Pra ouvir de fone', 'en')).toBe('Headphone album');
    expect(formatReviewTag('Clássico', 'en')).toBe('Classic');
    expect(formatReviewTag('Unknown custom tag', 'en')).toBe('Unknown custom tag');
  });

  it('returns English validation messages when locale is en', () => {
    const tooLong = validateReviewBody('a'.repeat(REVIEW_BODY_MAX_LENGTH + 1), 'en');
    expect(tooLong).toEqual({
      ok: false,
      error: `Review text can be at most ${REVIEW_BODY_MAX_LENGTH} characters.`,
    });

    const badTag = validateReviewTags(['InvalidTag'], 'en');
    expect(badTag).toEqual({
      ok: false,
      error: 'Invalid tag: "InvalidTag". Please choose only from the available tags.',
    });
  });
});
