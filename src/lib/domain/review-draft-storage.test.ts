import { describe, expect, it } from 'vitest';
import type { ReviewDraft, ReviewDraftBaseline } from './rating-sheet';
import { REVIEW_BODY_MAX_LENGTH } from './review';
import {
  parseReviewDraft,
  REVIEW_DRAFT_STORAGE_PREFIX,
  REVIEW_DRAFT_TTL_MS,
  reviewDraftStorageKey,
  serializeReviewDraft,
} from './review-draft-storage';

describe('review-draft-storage', () => {
  const NOW_MS = Date.parse('2026-12-28T15:00:00.000Z');

  it('builds isolated storage keys per user and album', () => {
    expect(REVIEW_DRAFT_STORAGE_PREFIX).toBe('lado-b:rascunho:');
    expect(reviewDraftStorageKey('user-1', 'album-1')).toBe('lado-b:rascunho:user-1:album-1');
    expect(reviewDraftStorageKey('user-2', 'album-1')).not.toBe(
      reviewDraftStorageKey('user-1', 'album-1'),
    );
    expect(reviewDraftStorageKey('user-1', 'album-2')).not.toBe(
      reviewDraftStorageKey('user-1', 'album-1'),
    );
  });

  it('round-trips a valid draft with and without a saved review baseline', () => {
    const newDraft: ReviewDraft = {
      score: 8.5,
      body: 'Disco excelente para ouvir à noite.',
      tags: ['Produção impecável', 'Pra ouvir de fone'],
    };
    const serializedNew = serializeReviewDraft(newDraft, null, NOW_MS);
    expect(parseReviewDraft(serializedNew, null, NOW_MS + 1000)).toEqual(newDraft);

    const baseline: ReviewDraftBaseline = {
      score: 7,
      body: 'Bom disco.',
      tags: ['Clássico', 'Viciante'],
    };
    const editedDraft: ReviewDraft = {
      score: 9,
      body: 'Cresceu muito depois de ouvir de novo.',
      tags: ['Cresceu em mim', 'Clássico'],
    };
    const serializedEdit = serializeReviewDraft(editedDraft, baseline, NOW_MS);
    // Tag order or whitespace differences in baseline do not invalidate the draft.
    expect(
      parseReviewDraft(
        serializedEdit,
        { score: 7, body: '  Bom disco.  ', tags: ['Viciante', 'Clássico'] },
        NOW_MS + 60_000,
      ),
    ).toEqual(editedDraft);

    // Null score with comment/tags only also round-trips cleanly.
    const commentOnly: ReviewDraft = { score: null, body: 'Escrevendo antes da nota', tags: [] };
    expect(parseReviewDraft(serializeReviewDraft(commentOnly, null, NOW_MS), null, NOW_MS)).toEqual(
      commentOnly,
    );
  });

  it('returns null for empty, malformed, or wrong-version JSON', () => {
    expect(parseReviewDraft(null, null, NOW_MS)).toBeNull();
    expect(parseReviewDraft('', null, NOW_MS)).toBeNull();
    expect(parseReviewDraft('{broken-json', null, NOW_MS)).toBeNull();
    expect(parseReviewDraft('[]', null, NOW_MS)).toBeNull();
    expect(parseReviewDraft('"string"', null, NOW_MS)).toBeNull();

    const wrongVersion = JSON.stringify({
      v: 2,
      savedAt: NOW_MS,
      baseline: null,
      draft: { score: 8, body: 'Oi', tags: [] },
    });
    expect(parseReviewDraft(wrongVersion, null, NOW_MS)).toBeNull();
  });

  it('returns null when savedAt is invalid or older than 30 days', () => {
    const draft: ReviewDraft = { score: 8, body: 'Texto', tags: [] };
    const serialized = serializeReviewDraft(draft, null, NOW_MS);

    expect(parseReviewDraft(serialized, null, NOW_MS + REVIEW_DRAFT_TTL_MS)).toEqual(draft);
    expect(parseReviewDraft(serialized, null, NOW_MS + REVIEW_DRAFT_TTL_MS + 1)).toBeNull();

    const invalidSavedAt = JSON.stringify({
      v: 1,
      savedAt: '2026-12-28',
      baseline: null,
      draft,
    });
    expect(parseReviewDraft(invalidSavedAt, null, NOW_MS)).toBeNull();
  });

  it('returns null for invalid score, unknown tag, or body over max length', () => {
    const badScores = [-0.5, 10.5, 8.3, '8', 'NaN', true];
    for (const badScore of badScores) {
      const raw = JSON.stringify({
        v: 1,
        savedAt: NOW_MS,
        baseline: null,
        draft: { score: badScore, body: 'ok', tags: [] },
      });
      expect(parseReviewDraft(raw, null, NOW_MS)).toBeNull();
    }

    const missingScore = JSON.stringify({
      v: 1,
      savedAt: NOW_MS,
      baseline: null,
      draft: { body: 'ok', tags: [] },
    });
    expect(parseReviewDraft(missingScore, null, NOW_MS)).toBeNull();

    const unknownTag = JSON.stringify({
      v: 1,
      savedAt: NOW_MS,
      baseline: null,
      draft: { score: 8, body: 'ok', tags: ['Clássico', 'Tag inventada'] },
    });
    expect(parseReviewDraft(unknownTag, null, NOW_MS)).toBeNull();

    const nonStringTag = JSON.stringify({
      v: 1,
      savedAt: NOW_MS,
      baseline: null,
      draft: { score: 8, body: 'ok', tags: [123] },
    });
    expect(parseReviewDraft(nonStringTag, null, NOW_MS)).toBeNull();

    const oversizedBody = JSON.stringify({
      v: 1,
      savedAt: NOW_MS,
      baseline: null,
      draft: { score: 8, body: 'a'.repeat(REVIEW_BODY_MAX_LENGTH + 1), tags: [] },
    });
    expect(parseReviewDraft(oversizedBody, null, NOW_MS)).toBeNull();

    const nonStringBody = JSON.stringify({
      v: 1,
      savedAt: NOW_MS,
      baseline: null,
      draft: { score: 8, body: null, tags: [] },
    });
    expect(parseReviewDraft(nonStringBody, null, NOW_MS)).toBeNull();
  });

  it('returns null when the saved review changed on another device since the draft', () => {
    const newAlbumDraft = serializeReviewDraft(
      { score: 7, body: 'Rascunho antigo', tags: [] },
      null,
      NOW_MS,
    );
    // Review was published elsewhere -> baseline is now present
    expect(
      parseReviewDraft(newAlbumDraft, { score: 9.5, body: 'Publicada lá', tags: [] }, NOW_MS),
    ).toBeNull();

    const initialBaseline: ReviewDraftBaseline = {
      score: 7,
      body: 'Original',
      tags: ['Clássico'],
    };
    const editDraft = serializeReviewDraft(
      { score: 8, body: 'Editando', tags: ['Clássico'] },
      initialBaseline,
      NOW_MS,
    );

    // Score changed elsewhere
    expect(parseReviewDraft(editDraft, { ...initialBaseline, score: 8.5 }, NOW_MS)).toBeNull();
    // Body changed elsewhere
    expect(
      parseReviewDraft(editDraft, { ...initialBaseline, body: 'Outro texto' }, NOW_MS),
    ).toBeNull();
    // Tags changed elsewhere
    expect(
      parseReviewDraft(editDraft, { ...initialBaseline, tags: ['Viciante'] }, NOW_MS),
    ).toBeNull();
    // Review deleted elsewhere
    expect(parseReviewDraft(editDraft, null, NOW_MS)).toBeNull();
  });
});
