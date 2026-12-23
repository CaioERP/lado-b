'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  addRecentSearch,
  parseRecentSearches,
  recentSearchesStorageKey,
  removeRecentSearch,
  serializeRecentSearches,
} from '@/lib/domain/recent-searches';

const EMPTY_LIST: string[] = [];
const listeners = new Set<() => void>();

let cachedKey = '';
let cachedRaw: string | null = null;
let cachedList: string[] = EMPTY_LIST;

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function readRawStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRawStorage(key: string, items: readonly string[]) {
  const serialized = serializeRecentSearches(items);
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(key);
      cachedKey = key;
      cachedRaw = null;
      cachedList = EMPTY_LIST;
    } else {
      window.localStorage.setItem(key, serialized);
      cachedKey = key;
      cachedRaw = serialized;
      cachedList = [...items];
    }
  } catch {
    // Ignore blocked storage (e.g. private browsing / quota).
  }
  notifyListeners();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith('lado-b:buscas:')) {
      cachedRaw = null;
      callback();
    }
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', handleStorage);
  };
}

function getServerSnapshot(): string[] {
  return EMPTY_LIST;
}

export function useRecentSearches(userId: string): string[] {
  const key = recentSearchesStorageKey(userId);
  const getSnapshot = useCallback(() => {
    const raw = readRawStorage(key);
    if (key === cachedKey && raw === cachedRaw) {
      return cachedList;
    }
    cachedKey = key;
    cachedRaw = raw;
    const parsed = parseRecentSearches(raw);
    cachedList = parsed.length === 0 ? EMPTY_LIST : parsed;
    return cachedList;
  }, [key]);

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function recordRecentSearch(userId: string, query: string): void {
  const key = recentSearchesStorageKey(userId);
  const current = parseRecentSearches(readRawStorage(key));
  const next = addRecentSearch(current, query);
  writeRawStorage(key, next);
}

export function deleteRecentSearch(userId: string, query: string): void {
  const key = recentSearchesStorageKey(userId);
  const current = parseRecentSearches(readRawStorage(key));
  const next = removeRecentSearch(current, query);
  writeRawStorage(key, next);
}

export function clearRecentSearches(userId: string): void {
  const key = recentSearchesStorageKey(userId);
  writeRawStorage(key, EMPTY_LIST);
}
