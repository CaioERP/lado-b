import { describe, expect, it, vi } from 'vitest';
import {
  lookupMusicBrainzArtistCatalog,
  MUSICBRAINZ_ARTIST_PAGE_LIMIT,
} from './musicbrainz-core.mjs';

const MB_ARTIST_1 = '11111111-1111-4111-8111-111111111111';
const MB_ARTIST_2 = '22222222-2222-4222-8222-222222222222';
const RG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('lookupMusicBrainzArtistCatalog', () => {
  it('retries 503 with 3s, 6s, 9s delays and succeeds when 200 arrives', async () => {
    const sleepCalls: number[] = [];
    let urlAttempts = 0;

    const fetchMock = vi.fn(async (rawUrl: string | URL | Request) => {
      const url = String(rawUrl);
      if (url.includes('/ws/2/url')) {
        urlAttempts += 1;
        if (urlAttempts <= 3) {
          return new Response('Service Unavailable', { status: 503 });
        }
        return jsonResponse({
          relations: [{ artist: { id: MB_ARTIST_1, name: 'Caetano Veloso' } }],
        });
      }

      return jsonResponse({
        count: 1,
        'release-groups': [
          {
            id: RG_A,
            title: 'Transa',
            'primary-type': 'Album',
            'secondary-types': [],
            'first-release-date': '1972-01',
          },
        ],
      });
    }) as unknown as typeof fetch;

    let clock = 1_000_000;
    const result = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 232,
        artistName: 'Caetano Veloso',
        deezerAlbumTitles: ['Transa'],
      },
      {
        fetchImpl: fetchMock,
        minIntervalMs: 1100,
        now: () => clock,
        sleep: async (ms: number) => {
          sleepCalls.push(ms);
          clock += ms;
        },
      },
    );

    expect(urlAttempts).toBe(4);
    expect(sleepCalls).toContain(3000);
    expect(sleepCalls).toContain(6000);
    expect(sleepCalls).toContain(9000);
    expect(result).toEqual({
      status: 'ready',
      musicbrainzArtistId: MB_ARTIST_1,
      releases: [
        {
          id: RG_A,
          title: 'Transa',
          year: 1972,
          primaryType: 'Album',
          secondaryTypes: [],
        },
      ],
    });
  });

  it('falls back to exact artistname when /url returns 404 and requires >=2 matches (or 1 for single-album artist)', async () => {
    const fetchMock = vi.fn(async (rawUrl: string | URL | Request) => {
      const url = String(rawUrl);
      if (url.includes('/ws/2/url')) {
        return new Response('Not Found', { status: 404 });
      }
      if (url.includes('artistname')) {
        return jsonResponse({
          'release-groups': [
            {
              id: RG_A,
              title: 'Transa',
              'artist-credit': [{ artist: { id: MB_ARTIST_1, name: 'Caetano Veloso' } }],
            },
            {
              id: RG_B,
              title: 'Qualquer Coisa',
              'artist-credit': [{ artist: { id: MB_ARTIST_1, name: 'Caetano Veloso' } }],
            },
          ],
        });
      }
      return jsonResponse({
        count: 1,
        'release-groups': [
          {
            id: RG_A,
            title: 'Transa',
            'primary-type': 'Album',
            'secondary-types': [],
            'first-release-date': '1972',
          },
        ],
      });
    }) as unknown as typeof fetch;

    const okResult = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 232,
        artistName: 'Caetano Veloso',
        deezerAlbumTitles: ['Transa', 'Qualquer Coisa (Remastered)'],
      },
      { fetchImpl: fetchMock, minIntervalMs: 0, retryDelaysMs: [0, 0, 0] },
    );

    expect(okResult.status).toBe('ready');
    if (okResult.status === 'ready') {
      expect(okResult.musicbrainzArtistId).toBe(MB_ARTIST_1);
    }

    // With 2 Deezer albums but only 1 matching title, returns not_found.
    const onlyOneMatch = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 232,
        artistName: 'Caetano Veloso',
        deezerAlbumTitles: ['Transa', 'Disco Inexistente'],
      },
      { fetchImpl: fetchMock, minIntervalMs: 0, retryDelaysMs: [0, 0, 0] },
    );
    expect(onlyOneMatch).toEqual({ status: 'not_found' });

    // With 1 Deezer album and 1 matching title, resolves.
    const singleAlbumArtist = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 232,
        artistName: 'Caetano Veloso',
        deezerAlbumTitles: ['Transa'],
      },
      { fetchImpl: fetchMock, minIntervalMs: 0, retryDelaysMs: [0, 0, 0] },
    );
    expect(singleAlbumArtist.status).toBe('ready');
  });

  it('disambiguates when /url points to two artists (e.g. Nirvana) using Deezer title matches', async () => {
    const fetchMock = vi.fn(async (rawUrl: string | URL | Request) => {
      const url = String(rawUrl);
      if (url.includes('/ws/2/url')) {
        return jsonResponse({
          relations: [
            { artist: { id: MB_ARTIST_1, name: 'Nirvana' } },
            { artist: { id: MB_ARTIST_2, name: 'Nirvana' } },
          ],
        });
      }
      expect(url).toContain('status%3Aofficial');
      if (url.includes(`arid%3A${MB_ARTIST_1}`)) {
        return jsonResponse({
          'release-groups': [
            {
              id: '00000000-0000-4000-8000-000000000001',
              title: 'The Story of Simon Simopath',
              'artist-credit': [{ artist: { id: MB_ARTIST_1, name: 'Nirvana' } }],
            },
            {
              id: '00000000-0000-4000-8000-000000000002',
              title: 'Nevermind',
              'artist-credit': [{ artist: { id: MB_ARTIST_2, name: 'Nirvana' } }],
            },
            {
              id: '00000000-0000-4000-8000-000000000003',
              title: 'In Utero',
              'artist-credit': [{ artist: { id: MB_ARTIST_2, name: 'Nirvana' } }],
            },
          ],
        });
      }
      expect(url).toContain(`arid%3A${MB_ARTIST_2}`);
      return jsonResponse({
        count: 2,
        'release-groups': [
          {
            id: RG_A,
            title: 'Nevermind',
            'primary-type': 'Album',
            'secondary-types': [],
            'first-release-date': '1991-09-24',
          },
          {
            id: RG_B,
            title: 'In Utero',
            'primary-type': 'Album',
            'secondary-types': [],
            'first-release-date': '1993-09-13',
          },
        ],
      });
    }) as unknown as typeof fetch;

    const result = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 415,
        artistName: 'Nirvana',
        deezerAlbumTitles: ['Nevermind', 'In Utero'],
      },
      { fetchImpl: fetchMock, minIntervalMs: 0, retryDelaysMs: [0, 0, 0] },
    );

    expect(result).toEqual({
      status: 'ready',
      musicbrainzArtistId: MB_ARTIST_2,
      releases: [
        {
          id: RG_A,
          title: 'Nevermind',
          year: 1991,
          primaryType: 'Album',
          secondaryTypes: [],
        },
        {
          id: RG_B,
          title: 'In Utero',
          year: 1993,
          primaryType: 'Album',
          secondaryTypes: [],
        },
      ],
    });
  });

  it('paginates across two pages and concatenates releases', async () => {
    const page1Groups = Array.from({ length: MUSICBRAINZ_ARTIST_PAGE_LIMIT }, (_, idx) => ({
      id: `10000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
      title: `Album ${idx + 1}`,
      'primary-type': 'Album',
      'secondary-types': [],
      'first-release-date': '1980',
    }));

    const fetchMock = vi.fn(async (rawUrl: string | URL | Request) => {
      const url = String(rawUrl);
      if (url.includes('/ws/2/url')) {
        return jsonResponse({
          relations: [{ artist: { id: MB_ARTIST_1, name: 'Artist' } }],
        });
      }
      if (url.includes('offset=100')) {
        return jsonResponse({
          count: 101,
          'release-groups': [
            {
              id: RG_B,
              title: 'Album 101',
              'primary-type': 'EP',
              'secondary-types': [],
              'first-release-date': '1981',
            },
          ],
        });
      }
      return jsonResponse({
        count: 101,
        'release-groups': page1Groups,
      });
    }) as unknown as typeof fetch;

    const result = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 99,
        artistName: 'Artist',
        deezerAlbumTitles: ['Album 1'],
      },
      { fetchImpl: fetchMock, minIntervalMs: 0, retryDelaysMs: [0, 0, 0] },
    );

    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.releases).toHaveLength(101);
      expect(result.releases[100]).toEqual({
        id: RG_B,
        title: 'Album 101',
        year: 1981,
        primaryType: 'EP',
        secondaryTypes: [],
      });
    }
  });

  it('discards partial results and returns error when a subsequent page fails', async () => {
    const page1Groups = Array.from({ length: MUSICBRAINZ_ARTIST_PAGE_LIMIT }, (_, idx) => ({
      id: `20000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
      title: `Album ${idx + 1}`,
      'primary-type': 'Album',
      'secondary-types': [],
      'first-release-date': '1980',
    }));

    const fetchMock = vi.fn(async (rawUrl: string | URL | Request) => {
      const url = String(rawUrl);
      if (url.includes('/ws/2/url')) {
        return jsonResponse({
          relations: [{ artist: { id: MB_ARTIST_1, name: 'Artist' } }],
        });
      }
      if (url.includes('offset=100')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return jsonResponse({
        count: 150,
        'release-groups': page1Groups,
      });
    }) as unknown as typeof fetch;

    const result = await lookupMusicBrainzArtistCatalog(
      {
        deezerArtistId: 99,
        artistName: 'Artist',
        deezerAlbumTitles: ['Album 1'],
      },
      { fetchImpl: fetchMock, minIntervalMs: 0, retryDelaysMs: [0, 0, 0] },
    );

    expect(result).toEqual({ status: 'error' });
  });
});
