'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createReviewDraft,
  isReviewDraftDirty,
  type ReviewDraft,
  type ReviewDraftBaseline,
} from '@/lib/domain/rating-sheet';
import {
  parseReviewDraft,
  reviewDraftStorageKey,
  serializeReviewDraft,
} from '@/lib/domain/review-draft-storage';

const DRAFT_SAVE_DEBOUNCE_MS = 250;

export interface UseReviewDraftOptions {
  viewerId: string | null;
  albumId: string | null;
  baseline: ReviewDraftBaseline | null;
}

export interface UseReviewDraftResult {
  draft: ReviewDraft;
  setDraft: (next: ReviewDraft | ((prev: ReviewDraft) => ReviewDraft)) => void;
  resetDraft: (nextBaseline: ReviewDraftBaseline | null) => void;
}

function readStorageRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageRaw(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Blocked or full storage must not break the sheet. Drop the previous entry too, so a reload
    // never brings back an older version of the text.
    removeStorageKey(key);
  }
}

function removeStorageKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Best effort: blocked storage must not break the sheet.
  }
}

/**
 * Persists an in-progress review draft in `localStorage` scoped by `(viewerId, albumId)`.
 * Keeps the first client render identical to SSR (`createReviewDraft(baseline)`), restores
 * valid drafts in an effect, flushes dirty drafts on a short debounce / `pagehide` / unmount,
 * and deletes the stored entry when clean, published, or deleted.
 */
export function useReviewDraft({
  viewerId,
  albumId,
  baseline,
}: UseReviewDraftOptions): UseReviewDraftResult {
  const storageKey = viewerId && albumId ? reviewDraftStorageKey(viewerId, albumId) : null;

  const [state, setState] = useState<{ key: string | null; draft: ReviewDraft }>(() => ({
    key: storageKey,
    draft: createReviewDraft(baseline),
  }));

  const draft = state.key === storageKey ? state.draft : createReviewDraft(baseline);

  const loadedKeyRef = useRef<string | null>(null);
  /** Draft as read from storage: rewriting it unedited would renew its expiry on every visit. */
  const restoredDraftRef = useRef<ReviewDraft | null>(null);
  const dirtyWritesPausedRef = useRef(false);
  const pendingWriteRef = useRef<{
    key: string;
    draft: ReviewDraft;
    baseline: ReviewDraftBaseline | null;
  } | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    loadedKeyRef.current = null;
    dirtyWritesPausedRef.current = false;

    if (!storageKey) {
      return;
    }

    const activeKey = storageKey;
    const activeBaseline = baseline;
    const timerId = window.setTimeout(() => {
      if (loadedKeyRef.current === activeKey) {
        return;
      }

      const raw = readStorageRaw(activeKey);
      const restored = parseReviewDraft(raw, activeBaseline, Date.now());
      loadedKeyRef.current = activeKey;

      restoredDraftRef.current = restored;
      if (restored) {
        setState({ key: activeKey, draft: restored });
      } else {
        if (raw !== null) {
          removeStorageKey(activeKey);
        }
        setState((prev) =>
          prev.key === activeKey
            ? prev
            : { key: activeKey, draft: createReviewDraft(activeBaseline) },
        );
      }
    }, 0);

    return () => {
      window.clearTimeout(timerId);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const pending = pendingWriteRef.current;
      if (pending && pending.key === activeKey && !dirtyWritesPausedRef.current) {
        pendingWriteRef.current = null;
        if (isReviewDraftDirty(pending.draft, pending.baseline)) {
          writeStorageRaw(
            pending.key,
            serializeReviewDraft(pending.draft, pending.baseline, Date.now()),
          );
        } else {
          removeStorageKey(pending.key);
        }
      }
    };
  }, [storageKey, baseline]);

  useEffect(() => {
    if (!storageKey || state.key !== storageKey || loadedKeyRef.current !== storageKey) {
      return;
    }

    if (dirtyWritesPausedRef.current) {
      pendingWriteRef.current = null;
      return;
    }

    const activeKey = storageKey;
    const activeDraft = state.draft;
    const activeBaseline = baseline;

    if (activeDraft === restoredDraftRef.current) {
      return;
    }

    if (!isReviewDraftDirty(activeDraft, activeBaseline)) {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingWriteRef.current = null;
      removeStorageKey(activeKey);
      return;
    }

    pendingWriteRef.current = {
      key: activeKey,
      draft: activeDraft,
      baseline: activeBaseline,
    };

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      const pending = pendingWriteRef.current;
      if (!pending || pending.key !== activeKey || dirtyWritesPausedRef.current) {
        return;
      }
      pendingWriteRef.current = null;
      writeStorageRaw(
        pending.key,
        serializeReviewDraft(pending.draft, pending.baseline, Date.now()),
      );
    }, DRAFT_SAVE_DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [storageKey, state, baseline]);

  useEffect(() => {
    function flushPendingDraft() {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const pending = pendingWriteRef.current;
      if (!pending || dirtyWritesPausedRef.current) {
        return;
      }
      pendingWriteRef.current = null;
      if (isReviewDraftDirty(pending.draft, pending.baseline)) {
        writeStorageRaw(
          pending.key,
          serializeReviewDraft(pending.draft, pending.baseline, Date.now()),
        );
      } else {
        removeStorageKey(pending.key);
      }
    }

    window.addEventListener('pagehide', flushPendingDraft);
    return () => {
      window.removeEventListener('pagehide', flushPendingDraft);
      flushPendingDraft();
    };
  }, []);

  const setDraft = useCallback(
    (next: ReviewDraft | ((prev: ReviewDraft) => ReviewDraft)) => {
      if (storageKey) {
        loadedKeyRef.current = storageKey;
      }
      dirtyWritesPausedRef.current = false;
      setState((prev) => {
        const current = prev.key === storageKey ? prev.draft : createReviewDraft(baseline);
        const resolved = typeof next === 'function' ? next(current) : next;
        return { key: storageKey, draft: resolved };
      });
    },
    [storageKey, baseline],
  );

  const resetDraft = useCallback(
    (nextBaseline: ReviewDraftBaseline | null) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingWriteRef.current = null;
      dirtyWritesPausedRef.current = true;
      if (storageKey) {
        loadedKeyRef.current = storageKey;
        removeStorageKey(storageKey);
      }
      setState({
        key: storageKey,
        draft: createReviewDraft(nextBaseline),
      });
    },
    [storageKey],
  );

  return { draft, setDraft, resetDraft };
}
