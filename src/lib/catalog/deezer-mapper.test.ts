import { describe, expect, it } from 'vitest';
import albumFixture from '../../../tests/fixtures/deezer-album.json';
import tracksFixture from '../../../tests/fixtures/deezer-album-tracks.json';
import errorFixture from '../../../tests/fixtures/deezer-error.json';
import searchFixture from '../../../tests/fixtures/deezer-search-album.json';
import {
  extractDeezerError,
  mapDeezerAlbumBundle,
  mapDeezerAlbumSummary,
  mapDeezerArtist,
  mapDeezerArtistAlbums,
  mapDeezerArtistSearchResponse,
  mapDeezerGenres,
  mapDeezerRelatedArtists,
  mapDeezerSearchResponse,
  mapDeezerTrackSearchResponse,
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
    expect(bundle?.artistDeezerId).toBe(15917);
    expect(bundle?.year).toBe(1972);
    expect(bundle?.trackCount).toBe(3);

    // Tracks sorted by (discNumber, position), duplicate slot (1,1) bumped to (1,2)
    expect(bundle?.tracks).toEqual([
      {
        deezerId: 1001,
        discNumber: 1,
        position: 1,
        title: 'Tudo Que Você Podia Ser',
        durationS: 177,
      },
      { deezerId: 1002, discNumber: 1, position: 2, title: 'Cais', durationS: 165 },
      {
        deezerId: 1003,
        discNumber: 2,
        position: 1,
        title: 'Paisagem Da Janela',
        durationS: 178,
      },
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

  it('maps discovery endpoints (related artists, artist albums, genres, album summary)', () => {
    const related = mapDeezerRelatedArtists({
      data: [
        {
          id: 42,
          name: 'Lô Borges',
          nb_fan: 120000,
          picture_medium: 'http://cdn-images.dzcdn.net/artist/42/250x250.jpg',
        },
        { id: 42, name: 'Duplicate', nb_fan: 10 },
        { id: 0, name: 'Invalid', nb_fan: 10 },
      ],
    });
    expect(related).toEqual([
      {
        id: 42,
        name: 'Lô Borges',
        nbFan: 120000,
        pictureUrl: 'https://cdn-images.dzcdn.net/artist/42/250x250.jpg',
      },
    ]);

    const albums = mapDeezerArtistAlbums({
      data: [
        {
          id: 901,
          title: 'A Via-Láctea',
          cover_big: 'http://cdn-images.dzcdn.net/cover/901/500x500.jpg',
          genre_id: 75,
          fans: 18500,
          release_date: '1979-01-01',
          record_type: 'album',
        },
        {
          id: 902,
          title: 'Single Avulso',
          genre_id: -1,
          fans: 300,
          release_date: '2020-05-10',
          record_type: 'single',
        },
      ],
    });
    expect(albums).toEqual([
      {
        id: 901,
        title: 'A Via-Láctea',
        coverUrl: 'https://cdn-images.dzcdn.net/cover/901/500x500.jpg',
        genreId: 75,
        fans: 18500,
        year: 1979,
        recordType: 'album',
      },
      {
        id: 902,
        title: 'Single Avulso',
        coverUrl: null,
        genreId: null,
        fans: 300,
        year: 2020,
        recordType: 'single',
      },
    ]);

    const genres = mapDeezerGenres({
      data: [
        { id: 0, name: 'Todos' },
        { id: 75, name: 'Música Brasileira' },
        { id: 152, name: 'Rock & Pop' },
      ],
    });
    expect(genres).toEqual([
      { id: 75, name: 'Música Brasileira', slug: 'musica-brasileira' },
      { id: 152, name: 'Rock & Pop', slug: 'rock-e-pop' },
    ]);

    const summary = mapDeezerAlbumSummary({
      ...albumFixture,
      fans: 88210,
      genre_id: 75,
    });
    expect(summary).toEqual({
      deezerId: 104485932,
      artistDeezerId: 15917,
      artistName: 'Milton Nascimento',
      fans: 88210,
      genreId: 75,
      genreSlug: 'musica-brasileira',
      coverUrl: 'https://cdn-images.dzcdn.net/images/cover/clube/1000x1000.jpg',
      year: 1972,
    });
  });

  it('maps artist profile payload with picture priority, https upgrade, and invalid guards', () => {
    expect(
      mapDeezerArtist({
        id: 15917,
        name: '  Milton Nascimento  ',
        picture_xl: 'http://cdn-images.dzcdn.net/images/artist/15917/1000x1000.jpg',
        picture_big: 'https://cdn-images.dzcdn.net/images/artist/15917/500x500.jpg',
      }),
    ).toEqual({
      id: 15917,
      name: 'Milton Nascimento',
      pictureUrl: 'https://cdn-images.dzcdn.net/images/artist/15917/1000x1000.jpg',
    });

    expect(
      mapDeezerArtist({
        id: '3374',
        name: 'Caetano Veloso',
        picture_xl: '',
        picture_big: 'https://cdn-images.dzcdn.net/images/artist/3374/500x500.jpg',
      }),
    ).toEqual({
      id: 3374,
      name: 'Caetano Veloso',
      pictureUrl: 'https://cdn-images.dzcdn.net/images/artist/3374/500x500.jpg',
    });

    expect(
      mapDeezerArtist({
        id: 42,
        name: 'Sem Foto',
      }),
    ).toEqual({
      id: 42,
      name: 'Sem Foto',
      pictureUrl: null,
    });

    expect(mapDeezerArtist({ id: 0, name: 'Zero' })).toBeNull();
    expect(mapDeezerArtist({ id: -5, name: 'Negative' })).toBeNull();
    expect(mapDeezerArtist({ id: 42, name: '   ' })).toBeNull();
    expect(mapDeezerArtist(null)).toBeNull();
  });
});

describe('mapDeezerArtistSearchResponse', () => {
  it('maps id, name, picture and fans, dropping invalid rows and duplicates', () => {
    const payload = {
      data: [
        {
          id: 232,
          name: ' Caetano Veloso ',
          picture_xl: 'http://cdn-images.dzcdn.net/images/artist/x/1000x1000.jpg',
          nb_fan: 2184144,
        },
        { id: 232, name: 'Caetano Veloso', nb_fan: 1 },
        { id: 0, name: 'Bad id', nb_fan: 10 },
        { id: 99, name: '   ', nb_fan: 10 },
        { id: '4895294', name: 'Caetano', nb_fan: '556' },
      ],
    };

    expect(mapDeezerArtistSearchResponse(payload)).toEqual([
      {
        id: 232,
        name: 'Caetano Veloso',
        pictureUrl: 'https://cdn-images.dzcdn.net/images/artist/x/1000x1000.jpg',
        fans: 2184144,
      },
      { id: 4895294, name: 'Caetano', pictureUrl: null, fans: 556 },
    ]);
  });

  it('returns an empty list for malformed payloads', () => {
    expect(mapDeezerArtistSearchResponse(null)).toEqual([]);
    expect(mapDeezerArtistSearchResponse({ data: 'nope' })).toEqual([]);
  });
  it('maps /search/track payloads, deduplicates track ids, and skips rows without id or album', () => {
    const items = mapDeezerTrackSearchResponse({
      data: [
        {
          id: 5001,
          title: 'Tudo Que Você Podia Ser',
          duration: 177,
          artist: { id: 15917, name: 'Milton Nascimento' },
          album: {
            id: 104485932,
            title: 'Clube Da Esquina',
            cover_medium: 'http://cdn-images.dzcdn.net/images/cover/clube/250x250.jpg',
          },
        },
        {
          id: 5001,
          title: 'Duplicate Track',
          duration: 177,
          artist: { id: 15917, name: 'Milton Nascimento' },
          album: { id: 104485932, title: 'Clube Da Esquina' },
        },
        {
          id: 0,
          title: 'Missing ID',
          duration: 100,
          artist: { name: 'Artista' },
          album: { id: 99, title: 'Album' },
        },
        {
          id: 5002,
          title: 'Missing Album',
          duration: 100,
          artist: { name: 'Artista' },
        },
        {
          id: 5003,
          title: 'Nights',
          duration: '307',
          artist: { name: 'Frank Ocean' },
          album: {
            id: 344137457,
            title: 'Blonde',
            cover_big: 'https://cdn-images.dzcdn.net/images/cover/blonde/500x500.jpg',
          },
        },
      ],
    });

    expect(items).toEqual([
      {
        deezerTrackId: 5001,
        title: 'Tudo Que Você Podia Ser',
        durationS: 177,
        artist: 'Milton Nascimento',
        albumDeezerId: 104485932,
        albumTitle: 'Clube Da Esquina',
        coverUrl: 'https://cdn-images.dzcdn.net/images/cover/clube/250x250.jpg',
      },
      {
        deezerTrackId: 5003,
        title: 'Nights',
        durationS: 307,
        artist: 'Frank Ocean',
        albumDeezerId: 344137457,
        albumTitle: 'Blonde',
        coverUrl: 'https://cdn-images.dzcdn.net/images/cover/blonde/500x500.jpg',
      },
    ]);
  });
});
