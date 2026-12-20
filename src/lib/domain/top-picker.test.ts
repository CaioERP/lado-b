import { describe, expect, it } from 'vitest';
import {
  filterPinnableAlbums,
  filterPinnableTracks,
  normalizePickerQuery,
  TOP_PICKER_RENDER_LIMIT,
  type PinnableAlbumOption,
  type PinnableTrackOption,
} from './top-picker';

const ALBUMS: PinnableAlbumOption[] = [
  {
    albumId: 'album-1',
    title: 'Acabou Chorare',
    artist: 'Novos Baianos',
    year: 1972,
    coverUrl: null,
    score: 10,
  },
  {
    albumId: 'album-2',
    title: 'Construção',
    artist: 'Chico Buarque',
    year: 1971,
    coverUrl: null,
    score: 9.5,
  },
  {
    albumId: 'album-3',
    title: 'Discovery',
    artist: 'Daft Punk',
    year: 2001,
    coverUrl: null,
    score: 9.0,
  },
  {
    albumId: 'album-4',
    title: 'África Brasil',
    artist: 'Jorge Ben Jor',
    year: 1976,
    coverUrl: null,
    score: 8.5,
  },
];

const TRACKS: PinnableTrackOption[] = [
  {
    trackId: 'track-1',
    albumId: 'album-1',
    title: 'Preta Pretinha',
    artist: 'Novos Baianos',
    albumTitle: 'Acabou Chorare',
    coverUrl: null,
    score: 10,
  },
  {
    trackId: 'track-2',
    albumId: 'album-2',
    title: 'Construção',
    artist: 'Chico Buarque',
    albumTitle: 'Construção',
    coverUrl: null,
    score: 9.5,
  },
  {
    trackId: 'track-3',
    albumId: 'album-3',
    title: 'One More Time',
    artist: 'Daft Punk',
    albumTitle: 'Discovery',
    coverUrl: null,
    score: 9.0,
  },
  {
    trackId: 'track-4',
    albumId: 'album-4',
    title: 'Ponta de Lança Africano (Umbabarauma)',
    artist: 'Jorge Ben Jor',
    albumTitle: 'África Brasil',
    coverUrl: null,
    score: 8.5,
  },
];

describe('top-picker domain helpers', () => {
  it('defines TOP_PICKER_RENDER_LIMIT as 40', () => {
    expect(TOP_PICKER_RENDER_LIMIT).toBe(40);
  });

  describe('normalizePickerQuery', () => {
    it('strips diacritics, lowercases, collapses whitespace, and trims', () => {
      expect(normalizePickerQuery('  ÁFRICA   Brasil \t  ')).toBe('africa brasil');
      expect(normalizePickerQuery('Construção')).toBe('construcao');
      expect(normalizePickerQuery('   ')).toBe('');
    });
  });

  describe('filterPinnableAlbums', () => {
    it('returns all items when query is empty or whitespace-only without mutating input', () => {
      const snapshot = [...ALBUMS];
      expect(filterPinnableAlbums(ALBUMS, '')).toEqual(ALBUMS);
      expect(filterPinnableAlbums(ALBUMS, '   \t  ')).toEqual(ALBUMS);
      expect(ALBUMS).toEqual(snapshot);
    });

    it('matches ignoring diacritics and case', () => {
      expect(filterPinnableAlbums(ALBUMS, 'CONSTRUCAO').map((a) => a.albumId)).toEqual(['album-2']);
      expect(filterPinnableAlbums(ALBUMS, 'africa').map((a) => a.albumId)).toEqual(['album-4']);
    });

    it('matches multi-token queries across title and artist in any order', () => {
      expect(filterPinnableAlbums(ALBUMS, 'daft disco').map((a) => a.albumId)).toEqual(['album-3']);
      expect(filterPinnableAlbums(ALBUMS, 'baianos chorare').map((a) => a.albumId)).toEqual([
        'album-1',
      ]);
    });

    it('returns empty array when any token fails to match', () => {
      expect(filterPinnableAlbums(ALBUMS, 'discovery punk rock')).toEqual([]);
      expect(filterPinnableAlbums(ALBUMS, 'inexistente')).toEqual([]);
    });
  });

  describe('filterPinnableTracks', () => {
    it('returns all items when query is empty or whitespace-only', () => {
      expect(filterPinnableTracks(TRACKS, '')).toEqual(TRACKS);
      expect(filterPinnableTracks(TRACKS, '   ')).toEqual(TRACKS);
    });

    it('matches ignoring diacritics and case', () => {
      expect(filterPinnableTracks(TRACKS, 'lanca').map((t) => t.trackId)).toEqual(['track-4']);
      expect(filterPinnableTracks(TRACKS, 'CONSTRUCAO').map((t) => t.trackId)).toEqual(['track-2']);
    });

    it('matches multi-token queries across track title, artist, and album title', () => {
      expect(filterPinnableTracks(TRACKS, 'time daft discovery').map((t) => t.trackId)).toEqual([
        'track-3',
      ]);
      expect(filterPinnableTracks(TRACKS, 'chorare preta').map((t) => t.trackId)).toEqual([
        'track-1',
      ]);
      expect(
        filterPinnableTracks(TRACKS, 'africa jorge umbabarauma').map((t) => t.trackId),
      ).toEqual(['track-4']);
    });

    it('returns empty array when no tracks match all tokens', () => {
      expect(filterPinnableTracks(TRACKS, 'time baianos')).toEqual([]);
      expect(filterPinnableTracks(TRACKS, 'xyz')).toEqual([]);
    });
  });
});
