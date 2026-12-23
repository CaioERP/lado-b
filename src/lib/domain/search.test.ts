import { describe, expect, it } from 'vitest';
import {
  buildSearchHref,
  dedupeSongs,
  escapeLikePattern,
  isHandleOnlySearch,
  isSimilarResult,
  normalizeMatchText,
  normalizeSearchQuery,
  normalizeUnifiedSearchQuery,
  orderSearchSections,
  parseSearchTab,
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

describe('parseSearchTab and buildSearchHref', () => {
  it('parses known tabs and falls back to tudo for unknown or missing values', () => {
    expect(parseSearchTab(undefined)).toBe('tudo');
    expect(parseSearchTab('')).toBe('tudo');
    expect(parseSearchTab('desconhecido')).toBe('tudo');
    expect(parseSearchTab('albuns')).toBe('albuns');
    expect(parseSearchTab('  MUSICAS ')).toBe('musicas');
    expect(parseSearchTab(['pessoas', 'albuns'])).toBe('pessoas');
  });

  it('builds /buscar URLs omitting tipo=tudo and keeping group/round params', () => {
    expect(buildSearchHref('tudo', '')).toBe('/buscar');
    expect(buildSearchHref('tudo', '  gal   costa ')).toBe('/buscar?q=gal+costa');
    expect(buildSearchHref('albuns', 'gal costa')).toBe('/buscar?tipo=albuns&q=gal+costa');
    expect(buildSearchHref('musicas', '')).toBe('/buscar?tipo=musicas');
    expect(buildSearchHref('pessoas', '@theo')).toBe('/buscar?tipo=pessoas&q=%40theo');
    expect(buildSearchHref('albuns', 'rumours', 'group-1', 'round-2')).toBe(
      '/buscar?grupo=group-1&rodada=round-2&q=rumours',
    );
  });

  it('normalizes unified search queries while preserving leading @', () => {
    expect(normalizeUnifiedSearchQuery('  @theo   ')).toBe('@theo');
    expect(isHandleOnlySearch('@theo')).toBe(true);
    expect(isHandleOnlySearch('theo')).toBe(false);
  });
});

describe('isSimilarResult', () => {
  it('accepts partial word typos when at least half the words match', () => {
    expect(isSimilarResult('gau costa', ['Gal Costa', 'Gal Costa'])).toBe(true);
    expect(isSimilarResult('gau costa', ['A Pele do Futuro', 'Gal Costa'])).toBe(true);
    expect(isSimilarResult('discovry daft punk', ['Discovery', 'Daft Punk'])).toBe(true);
  });

  it('matches without spaces for punctuation-split names like AC/DC and acdc', () => {
    expect(isSimilarResult('acdc', ['Back in Black', 'AC/DC'])).toBe(true);
    expect(isSimilarResult('ac/dc', ['Back in Black', 'ACDC'])).toBe(true);
  });

  it('rejects nonsense queries against unrelated Deezer results', () => {
    expect(isSimilarResult('zzxqwv', ['MONTAGEM BATIMENTO', 'DJ FRIZER'])).toBe(false);
    expect(isSimilarResult('zzxqwv', ['Discovery', 'Daft Punk'])).toBe(false);
  });

  it('treats non-Latin scripts or symbol-only queries/results as similar', () => {
    expect(isSimilarResult('кино', ['Группа крови', 'Кино'])).toBe(true);
    expect(isSimilarResult('kino', ['Группа крови', 'Кино'])).toBe(true);
    expect(isSimilarResult('!!!', ['Discovery', 'Daft Punk'])).toBe(true);
  });

  it('matches exact multi-word queries and prefixes', () => {
    expect(isSimilarResult('discovery daft punk', ['Discovery', 'Daft Punk'])).toBe(true);
    expect(isSimilarResult('caet vel', ['Transa', 'Caetano Veloso'])).toBe(true);
  });
});

describe('dedupeSongs', () => {
  it('removes repeated songs by the same artist keeping Deezer order', () => {
    const input = [
      { title: 'Força Estranha', artist: 'Gal Costa', albumTitle: 'Gal Tropical' },
      { title: 'Força Estranha (Remastered)', artist: 'Gal Costa', albumTitle: 'Coletânea' },
      { title: 'Baby', artist: 'Gal Costa', albumTitle: 'Gal Costa' },
      { title: 'Força Estranha', artist: 'Caetano Veloso', albumTitle: 'Circuladô' },
    ];
    const clean = (t: string) => t.replace(/\s*\(Remastered\)/i, '');
    expect(dedupeSongs(input, clean)).toEqual([
      input[0],
      input[2],
      input[3],
    ]);
  });

  it('does not collapse distinct non-Latin songs into one entry', () => {
    const input = [
      { title: 'Группа крови', artist: 'Кино' },
      { title: 'Звезда по имени Солнце', artist: 'Кино' },
    ];
    expect(dedupeSongs(input)).toEqual(input);
  });
});

describe('orderSearchSections', () => {
  it('uses default order artist -> albums -> songs -> people and omits empty sections', () => {
    const result = orderSearchSections({
      query: 'gal costa',
      artistCount: 1,
      albums: [{ title: 'Gal Costa' }],
      songs: [],
      people: [{ displayName: 'Ana', username: 'ana' }],
    });
    expect(result).toEqual({
      order: ['artist', 'albums', 'people'],
      peopleFirst: false,
      songsBeforeAlbums: false,
    });
  });

  it('returns only people when query starts with @', () => {
    const result = orderSearchSections({
      query: '@theo',
      artistCount: 1,
      albums: [{ title: 'Theo' }],
      songs: [{ title: 'Theo' }],
      people: [{ displayName: 'Theo', username: 'theo' }],
    });
    expect(result).toEqual({
      order: ['people'],
      peopleFirst: true,
      songsBeforeAlbums: false,
    });
  });

  it('puts people first when display name or @username matches query ignoring accents and case', () => {
    const result = orderSearchSections({
      query: 'LEO',
      artistCount: 1,
      albums: [{ title: 'Leo' }],
      songs: [{ title: 'Leo' }],
      people: [{ displayName: 'Léo Mendes', username: 'leo' }],
    });
    expect(result.order[0]).toBe('people');
    expect(result.peopleFirst).toBe(true);
    expect(result.order).toEqual(['people', 'artist', 'albums', 'songs']);
  });

  it('puts songs before albums when one of top 3 songs matches exact title and no album does', () => {
    const result = orderSearchSections({
      query: 'forca estranha',
      artistCount: 1,
      albums: [{ title: 'Gal Tropical' }],
      songs: [{ title: 'Força Estranha' }],
      people: [],
    });
    expect(result).toEqual({
      order: ['artist', 'songs', 'albums'],
      peopleFirst: false,
      songsBeforeAlbums: true,
    });
  });

  it('keeps albums before songs when an album also matches the exact title', () => {
    const result = orderSearchSections({
      query: 'baby',
      artistCount: 0,
      albums: [{ title: 'Baby' }],
      songs: [{ title: 'Baby' }],
      people: [],
    });
    expect(result.order).toEqual(['albums', 'songs']);
    expect(result.songsBeforeAlbums).toBe(false);
  });
});
