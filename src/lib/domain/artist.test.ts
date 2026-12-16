import { describe, expect, it } from 'vitest';
import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import {
  buildArtistDiscography,
  computeViewerArtistStats,
  dedupeArtistDeezerAlbums,
  normalizeDiscographyTitle,
  parseDeezerArtistIdParam,
  sortArtistLadoBAlbums,
  type ArtistLadoBAlbum,
} from './artist';

function makeDeezerAlbum(overrides: Partial<DeezerArtistAlbum> = {}): DeezerArtistAlbum {
  return {
    id: 1,
    title: 'Album',
    coverUrl: 'https://cdn.example/cover.jpg',
    genreId: 75,
    fans: 1000,
    year: 1972,
    recordType: 'album',
    ...overrides,
  };
}

function makeLadoBAlbum(overrides: Partial<ArtistLadoBAlbum> = {}): ArtistLadoBAlbum {
  return {
    id: 'album-1',
    deezerId: 100,
    title: 'Transa',
    coverUrl: 'https://cdn.example/transa.jpg',
    year: 1972,
    reviewCount: 2,
    averageScore: 9.0,
    viewerScore: null,
    ...overrides,
  };
}

describe('parseDeezerArtistIdParam', () => {
  it('parses valid positive integer strings', () => {
    expect(parseDeezerArtistIdParam('3374')).toBe(3374);
    expect(parseDeezerArtistIdParam(' 15917 ')).toBe(15917);
  });

  it('rejects zero, negative, non-numeric, decimal, empty, and oversized values', () => {
    expect(parseDeezerArtistIdParam('0')).toBeNull();
    expect(parseDeezerArtistIdParam('-12')).toBeNull();
    expect(parseDeezerArtistIdParam('12.5')).toBeNull();
    expect(parseDeezerArtistIdParam('abc')).toBeNull();
    expect(parseDeezerArtistIdParam('123abc')).toBeNull();
    expect(parseDeezerArtistIdParam('')).toBeNull();
    expect(parseDeezerArtistIdParam('1234567890123456')).toBeNull();
  });
});

describe('normalizeDiscographyTitle', () => {
  it('is case- and diacritics-insensitive', () => {
    expect(normalizeDiscographyTitle('Tropicália')).toBe('tropicalia');
    expect(normalizeDiscographyTitle('  TROPICALIA  ')).toBe('tropicalia');
    expect(normalizeDiscographyTitle('Construção')).toBe('construcao');
  });

  it('strips trailing parenthetical, bracketed, and dash edition/remaster suffixes', () => {
    expect(normalizeDiscographyTitle('Abbey Road (Remastered)')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Abbey Road (2019 Mix)')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Abbey Road (Super Deluxe Edition)')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Abbey Road [Deluxe]')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Abbey Road - Remaster')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Abbey Road - 2011 Remastered')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Transa (Remasterizado 2018)')).toBe('transa');
    expect(normalizeDiscographyTitle('Construção (Edição Especial)')).toBe('construcao');
    expect(
      normalizeDiscographyTitle('Dark Side of the Moon (50th Anniversary) - 2023 Remaster'),
    ).toBe('dark side of the moon');
  });

  it('preserves meaningful parentheticals like self-titled release years and avoids empty titles', () => {
    expect(normalizeDiscographyTitle('Caetano Veloso (1968)')).toBe('caetano veloso (1968)');
    expect(normalizeDiscographyTitle('Caetano Veloso (1969)')).toBe('caetano veloso (1969)');
    expect(normalizeDiscographyTitle('Clube da Esquina 2')).toBe('clube da esquina 2');
    expect(normalizeDiscographyTitle('Deluxe')).toBe('deluxe');
    expect(normalizeDiscographyTitle('(Remastered)')).toBe('(remastered)');
  });
});

describe('sortArtistLadoBAlbums', () => {
  it('sorts by year descending with nulls last and title ascending on ties', () => {
    const sorted = sortArtistLadoBAlbums([
      makeLadoBAlbum({ id: 'a', title: 'Sem Ano', year: null }),
      makeLadoBAlbum({ id: 'b', title: 'Transa', year: 1972 }),
      makeLadoBAlbum({ id: 'c', title: 'Araçá Azul', year: 1973 }),
      makeLadoBAlbum({ id: 'd', title: 'Caetano Veloso', year: 1968 }),
      makeLadoBAlbum({ id: 'e', title: 'Bicho', year: 1972 }),
    ]);

    expect(sorted.map((album) => album.id)).toEqual(['c', 'e', 'b', 'd', 'a']);
  });
});

