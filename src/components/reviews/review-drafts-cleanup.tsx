'use client';

import { useEffect } from 'react';
import { REVIEW_DRAFT_STORAGE_PREFIX } from '@/lib/domain/review-draft-storage';

/**
 * Rendered on /login alongside PushSignedOutCleanup and RecentSearchesSignedOutCleanup.
 * Clears all local review drafts when a user lands on the signed-out screen so another
 * account on the same device never sees them.
 */
export function ReviewDraftsSignedOutCleanup() {
  useEffect(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(REVIEW_DRAFT_STORAGE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Best effort: blocked storage must not break the login page.
    }
  }, []);

  return null;
}
