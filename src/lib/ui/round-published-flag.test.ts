import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeRoundPublished, markRoundPublished } from './round-published-flag';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('round-published-flag', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('marks and consumes once for the same group and round', () => {
    vi.stubGlobal('window', { sessionStorage: createMemoryStorage() });

    markRoundPublished('group-1', 5);
    expect(consumeRoundPublished('group-1', 5)).toBe(true);
    expect(consumeRoundPublished('group-1', 5)).toBe(false);
  });

  it('returns false for a different round or group without clearing the marked one', () => {
    vi.stubGlobal('window', { sessionStorage: createMemoryStorage() });

    markRoundPublished('group-1', 5);
    expect(consumeRoundPublished('group-1', 6)).toBe(false);
    expect(consumeRoundPublished('group-2', 5)).toBe(false);
    expect(consumeRoundPublished('group-1', 5)).toBe(true);
  });

  it('fails safely and returns false when storage throws or window is absent', () => {
    expect(consumeRoundPublished('group-1', 5)).toBe(false);

    const throwingStorage: Storage = {
      length: 0,
      clear: () => {
        throw new Error('blocked');
      },
      getItem: () => {
        throw new Error('blocked');
      },
      key: () => null,
      removeItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    vi.stubGlobal('window', { sessionStorage: throwingStorage });

    expect(() => markRoundPublished('group-1', 5)).not.toThrow();
    expect(consumeRoundPublished('group-1', 5)).toBe(false);

    const getterThrowsWindow = {};
    Object.defineProperty(getterThrowsWindow, 'sessionStorage', {
      get() {
        throw new Error('SecurityError');
      },
    });
    vi.stubGlobal('window', getterThrowsWindow);

    expect(() => markRoundPublished('group-1', 5)).not.toThrow();
    expect(consumeRoundPublished('group-1', 5)).toBe(false);
  });
});