describe('computeViewerArtistStats', () => {
  it('returns null when the viewer has not rated any album by the artist', () => {
    expect(computeViewerArtistStats([])).toBeNull();
    expect(
      computeViewerArtistStats([
        makeLadoBAlbum({ id: 'a', viewerScore: null }),
        makeLadoBAlbum({ id: 'b', viewerScore: null }),
      ]),
    ).toBeNull();
  });

  it('computes count, average, and top album with deterministic tie-breaking', () => {
    const stats = computeViewerArtistStats([
      makeLadoBAlbum({ id: 'a', title: 'Tropicália', year: 1968, viewerScore: 9.5 }),
      makeLadoBAlbum({ id: 'b', title: 'Transa', year: 1972, viewerScore: 9.5 }),
      makeLadoBAlbum({ id: 'c', title: 'Araçá Azul', year: 1973, viewerScore: 8.0 }),
      makeLadoBAlbum({ id: 'd', title: 'Unrated', year: 2021, viewerScore: null }),
    ]);

    expect(stats).not.toBeNull();
    expect(stats?.ratedCount).toBe(3);
    expect(stats?.averageScore).toBeCloseTo(9.0, 5);
    // Tie on 9.5 breaks in favor of newer year (1972 Transa over 1968 Tropicália)
    expect(stats?.topAlbum).toEqual({
      id: 'b',
      title: 'Transa',
      score: 9.5,
    });
  });
});

describe('dedupeArtistDeezerAlbums', () => {
  it('keeps only recordType "album" and deduplicates remasters/deluxe keeping oldest/first', () => {
    const deduped = dedupeArtistDeezerAlbums([
      makeDeezerAlbum({ id: 1, title: 'Single Track', recordType: 'single', year: 2020 }),
      makeDeezerAlbum({ id: 2, title: 'Mini EP', recordType: 'ep', year: 2019 }),
      makeDeezerAlbum({ id: 3, title: 'Greatest Hits', recordType: 'compile', year: 2015 }),
      makeDeezerAlbum({
        id: 10,
        title: 'Transa (Remastered 2012)',
        recordType: 'album',
        year: 2012,
      }),
      makeDeezerAlbum({ id: 11, title: 'Transa', recordType: 'album', year: 1972 }),
      makeDeezerAlbum({
        id: 12,
        title: 'Transa - Deluxe Edition',
        recordType: 'album',
        year: 2022,
      }),
      makeDeezerAlbum({ id: 20, title: 'Cinema Transcendental', recordType: 'album', year: 1979 }),
      makeDeezerAlbum({
        id: 21,
        title: 'Cinema Transcendental (Remastered)',
        recordType: 'album',
        year: 1979,
      }),
      makeDeezerAlbum({ id: 30, title: 'Bicho (Deluxe)', recordType: 'album', year: null }),
      makeDeezerAlbum({ id: 31, title: 'Bicho', recordType: 'album', year: 1977 }),
    ]);

    expect(deduped.map((album) => album.id)).toEqual([11, 20, 31]);
  });
});

describe('buildArtistDiscography', () => {
  it('excludes albums already shown in No Lado B (by deezerId or normalized title), attaches local UUIDs, and sorts by year desc', () => {
    const deezerAlbums: DeezerArtistAlbum[] = [
      makeDeezerAlbum({ id: 201, title: 'Tropicália', year: 1968, recordType: 'album' }),
      makeDeezerAlbum({
        id: 202,
        title: 'Tropicália (Remastered)',
        year: 2010,
        recordType: 'album',
      }),
      makeDeezerAlbum({ id: 300, title: 'Transa', year: 1972, recordType: 'album' }),
      makeDeezerAlbum({ id: 400, title: 'Meu Coco', year: 2021, recordType: 'album' }),
      makeDeezerAlbum({ id: 500, title: 'Cores, Nomes', year: 1982, recordType: 'album' }),
      makeDeezerAlbum({ id: 600, title: 'Sem Ano', year: null, recordType: 'album' }),
      makeDeezerAlbum({ id: 700, title: 'Single', year: 2024, recordType: 'single' }),
    ];

    const shownInLadoB = [
      { deezerId: 999, title: 'Tropicália (Edição Especial)' },
      { deezerId: 300, title: 'Transa' },
    ];

    const localMatches = new Map([
      [500, { albumId: 'uuid-cores-nomes', originalYear: 1982 }],
      [400, { albumId: 'uuid-meu-coco', originalYear: 2021 }],
    ]);

    const discography = buildArtistDiscography(deezerAlbums, shownInLadoB, localMatches);

    expect(discography).toEqual([
      {
        deezerId: 400,
        localAlbumId: 'uuid-meu-coco',
        title: 'Meu Coco',
        coverUrl: 'https://cdn.example/cover.jpg',
        year: 2021,
      },
      {
        deezerId: 500,
        localAlbumId: 'uuid-cores-nomes',
        title: 'Cores, Nomes',
        coverUrl: 'https://cdn.example/cover.jpg',
        year: 1982,
      },
      {
        deezerId: 600,
        localAlbumId: null,
        title: 'Sem Ano',
        coverUrl: 'https://cdn.example/cover.jpg',
        year: null,
      },
    ]);
  });
});
