import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { lookupMusicBrainzOriginalYearWithStatus } from './musicbrainz';
import { createFakeFetch } from './testing/fake-fetch';

describe('MusicBrainz release-group lookup', () => {
  it('looks up a release group through the injected fetch', async () => {
    const matchedFetch = createFakeFetch([
      {
        match: /^https:\/\/musicbrainz\.org\/ws\/2\/release-group\?/,
        respond: {
          status: 200,
          json: {
            'release-groups': [
              {
                id: '11111111-1111-4111-8111-111111111111',
                score: 100,
                title: 'Clube da Esquina',
                'primary-type': 'Album',
                'secondary-types': [],
                'first-release-date': '1972-03',
                'artist-credit': [{ name: 'Milton Nascimento' }],
              },
            ],
          },
        },
      },
    ]);

    const matched = await lookupMusicBrainzOriginalYearWithStatus(
      'Milton Nascimento',
      'Clube da Esquina',
      { fetchImpl: matchedFetch, minIntervalMs: 0 },
    );
    expect(matched).toEqual({
      status: 'matched',
      originalYear: 1972,
      releaseGroupId: '11111111-1111-4111-8111-111111111111',
    });

    const unavailableFetch = createFakeFetch([
      {
        match: /^https:\/\/musicbrainz\.org\/ws\/2\/release-group\?/,
        respond: { status: 503 },
      },
    ]);

    const unavailable = await lookupMusicBrainzOriginalYearWithStatus(
      'Milton Nascimento',
      'Clube da Esquina',
      { fetchImpl: unavailableFetch, minIntervalMs: 0 },
    );
    expect(unavailable).toEqual({ status: 'error' });
  });
});
