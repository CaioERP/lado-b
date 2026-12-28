const ROUND_PUBLISHED_STORAGE_PREFIX = 'lado-b:rodada-publicada:';

export function roundPublishedStorageKey(groupId: string, roundNumber: number): string {
  return `${ROUND_PUBLISHED_STORAGE_PREFIX}${groupId}:${roundNumber}`;
}

function getSessionStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function markRoundPublished(groupId: string, roundNumber: number): void {
  const storage = getSessionStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(roundPublishedStorageKey(groupId, roundNumber), '1');
  } catch {
    // Best effort: blocked or full storage must not break publishing.
  }
}

export function consumeRoundPublished(groupId: string, roundNumber: number): boolean {
  const storage = getSessionStorage();
  if (!storage) {
    return false;
  }
  const key = roundPublishedStorageKey(groupId, roundNumber);
  try {
    const value = storage.getItem(key);
    if (value !== '1') {
      return false;
    }
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
