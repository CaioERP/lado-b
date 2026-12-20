import type { ReviewQuickTag } from './review';

export const VISIBLE_QUICK_TAGS_DEFAULT = 3;

export interface ReviewDraft {
  score: number | null;
  body: string;
  tags: ReviewQuickTag[];
}

export interface ReviewDraftBaseline {
  score: number;
  body: string | null;
  tags: readonly ReviewQuickTag[];
}

export function shouldAutoOpenRatingSheet(avaliarParam: string | string[] | undefined): boolean {
  const value = Array.isArray(avaliarParam) ? avaliarParam[0] : avaliarParam;
  return value === '1';
}

export function stripAvaliarFromSearch(pathname: string, search: string): string {
  const raw = search.startsWith('?') ? search.slice(1) : search;
  if (!raw) {
    return pathname;
  }

  const params = new URLSearchParams(raw);
  params.delete('avaliar');
  const nextSearch = params.toString();
  return nextSearch ? `${pathname}?${nextSearch}` : pathname;
}

export function createReviewDraft(baseline: ReviewDraftBaseline | null): ReviewDraft {
  if (!baseline) {
    return { score: null, body: '', tags: [] };
  }
  return {
    score: baseline.score,
    body: baseline.body ?? '',
    tags: [...baseline.tags],
  };
}

function sameTagSet(a: readonly ReviewQuickTag[], b: readonly ReviewQuickTag[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const setA = new Set(a);
  for (const tag of b) {
    if (!setA.has(tag)) {
      return false;
    }
  }
  return true;
}

export function isReviewDraftDirty(
  draft: ReviewDraft,
  baseline: ReviewDraftBaseline | null,
): boolean {
  const normalizedDraftBody = draft.body.trim();

  if (!baseline) {
    return draft.score !== null || normalizedDraftBody.length > 0 || draft.tags.length > 0;
  }

  const normalizedBaselineBody = (baseline.body ?? '').trim();
  return (
    draft.score !== baseline.score ||
    normalizedDraftBody !== normalizedBaselineBody ||
    !sameTagSet(draft.tags, baseline.tags)
  );
}

export function getVisibleQuickTags(
  allTags: readonly ReviewQuickTag[],
  selectedTags: readonly ReviewQuickTag[],
  expanded: boolean,
): { visible: ReviewQuickTag[]; hiddenCount: number } {
  if (expanded) {
    return {
      visible: [...allTags],
      hiddenCount: 0,
    };
  }

  const selectedSet = new Set(selectedTags);
  const visible: ReviewQuickTag[] = [];
  for (let i = 0; i < allTags.length; i += 1) {
    const tag = allTags[i]!;
    if (i < VISIBLE_QUICK_TAGS_DEFAULT || selectedSet.has(tag)) {
      visible.push(tag);
    }
  }

  return {
    visible,
    hiddenCount: Math.max(0, allTags.length - visible.length),
  };
}
