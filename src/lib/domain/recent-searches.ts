import { normalizeUnifiedSearchQuery } from './search';

export const RECENT_SEARCHES_MAX = 5;
export const RECENT_SEARCHES_STORAGE_PREFIX = 'lado-b:buscas:';

export function recentSearchesStorageKey(userId: string): string {
  return `${RECENT_SEARCHES_STORAGE_PREFIX}${userId}`;
}

export function parseRecentSearches(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const seen = new Set<string>();
  const items: string[] = [];

  for (const entry of parsed) {
    if (typeof entry !== 'string') {
      continue;
    }
    const normalized = normalizeUnifiedSearchQuery(entry);
    if (!normalized || normalized === '@') {
      continue;
    }
    const lower = normalized.toLowerCase();
    if (seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    items.push(normalized);
    if (items.length >= RECENT_SEARCHES_MAX) {
      break;
    }
  }

  return items;
}

export function addRecentSearch(list: readonly string[], query: string): string[] {
  const normalized = normalizeUnifiedSearchQuery(query);
  if (!normalized || normalized === '@') {
    return [...list];
  }

  const lower = normalized.toLowerCase();
  const filtered = list.filter((item) => item.trim().toLowerCase() !== lower);
  return [normalized, ...filtered].slice(0, RECENT_SEARCHES_MAX);
}

export function removeRecentSearch(list: readonly string[], query: string): string[] {
  const lower = query.trim().toLowerCase();
  return list.filter((item) => item.trim().toLowerCase() !== lower);
}

export function serializeRecentSearches(list: readonly string[]): string {
  return JSON.stringify(list.slice(0, RECENT_SEARCHES_MAX));
}
