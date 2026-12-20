import { describe, expect, it } from 'vitest';
import { REVIEW_QUICK_TAGS } from './review';
import {
  createReviewDraft,
  getVisibleQuickTags,
  isReviewDraftDirty,
  shouldAutoOpenRatingSheet,
  stripAvaliarFromSearch,
  VISIBLE_QUICK_TAGS_DEFAULT,
} from './rating-sheet';

describe('shouldAutoOpenRatingSheet', () => {
  it('opens only when avaliar param is "1"', () => {
    expect(shouldAutoOpenRatingSheet('1')).toBe(true);
    expect(shouldAutoOpenRatingSheet(['1', '0'])).toBe(true);
    expect(shouldAutoOpenRatingSheet('0')).toBe(false);
    expect(shouldAutoOpenRatingSheet('true')).toBe(false);
    expect(shouldAutoOpenRatingSheet('')).toBe(false);
    expect(shouldAutoOpenRatingSheet(undefined)).toBe(false);
  });
});

describe('stripAvaliarFromSearch', () => {
  it('removes avaliar while keeping other query params intact', () => {
    expect(stripAvaliarFromSearch('/album/abc', '?avaliar=1')).toBe('/album/abc');
    expect(stripAvaliarFromSearch('/album/abc', '?avaliar=1&grupo=g1')).toBe('/album/abc?grupo=g1');
    expect(stripAvaliarFromSearch('/album/abc', '?grupo=g1&avaliar=1&faixa=t1')).toBe(
      '/album/abc?grupo=g1&faixa=t1',
    );
    expect(stripAvaliarFromSearch('/album/abc', '?grupo=g1')).toBe('/album/abc?grupo=g1');
    expect(stripAvaliarFromSearch('/album/abc', '')).toBe('/album/abc');
  });
});

describe('review draft dirty tracking', () => {
  it('creates an empty draft when there is no saved review', () => {
    const draft = createReviewDraft(null);
    expect(draft).toEqual({ score: null, body: '', tags: [] });
    expect(isReviewDraftDirty(draft, null)).toBe(false);
  });

  it('treats whitespace-only body on an unrated draft as clean', () => {
    const draft = { score: null, body: '   \n\t ', tags: [] };
    expect(isReviewDraftDirty(draft, null)).toBe(false);
  });

  it('marks unrated draft dirty when score, tags, or body text is entered', () => {
    expect(isReviewDraftDirty({ score: 8.5, body: '', tags: [] }, null)).toBe(true);
    expect(isReviewDraftDirty({ score: null, body: 'Disco ótimo', tags: [] }, null)).toBe(true);
    expect(isReviewDraftDirty({ score: null, body: '', tags: ['Viciante'] }, null)).toBe(true);
  });

  it('compares edits against saved review regardless of tag order or surrounding whitespace', () => {
    const baseline = {
      score: 8.5,
      body: 'Clássico absoluto',
      tags: ['Viciante', 'Clássico'] as const,
    };

    expect(
      isReviewDraftDirty(
        {
          score: 8.5,
          body: '  Clássico absoluto  ',
          tags: ['Clássico', 'Viciante'],
        },
        baseline,
      ),
    ).toBe(false);

    expect(
      isReviewDraftDirty(
        {
          score: 9,
          body: 'Clássico absoluto',
          tags: ['Viciante', 'Clássico'],
        },
        baseline,
      ),
    ).toBe(true);

    expect(
      isReviewDraftDirty(
        {
          score: 8.5,
          body: 'Clássico absoluto!',
          tags: ['Viciante', 'Clássico'],
        },
        baseline,
      ),
    ).toBe(true);

    expect(
      isReviewDraftDirty(
        {
          score: 8.5,
          body: 'Clássico absoluto',
          tags: ['Viciante'],
        },
        baseline,
      ),
    ).toBe(true);
  });
});

describe('getVisibleQuickTags', () => {
  it('shows 3 tags by default and counts the rest', () => {
    const result = getVisibleQuickTags(REVIEW_QUICK_TAGS, [], false);
    expect(result.visible).toHaveLength(VISIBLE_QUICK_TAGS_DEFAULT);
    expect(result.visible).toEqual(REVIEW_QUICK_TAGS.slice(0, 3));
    expect(result.hiddenCount).toBe(REVIEW_QUICK_TAGS.length - 3);
  });

  it('keeps selected tags beyond the first 3 visible when collapsed', () => {
    const result = getVisibleQuickTags(REVIEW_QUICK_TAGS, ['Clássico', 'Viciante'], false);
    expect(result.visible).toEqual(['Viciante', 'Produção impecável', 'Letra forte', 'Clássico']);
    expect(result.hiddenCount).toBe(REVIEW_QUICK_TAGS.length - 4);
  });

  it('shows all tags when expanded', () => {
    const result = getVisibleQuickTags(REVIEW_QUICK_TAGS, [], true);
    expect(result.visible).toEqual([...REVIEW_QUICK_TAGS]);
    expect(result.hiddenCount).toBe(0);
  });
});
