import { describe, expect, it } from 'vitest';
import {
  addRecentSearch,
  parseRecentSearches,
  RECENT_SEARCHES_MAX,
  recentSearchesStorageKey,
  removeRecentSearch,
  serializeRecentSearches,
} from './recent-searches';

describe('recent searches helpers', () => {
  it('namespaces storage keys per user id', () => {
    expect(recentSearchesStorageKey('user-1')).toBe('lado-b:buscas:user-1');
  });

  it('parses invalid or non-array JSON safely as empty array', () => {
    expect(parseRecentSearches(null)).toEqual([]);
    expect(parseRecentSearches('')).toEqual([]);
    expect(parseRecentSearches('{bad json')).toEqual([]);
    expect(parseRecentSearches('{"q":"gal"}')).toEqual([]);
    expect(parseRecentSearches('[123, "", "   ", "@", "gal costa"]')).toEqual(['gal costa']);
  });

  it('adds queries to the front, moves duplicates to top, and caps at 5', () => {
    let list: string[] = [];
    for (const q of ['um', 'dois', 'tres', 'quatro', 'cinco', 'seis']) {
      list = addRecentSearch(list, q);
    }
    expect(list).toHaveLength(RECENT_SEARCHES_MAX);
    expect(list).toEqual(['seis', 'cinco', 'quatro', 'tres', 'dois']);

    list = addRecentSearch(list, '  TRES  ');
    expect(list).toEqual(['TRES', 'seis', 'cinco', 'quatro', 'dois']);

    expect(addRecentSearch(list, '   ')).toEqual(list);
    expect(addRecentSearch(list, '@')).toEqual(list);
  });

  it('removes a single entry cleanly', () => {
    const list = ['gal costa', 'clube da esquina', 'theo'];
    expect(removeRecentSearch(list, 'clube da esquina')).toEqual(['gal costa', 'theo']);
    expect(parseRecentSearches(serializeRecentSearches(list))).toEqual(list);
  });
});
