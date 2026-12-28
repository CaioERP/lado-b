import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { fetchLastfmCuratedGenres } from './lastfm';
import { createFakeFetch } from './testing/fake-fetch';

describe('fetchLastfmCuratedGenres', () => {
  const originalKey = process.env.LASTFM_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.LASTFM_API_KEY;
    } else {
      process.env.LASTFM_API_KEY = originalKey;
    }
  });

  it('fetches curated tags through the injected fetch', async () => {
    process.env.LASTFM_API_KEY = 'test-lastfm-key';
    const fakeFetch = createFakeFetch([
      {
        match: /^https:\/\/ws\.audioscrobbler\.com\/2\.0\/\?/,
        respond: {
          status: 200,
          json: {
            toptags: {
              tag: [
                { name: 'mpb', count: 100 },
                { name: 'brazilian', count: 80 },
              ],
            },
          },
        },
      },
    ]);

    const genres = await fetchLastfmCuratedGenres('Milton Nascimento', 'Clube da Esquina', {
      fetchImpl: fakeFetch,
    });

    expect(fakeFetch.calls).toHaveLength(1);
    expect(genres.length).toBeGreaterThan(0);
  });
});
