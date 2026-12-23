import { describe, expect, it } from 'vitest';
import type {
  DiscoveryFriendCandidate,
  DiscoveryGraphCandidate,
  RankedDiscoveryItem,
} from './discovery';
import { buildDiscoveryView } from './discovery-shelves';

function makeGraphItem(
  id: number,
  overrides: Partial<DiscoveryGraphCandidate> = {},
): RankedDiscoveryItem {
  const candidate: DiscoveryGraphCandidate = {
    source: 'graph',
    deezerAlbumId: id,
    title: `Album ${id}`,
    artistName: `Artist ${id}`,
    deezerArtistId: 1000 + id,
    coverUrl: null,
    year: 2020,
    deezerGenreId: 100,
    genreSlug: 'mpb',
    albumFans: 5000,
    artistFans: 20_000,
    relevance: 1,
    hop: 1,
    seedArtistId: 1,
    reason: {
      seedAlbumTitle: 'Clube da Esquina',
      seedScore: 10,
      viaArtistName: null,
    },
    ...overrides,
  };

  return {
    candidate,
    effectiveArtistFans: candidate.artistFans,
    normRel: 1,
    famePenalty: 0.2,
    score: 1 - id * 0.01,
    wildcard: false,
  };
}

function makeFriendItem(
  id: number,
  friendId: string,
  friendDisplayName: string,
): RankedDiscoveryItem {
  const candidate: DiscoveryFriendCandidate = {
    source: 'friend',
    deezerAlbumId: id,
    title: `Friend Album ${id}`,
    artistName: `Friend Artist ${id}`,
    deezerArtistId: 2000 + id,
    coverUrl: null,
    year: 2021,
    deezerGenreId: 100,
    genreSlug: 'mpb',
    albumFans: 3000,
    artistFans: 10_000,
    relevance: 0.9,
    hop: null,
    seedArtistId: null,
    reason: {
      friendId,
      friendDisplayName,
      friendUsername: friendId,
      matchPct: 88,
      friendScore: 9.5,
    },
  };

  return {
    candidate,
    effectiveArtistFans: 10_000,
    normRel: 0.9,
    famePenalty: 0.1,
    score: 0.9,
    wildcard: false,
  };
}

