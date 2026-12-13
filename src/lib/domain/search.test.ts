import { describe, expect, it } from 'vitest';
import { escapeLikePattern, normalizeSearchQuery, stripAccents } from './search';

describe('search helpers', () => {
  describe('stripAccents', () => {
    it('removes diacritics from Portuguese characters', () => {
      expect(stripAccents('Léo Você Érica São João')).toBe('Leo Voce Erica Sao Joao');
    });
  });

  describe('normalizeSearchQuery', () => {
    it('trims, strips leading @, and collapses whitespace', () => {
      expect(normalizeSearchQuery('  @rafa  ')).toBe('rafa');
      expect(normalizeSearchQuery('  Léo   Mendes ')).toBe('Léo Mendes');
      expect(normalizeSearchQuery(null)).toBe('');
      expect(normalizeSearchQuery('@@@')).toBe('');
    });

    it('caps query length', () => {
      expect(normalizeSearchQuery('a'.repeat(100)).length).toBe(60);
    });
  });

  describe('escapeLikePattern', () => {
    it('escapes %, _, and backslash for SQL LIKE patterns', () => {
      expect(escapeLikePattern('100%_test\\name')).toBe('100\\%\\_test\\\\name');
      expect(escapeLikePattern('rafa')).toBe('rafa');
      expect(escapeLikePattern('%')).toBe('\\%');
      expect(escapeLikePattern('_')).toBe('\\_');
    });
  });
});
