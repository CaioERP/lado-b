import type { ReviewDraft, ReviewDraftBaseline } from './rating-sheet';
import { isValidReviewTag, REVIEW_BODY_MAX_LENGTH, type ReviewQuickTag } from './review';
import { isValidScore } from './score';

export const REVIEW_DRAFT_STORAGE_PREFIX = 'lado-b:rascunho:';
export const REVIEW_DRAFT_TTL_DAYS = 30;
export const REVIEW_DRAFT_TTL_MS = REVIEW_DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000;

interface NormalizedBaseline {
  score: number;
  body: string;
  tags: ReviewQuickTag[];
}

interface StoredReviewDraftPayload {
  v: 1;
  savedAt: number;
  baseline: NormalizedBaseline | null;
  draft: ReviewDraft;
}

export function reviewDraftStorageKey(userId: string, albumId: string): string {
  return `${REVIEW_DRAFT_STORAGE_PREFIX}${userId}:${albumId}`;
}

function normalizeBaseline(baseline: ReviewDraftBaseline | null): NormalizedBaseline | null {
  if (!baseline) {
    return null;
  }

  const dedupedTags: ReviewQuickTag[] = [];
  const seen = new Set<ReviewQuickTag>();
  for (const tag of baseline.tags) {
    if (!seen.has(tag)) {
      seen.add(tag);
      dedupedTags.push(tag);
    }
  }
  dedupedTags.sort();

  return {
    score: baseline.score,
    body: (baseline.body ?? '').trim(),
    tags: dedupedTags,
  };
}

function sameNormalizedBaseline(
  a: NormalizedBaseline | null,
  b: NormalizedBaseline | null,
): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  if (a.score !== b.score || a.body !== b.body || a.tags.length !== b.tags.length) {
    return false;
  }
  for (let i = 0; i < a.tags.length; i += 1) {
    if (a.tags[i] !== b.tags[i]) {
      return false;
    }
  }
  return true;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStoredTags(rawTags: unknown): ReviewQuickTag[] | null {
  if (!Array.isArray(rawTags)) {
    return null;
  }
  const tags: ReviewQuickTag[] = [];
  const seen = new Set<ReviewQuickTag>();
  for (const item of rawTags) {
    if (typeof item !== 'string' || !isValidReviewTag(item)) {
      return null;
    }
    if (!seen.has(item)) {
      seen.add(item);
      tags.push(item);
    }
  }
  return tags;
}

function parseStoredBaseline(rawBaseline: unknown): NormalizedBaseline | null | undefined {
  if (rawBaseline === null) {
    return null;
  }
  if (!isPlainRecord(rawBaseline)) {
    return undefined;
  }
  if (typeof rawBaseline.score !== 'number' || !isValidScore(rawBaseline.score)) {
    return undefined;
  }
  if (typeof rawBaseline.body !== 'string') {
    return undefined;
  }
  const tags = parseStoredTags(rawBaseline.tags);
  if (!tags) {
    return undefined;
  }
  return {
    score: rawBaseline.score,
    body: rawBaseline.body.trim(),
    tags: [...tags].sort(),
  };
}

export function serializeReviewDraft(
  draft: ReviewDraft,
  baseline: ReviewDraftBaseline | null,
  nowMs: number = Date.now(),
): string {
  const payload: StoredReviewDraftPayload = {
    v: 1,
    savedAt: nowMs,
    baseline: normalizeBaseline(baseline),
    draft: {
      score: draft.score,
      body: draft.body,
      tags: [...draft.tags],
    },
  };
  return JSON.stringify(payload);
}

export function parseReviewDraft(
  raw: string | null,
  baseline: ReviewDraftBaseline | null,
  nowMs: number = Date.now(),
): ReviewDraft | null {
  if (!raw) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isPlainRecord(parsed) || parsed.v !== 1) {
    return null;
  }

  if (typeof parsed.savedAt !== 'number' || !Number.isFinite(parsed.savedAt)) {
    return null;
  }

  if (nowMs - parsed.savedAt > REVIEW_DRAFT_TTL_MS) {
    return null;
  }

  const storedBaseline = parseStoredBaseline(parsed.baseline);
  if (storedBaseline === undefined) {
    return null;
  }

  if (!sameNormalizedBaseline(storedBaseline, normalizeBaseline(baseline))) {
    return null;
  }

  if (!isPlainRecord(parsed.draft)) {
    return null;
  }

  const rawScore = parsed.draft.score;
  const score =
    rawScore === null
      ? null
      : typeof rawScore === 'number' && isValidScore(rawScore)
        ? rawScore
        : undefined;
  if (score === undefined) {
    return null;
  }

  if (typeof parsed.draft.body !== 'string' || parsed.draft.body.length > REVIEW_BODY_MAX_LENGTH) {
    return null;
  }

  const tags = parseStoredTags(parsed.draft.tags);
  if (!tags) {
    return null;
  }

  return {
    score,
    body: parsed.draft.body,
    tags,
  };
}