describe('buildDiscoveryView', () => {
  it('returns empty view when items list is empty or all items are answered', () => {
    expect(buildDiscoveryView([])).toEqual({
      featured: null,
      shelves: [],
      rest: [],
    });

    const items = [makeGraphItem(1), makeGraphItem(2)];
    expect(buildDiscoveryView(items, { answeredIds: new Set([1, 2]) })).toEqual({
      featured: null,
      shelves: [],
      rest: [],
    });
  });

  it('handles a single item as featured with no shelves or rest', () => {
    const item = makeGraphItem(1);
    const view = buildDiscoveryView([item]);
    expect(view.featured).toBe(item);
    expect(view.shelves).toEqual([]);
    expect(view.rest).toEqual([]);
  });

  it('falls back to the first unanswered item when featuredId is answered or missing', () => {
    const items = [makeGraphItem(1), makeGraphItem(2), makeGraphItem(3)];

    const answeredFeatured = buildDiscoveryView(items, {
      answeredIds: new Set([1, 2]),
      featuredId: 2,
    });
    expect(answeredFeatured.featured?.candidate.deezerAlbumId).toBe(3);
    expect(answeredFeatured.shelves).toEqual([]);
    expect(answeredFeatured.rest).toEqual([]);

    const missingFeatured = buildDiscoveryView(items, {
      answeredIds: new Set([1]),
      featuredId: 999,
    });
    expect(missingFeatured.featured?.candidate.deezerAlbumId).toBe(2);
    expect(missingFeatured.shelves).toEqual([]);
    expect(missingFeatured.rest.map((r) => r.candidate.deezerAlbumId)).toEqual([3]);
  });

  it('selects requested featuredId, excludes it from shelves/rest, and orders shelves by best ranked item', () => {
    const items = [
      // #1: Seed A (only 1 remaining after featuring #1, or if #4 is featured -> Seed A has 2)
      makeGraphItem(1, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Acabou Chorare', seedScore: 9.5, viaArtistName: null },
      }),
      // #2: Friend Nina (2 items: #2 and #5)
      makeFriendItem(2, 'u-nina', 'Nina'),
      // #3: Seed B (2 items: #3 and #6)
      makeGraphItem(3, {
        seedArtistId: 20,
        reason: { seedAlbumTitle: 'In Rainbows', seedScore: 8.9, viaArtistName: null },
      }),
      // #4: Seed C (only 1 item -> goes to rest)
      makeGraphItem(4, {
        seedArtistId: 30,
        reason: { seedAlbumTitle: 'Discovery', seedScore: 9, viaArtistName: null },
      }),
      // #5: Friend Nina
      makeFriendItem(5, 'u-nina', 'Nina'),
      // #6: Seed B
      makeGraphItem(6, {
        seedArtistId: 20,
        reason: { seedAlbumTitle: 'In Rainbows', seedScore: 8.9, viaArtistName: null },
      }),
      // #7: Seed A
      makeGraphItem(7, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Acabou Chorare', seedScore: 9.5, viaArtistName: null },
      }),
    ];

    // Default: #1 is featured, so Seed A only has #7 left (moves to rest)
    const defaultView = buildDiscoveryView(items);
    expect(defaultView.featured?.candidate.deezerAlbumId).toBe(1);
    expect(defaultView.shelves.map((s) => s.key)).toEqual([
      'friend:u-nina',
      'seed:20:In Rainbows',
    ]);
    expect(defaultView.shelves[0]?.items.map((i) => i.candidate.deezerAlbumId)).toEqual([2, 5]);
    expect(defaultView.shelves[1]?.items.map((i) => i.candidate.deezerAlbumId)).toEqual([3, 6]);
    expect(defaultView.rest.map((i) => i.candidate.deezerAlbumId)).toEqual([4, 7]);

    // Featuring #4 leaves Seed A with [#1, #7] -> Seed A becomes the first shelf!
    const customFeatured = buildDiscoveryView(items, { featuredId: 4 });
    expect(customFeatured.featured?.candidate.deezerAlbumId).toBe(4);
    expect(customFeatured.shelves.map((s) => s.key)).toEqual([
      'seed:10:Acabou Chorare',
      'friend:u-nina',
      'seed:20:In Rainbows',
    ]);
    expect(customFeatured.shelves[0]?.items.map((i) => i.candidate.deezerAlbumId)).toEqual([1, 7]);
    expect(customFeatured.rest).toEqual([]);
    // Featured item never appears in shelves or rest
    const allIds = [
      customFeatured.featured!.candidate.deezerAlbumId,
      ...customFeatured.shelves.flatMap((s) => s.items.map((i) => i.candidate.deezerAlbumId)),
      ...customFeatured.rest.map((i) => i.candidate.deezerAlbumId),
    ];
    expect(allIds).toHaveLength(7);
    expect(new Set(allIds).size).toBe(7);
  });

  it('demotes a shelf to rest when an answer leaves the group with a single item', () => {
    const items = [
      makeGraphItem(1, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Clube da Esquina', seedScore: 10, viaArtistName: null },
      }),
      makeGraphItem(2, {
        seedArtistId: 20,
        reason: { seedAlbumTitle: 'Acabou Chorare', seedScore: 9, viaArtistName: null },
      }),
      makeGraphItem(3, {
        seedArtistId: 20,
        reason: { seedAlbumTitle: 'Acabou Chorare', seedScore: 9, viaArtistName: null },
      }),
    ];

    const beforeAnswer = buildDiscoveryView(items);
    expect(beforeAnswer.shelves).toHaveLength(1);
    expect(beforeAnswer.rest).toEqual([]);

    const afterAnswer = buildDiscoveryView(items, { answeredIds: new Set([2]) });
    expect(afterAnswer.featured?.candidate.deezerAlbumId).toBe(1);
    expect(afterAnswer.shelves).toEqual([]);
    expect(afterAnswer.rest.map((i) => i.candidate.deezerAlbumId)).toEqual([3]);
  });

  it('marks seed shelves with score >= 9 as loved and < 9 (e.g. 8.9) as liked', () => {
    const items = [
      makeGraphItem(1, {
        seedArtistId: 99,
        reason: { seedAlbumTitle: 'Other', seedScore: 10, viaArtistName: null },
      }),
      makeGraphItem(2, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Exact Nine', seedScore: 9, viaArtistName: null },
      }),
      makeGraphItem(3, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Exact Nine', seedScore: 9, viaArtistName: null },
      }),
      makeGraphItem(4, {
        seedArtistId: 20,
        reason: { seedAlbumTitle: 'Almost Nine', seedScore: 8.9, viaArtistName: null },
      }),
      makeGraphItem(5, {
        seedArtistId: 20,
        reason: { seedAlbumTitle: 'Almost Nine', seedScore: 8.9, viaArtistName: null },
      }),
    ];

    const view = buildDiscoveryView(items);
    expect(view.shelves).toHaveLength(2);
    expect(view.shelves[0]).toMatchObject({
      kind: 'seed',
      seedAlbumTitle: 'Exact Nine',
      seedScore: 9,
      loved: true,
    });
    expect(view.shelves[1]).toMatchObject({
      kind: 'seed',
      seedAlbumTitle: 'Almost Nine',
      seedScore: 8.9,
      loved: false,
    });
  });

  it('separates shelves that share seedArtistId if seedAlbumTitle differs', () => {
    const items = [
      makeGraphItem(1, {
        seedArtistId: 99,
        reason: { seedAlbumTitle: 'Top', seedScore: 10, viaArtistName: null },
      }),
      makeGraphItem(2, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Album A', seedScore: 9.5, viaArtistName: null },
      }),
      makeGraphItem(3, {
        seedArtistId: 10,
        reason: { seedAlbumTitle: 'Album B', seedScore: 9.0, viaArtistName: null },
      }),
    ];

    const view = buildDiscoveryView(items);
    expect(view.shelves).toEqual([]);
    expect(view.rest.map((i) => i.candidate.deezerAlbumId)).toEqual([2, 3]);
  });
});
