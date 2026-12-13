import { describe, expect, it } from 'vitest';
import albumFixture from '../../../tests/fixtures/deezer-album.json';
import tracksFixture from '../../../tests/fixtures/deezer-album-tracks.json';
import errorFixture from '../../../tests/fixtures/deezer-error.json';
import searchFixture from '../../../tests/fixtures/deezer-search-album.json';
import {
  extractDeezerError,
  mapDeezerAlbumBundle,
  mapDeezerSearchResponse,
  parseReleaseYear,
} from './deezer-types';

describe('Deezer response mappers (saved JSON fixtures)', () => {
  it('maps search results, deduplicates ids, upgrades http links, and drops invalid rows', () => {
    const items = mapDeezerSearchResponse(searchFixture);

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      deezerId: 344137457,
      title: 'Blonde',
      artist: 'Frank Ocean',
      year: 2016,
      coverUrl: 'https://cdn-images.dzcdn.net/images/cover/abc/1000x1000.jpg',
      trackCount: 17,
      deezerUrl: 'https://www.deezer.com/album/344137457',
    });
    expect(items[1]).toEqual({
      deezerId: 104485932,
      title: 'Clube Da Esquina',
      artist: 'Milton Nascimento',
      year: null,
      coverUrl: 'https://cdn-images.dzcdn.net/images/cover/cde/250x250.jpg',
      trackCount: 21,
      deezerUrl: 'https://www.deezer.com/album/104485932',
    });
  });

  it('maps album details, multi-disc tracks with collision resolution, and deduplicated broad genres', () => {
    const bundle = mapDeezerAlbumBundle(albumFixture, tracksFixture);

    expect(bundle).not.toBeNull();
    expect(bundle?.deezerId).toBe(104485932);
    expect(bundle?.title).toBe('Clube Da Esquina');
    expect(bundle?.artist).toBe('Milton Nascimento');
    expect(bundle?.year).toBe(1972);
    expect(bundle?.trackCount).toBe(3);

    // Tracks sorted by (discNumber, position), duplicate slot (1,1) bumped to (1,2)
    expect(bundle?.tracks).toEqual([
      { discNumber: 1, position: 1, title: 'Tudo Que Você Podia Ser', durationS: 177 },
      { discNumber: 1, position: 2, title: 'Cais', durationS: 165 },
      { discNumber: 2, position: 1, title: 'Paisagem Da Janela', durationS: 178 },
    ]);

    expect(bundle?.genres).toEqual([
      { slug: 'musica-brasileira', name: 'Música Brasileira', source: 'deezer' },
      { slug: 'rock-e-pop', name: 'Rock & Pop', source: 'deezer' },
    ]);
  });

  it('detects Deezer 200 error payloads', () => {
    expect(extractDeezerError(errorFixture)).toEqual({
      code: 800,
      type: 'DataException',
      message: 'no data',
    });
    expect(extractDeezerError(albumFixture)).toBeNull();
  });

  it('parses release years safely', () => {
    expect(parseReleaseYear('2024-06-07')).toBe(2024);
    expect(parseReleaseYear('1972')).toBe(1972);
    expect(parseReleaseYear('0000-00-00')).toBeNull();
    expect(parseReleaseYear('')).toBeNull();
    expect(parseReleaseYear(null)).toBeNull();
  });
});
