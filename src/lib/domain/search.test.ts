import { describe, expect, it } from 'vitest';
import {
  escapeLikePattern,
  normalizeMatchText,
  normalizeSearchQuery,
  pickSearchArtistMatches,
  stripAccents,
} from './search';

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

describe('pickSearchArtistMatches', () => {
  // Real Deezer /search/artist samples (name, fans), relevance order preserved.
  const caetano = [
    { name: 'Caetano Veloso', fans: 2184144 },
    { name: 'Caetano', fans: 556 },
    { name: 'Caetano Pensamento', fans: 35 },
  ];
  const daftPunk = [
    { name: 'Daft Punk', fans: 5258578 },
    { name: 'Empire of the Sun', fans: 451883 },
  ];
  const tropicalia = [
    { name: 'Tropicalia', fans: 123 },
    { name: 'Tropykália', fans: 78127 },
  ];
  const blonde = [
    { name: 'Frank Ocean', fans: 1288169 },
    { name: 'Blonde', fans: 38089 },
  ];
  const gil = [
    { name: 'Gilberto Gil', fans: 947607 },
    { name: 'Frei Gilson', fans: 164695 },
    { name: 'Preta Gil', fans: 381047 },
    { name: 'Gil', fans: 846 },
  ];

  it('normalizes accents, case and punctuation', () => {
    expect(normalizeMatchText('  Tropicália — Ou Panis! ')).toBe('tropicalia ou panis');
  });

  it('surfaces the artist when the query is the start of its name', () => {
    expect(pickSearchArtistMatches('caetano', caetano).map((a) => a.name)).toEqual([
      'Caetano Veloso',
    ]);
    expect(pickSearchArtistMatches('Veloso', caetano).map((a) => a.name)).toEqual([
      'Caetano Veloso',
    ]);
  });

  it('surfaces the artist when its full name is inside an "album + artist" query', () => {
    expect(pickSearchArtistMatches('Discovery Daft Punk', daftPunk).map((a) => a.name)).toEqual([
      'Daft Punk',
    ]);
  });

  it('ignores tiny namesake artists and non-matching names', () => {
    expect(pickSearchArtistMatches('Tropicalia', tropicalia)).toEqual([]);
  });

  it('does not push a namesake artist above an exact album-title match by someone else', () => {
    const topAlbums = [{ title: 'Blonde', artist: 'Frank Ocean' }];
    expect(pickSearchArtistMatches('Blonde', blonde, topAlbums)).toEqual([]);
    // ...but an artist search for the album's own artist still works.
    expect(pickSearchArtistMatches('frank ocean', blonde, topAlbums).map((a) => a.name)).toEqual([
      'Frank Ocean',
    ]);
  });

  it('keeps at most two artists, and the second only if reasonably popular', () => {
    expect(pickSearchArtistMatches('gil', gil).map((a) => a.name)).toEqual([
      'Gilberto Gil',
      'Frei Gilson',
    ]);
    expect(
      pickSearchArtistMatches('caetano', [
        { name: 'Caetano Veloso', fans: 2_000_000 },
        { name: 'Caetano Brasil', fans: 9000 },
      ]).map((a) => a.name),
    ).toEqual(['Caetano Veloso']);
  });

  it('returns nothing for one-character queries', () => {
    expect(pickSearchArtistMatches('g', gil)).toEqual([]);
  });
});
