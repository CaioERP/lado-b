import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import albumFixture from '../../../tests/fixtures/deezer-album.json';
import tracksFixture from '../../../tests/fixtures/deezer-album-tracks.json';
import { createDeezerCatalog } from './deezer';
import { createFakeFetch } from './testing/fake-fetch';

describe('createDeezerCatalog', () => {
  it('maps HTTP 404 and API error 800 to not_found', async () => {
    const http404Catalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/artist\/10$/,
          respond: { status: 404 },
        },
      ]),
    );
    const http404Result = await http404Catalog.fetchDeezerArtist(10);
    expect(http404Result).toMatchObject({ ok: false, reason: 'not_found' });

    const api800Catalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/artist\/11$/,
          respond: {
            status: 200,
            json: { error: { type: 'DataException', message: 'no data', code: 800 } },
          },
        },
      ]),
    );
    const api800Result = await api800Catalog.fetchDeezerArtist(11);
    expect(api800Result).toMatchObject({ ok: false, reason: 'not_found' });
  });

  it('maps HTTP 429 and API error 4 to rate_limited', async () => {
    const http429Catalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/search\/album\?/,
          respond: { status: 429 },
        },
      ]),
    );
    const http429Result = await http429Catalog.searchDeezerAlbums('transa');
    expect(http429Result).toMatchObject({ ok: false, reason: 'rate_limited' });

    const api4Catalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/search\/album\?/,
          respond: {
            status: 200,
            json: { error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } },
          },
        },
      ]),
    );
    const api4Result = await api4Catalog.searchDeezerAlbums('transa');
    expect(api4Result).toMatchObject({ ok: false, reason: 'rate_limited' });
  });

  it('maps other API errors and non-2xx to upstream_error', async () => {
    const serverErrorCatalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/genre$/,
          respond: { status: 502 },
        },
      ]),
    );
    const serverErrorResult = await serverErrorCatalog.fetchDeezerGenres();
    expect(serverErrorResult).toMatchObject({ ok: false, reason: 'upstream_error' });

    const apiErrorCatalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/genre$/,
          respond: {
            status: 200,
            json: { error: { type: 'ParameterException', message: 'bad param', code: 500 } },
          },
        },
      ]),
    );
    const apiErrorResult = await apiErrorCatalog.fetchDeezerGenres();
    expect(apiErrorResult).toMatchObject({ ok: false, reason: 'upstream_error' });
  });

  it('maps a timeout to timeout and a network failure to upstream_error', async () => {
    const timeoutCatalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/album\/99$/,
          respond: 'timeout',
        },
      ]),
    );
    const timeoutResult = await timeoutCatalog.fetchDeezerAlbumSummary(99);
    expect(timeoutResult).toMatchObject({ ok: false, reason: 'timeout' });

    const networkCatalog = createDeezerCatalog(
      createFakeFetch([
        {
          match: /^https:\/\/api\.deezer\.com\/album\/99$/,
          respond: 'network-error',
        },
      ]),
    );
    const networkResult = await networkCatalog.fetchDeezerAlbumSummary(99);
    expect(networkResult).toMatchObject({ ok: false, reason: 'upstream_error' });
  });

  it('fetches an album with its tracks', async () => {
    const fakeFetch = createFakeFetch([
      {
        match: /^https:\/\/api\.deezer\.com\/album\/104485932$/,
        respond: { status: 200, json: albumFixture },
      },
      {
        match: /^https:\/\/api\.deezer\.com\/album\/104485932\/tracks\?limit=500$/,
        respond: { status: 200, json: tracksFixture },
      },
    ]);
    const catalog = createDeezerCatalog(fakeFetch);

    const result = await catalog.fetchDeezerAlbumWithTracks(104485932);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.deezerId).toBe(104485932);
      expect(result.data.title).toBe('Clube Da Esquina');
      expect(result.data.artist).toBe('Milton Nascimento');
      expect(result.data.year).toBe(1972);
      expect(result.data.tracks).toHaveLength(3);
      expect(result.data.tracks[0]?.title).toBe('Tudo Que Você Podia Ser');
    }
    expect(fakeFetch.calls).toHaveLength(2);
  });

  it('passes the cache policy to fetch', async () => {
    const fakeFetch = createFakeFetch([
      {
        match: /^https:\/\/api\.deezer\.com\/search\/album\?/,
        respond: { status: 200, json: { data: [] } },
      },
      {
        match: /^https:\/\/api\.deezer\.com\/album\/123$/,
        respond: { status: 200, json: albumFixture },
      },
      {
        match: /^https:\/\/api\.deezer\.com\/album\/123\/tracks\?limit=500$/,
        respond: { status: 200, json: tracksFixture },
      },
    ]);
    const catalog = createDeezerCatalog(fakeFetch);

    await catalog.searchDeezerAlbums('clube');
    await catalog.fetchDeezerAlbumWithTracks(123);

    expect(fakeFetch.calls).toHaveLength(3);
    const searchInit = fakeFetch.calls[0]?.init as
      | (RequestInit & {
          next?: { revalidate?: number };
        })
      | undefined;
    expect(searchInit?.next?.revalidate).toBe(300);

    const albumInit = fakeFetch.calls[1]?.init;
    expect(albumInit?.cache).toBe('no-store');
  });

  it('throws on unmatched URLs in fake fetch', async () => {
    const fakeFetch = createFakeFetch([]);
    await expect(fakeFetch('https://api.deezer.com/unmatched')).rejects.toThrow(
      'fake fetch: no route for https://api.deezer.com/unmatched',
    );
  });
});
