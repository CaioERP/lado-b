import { describe, expect, it } from 'vitest';
import type { DeezerArtistAlbum, DeezerRelatedArtist } from '@/lib/catalog/deezer-types';
import {
  accumulateHop1Candidates,
  accumulateHop2Candidates,
  applyGenreAdjustment,
  computeFamePenalty,
  computeFriendRelevance,
  computeShrunkUserMean,
  formatDeezerFansPtBr,
  formatFriendDiscoveryReason,
  getDiscoveryLevelLabel,
  getManualRefreshRemainingMinutes,
  groupSeedArtists,
  hopDecay,
  isLikelyNonStudioTitle,
  isSnapshotStale,
  mergeDiscoveryCandidates,
  normalizeArtistName,
  parseDiscoveryLevel,
  parseDiscoveryPool,
  pickEntryAlbumForArtist,
  rankDiscoveryCandidates,
  selectCandidateArtists,
  selectHop2Parents,
  selectSeedReviews,
  type DiscoveryArtistCandidate,
  type DiscoveryFriendCandidate,
  type DiscoveryGraphCandidate,
  type DiscoveryPoolCandidate,
  type DiscoveryReviewInput,
} from './discovery';

function makeGraphCandidate(
  overrides: Partial<DiscoveryGraphCandidate> & { deezerAlbumId: number; deezerArtistId: number },
): DiscoveryGraphCandidate {
  return {
    source: 'graph',
    title: `Album ${overrides.deezerAlbumId}`,
    artistName: `Artist ${overrides.deezerArtistId}`,
    coverUrl: null,
    year: 2020,
    deezerGenreId: 100 + (overrides.deezerArtistId % 10),
    genreSlug: 'rock',
    albumFans: 1000,
    artistFans: 25_000,
    relevance: 1,
    hop: 1,
    seedArtistId: 9001,
    reason: {
      seedAlbumTitle: 'Seed Album',
      seedScore: 9.5,
      viaArtistName: null,
    },
    ...overrides,
  };
}

describe('discovery seeds (shrunk mean, recency, fallback top 3)', () => {
  const now = new Date('2026-12-13T12:00:00.000Z');

  it('returns empty seeds when user has fewer than 3 reviews', () => {
    const reviews: DiscoveryReviewInput[] = [
      {
        deezerAlbumId: 1,
        albumTitle: 'A',
        artistName: 'Art A',
        deezerArtistId: 10,
        score: 9.5,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
      {
        deezerAlbumId: 2,
        albumTitle: 'B',
        artistName: 'Art B',
        deezerArtistId: 20,
        score: 9.0,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ];

    expect(selectSeedReviews(reviews, now).seeds).toEqual([]);
  });

  it('computes shrunk mean (sum + 21) / (n + 3) and selects reviews with score - mu >= 0.5', () => {
    // sum = 10 + 9.5 + 9 + 6 + 5 = 39.5; mu = (39.5 + 21) / 8 = 7.5625
    const reviews: DiscoveryReviewInput[] = [
      {
        deezerAlbumId: 1,
        albumTitle: 'Clube Da Esquina',
        artistName: 'Milton Nascimento',
        deezerArtistId: 10,
        score: 10,
        createdAt: '2026-12-13T12:00:00.000Z', // 0 days -> recency 1
      },
      {
        deezerAlbumId: 2,
        albumTitle: 'Blonde',
        artistName: 'Frank Ocean',
        deezerArtistId: 20,
        score: 9.5,
        createdAt: '2025-12-13T12:00:00.000Z', // 365 days -> recency 0.5
      },
      {
        deezerAlbumId: 3,
        albumTitle: 'Old Classic',
        artistName: 'Tim Maia',
        deezerArtistId: 30,
        score: 9.0,
        createdAt: '2020-01-01T00:00:00.000Z', // very old -> recency floored at 0.35
      },
      {
        deezerAlbumId: 4,
        albumTitle: 'Mid Album',
        artistName: 'Mid Artist',
        deezerArtistId: 40,
        score: 6.0,
        createdAt: '2026-12-13T12:00:00.000Z',
      },
      {
        deezerAlbumId: 5,
        albumTitle: 'Low Album',
        artistName: 'Low Artist',
        deezerArtistId: 50,
        score: 5.0,
        createdAt: '2026-12-13T12:00:00.000Z',
      },
    ];

    expect(computeShrunkUserMean([10, 9.5, 9, 6, 5])).toBeCloseTo(7.5625, 6);

    const { mu, seeds } = selectSeedReviews(reviews, now);
    expect(mu).toBeCloseTo(7.5625, 6);
    expect(seeds.map((s) => s.deezerAlbumId)).toEqual([1, 2, 3]);
    expect(seeds[0]!.weight).toBeCloseTo(Math.sqrt(10 - 7.5625), 5);
    expect(seeds[1]!.weight).toBeCloseTo(Math.sqrt(9.5 - 7.5625) * 0.5, 5);
    expect(seeds[2]!.weight).toBeCloseTo(Math.sqrt(9 - 7.5625) * 0.35, 5);
  });

  it('falls back to top 3 scores when fewer than 3 reviews satisfy score - mu >= 0.5', () => {
    // All equal scores = 7.0 -> mu = (28 + 21) / 7 = 7.0 -> none >= mu + 0.5
    const reviews: DiscoveryReviewInput[] = [
      {
        deezerAlbumId: 1,
        albumTitle: 'Disk 1',
        artistName: 'A1',
        deezerArtistId: 1,
        score: 7.0,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        deezerAlbumId: 2,
        albumTitle: 'Disk 2',
        artistName: 'A2',
        deezerArtistId: 2,
        score: 7.0,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
      {
        deezerAlbumId: 3,
        albumTitle: 'Disk 3',
        artistName: 'A3',
        deezerArtistId: 3,
        score: 7.0,
        createdAt: '2026-12-12T00:00:00.000Z',
      },
      {
        deezerAlbumId: 4,
        albumTitle: 'Disk 4',
        artistName: 'A4',
        deezerArtistId: 4,
        score: 6.5,
        createdAt: '2026-12-13T00:00:00.000Z',
      },
    ];

    const { seeds } = selectSeedReviews(reviews, now);
    expect(seeds).toHaveLength(3);
    expect(seeds.map((s) => s.deezerAlbumId)).toEqual([3, 2, 1]);
    // Weight floor 0.25 applies when score - mu < 0.25
    expect(seeds[0]!.weight).toBeGreaterThanOrEqual(0.25 * 0.35);
  });

  it('groups seed reviews by artist, sums weights, and caps at 8 seed artists', () => {
    const seedReviews = Array.from({ length: 10 }, (_, idx) => ({
      deezerAlbumId: idx + 1,
      albumTitle: `Album ${idx + 1}`,
      artistName: `Artist ${idx + 1}`,
      deezerArtistId: idx + 1,
      score: 9.0,
      createdAt: '2026-12-13T12:00:00.000Z',
      weight: idx + 1,
    }));
    // Add second review for artist 1 so total weight = 1 + 20 = 21 (becomes #1)
    seedReviews.push({
      deezerAlbumId: 99,
      albumTitle: 'Masterpiece',
      artistName: 'Artist 1',
      deezerArtistId: 1,
      score: 10,
      createdAt: '2026-12-13T12:00:00.000Z',
      weight: 20,
    });

    const grouped = groupSeedArtists(seedReviews);
    expect(grouped).toHaveLength(8);
    expect(grouped[0]).toMatchObject({
      deezerArtistId: 1,
      weight: 21,
      seedAlbumTitle: 'Masterpiece',
      seedScore: 10,
    });
  });
});

describe('graph expansion (path sum, exclusions, 2 hops)', () => {
  it('sums multiple incoming paths across seeds and hops, keeping highest-weight path for explanation', () => {
    const seeds = [
      {
        deezerArtistId: 100,
        artistName: 'Milton Nascimento',
        weight: 2.0,
        seedAlbumTitle: 'Clube Da Esquina',
        seedScore: 10,
      },
      {
        deezerArtistId: 200,
        artistName: 'Caetano Veloso',
        weight: 1.5,
        seedAlbumTitle: 'Transa',
        seedScore: 9.5,
      },
    ];

    const hop1Related = new Map<number, DeezerRelatedArtist[]>([
      [
        100,
        [
          { id: 300, name: 'Lô Borges', nbFan: 120_000, pictureUrl: null },
          { id: 400, name: 'Beto Guedes', nbFan: 90_000, pictureUrl: null },
        ],
      ],
      [
        200,
        [
          { id: 300, name: 'Lô Borges', nbFan: 120_000, pictureUrl: null },
          { id: 500, name: 'Already Reviewed Name', nbFan: 50_000, pictureUrl: null },
        ],
      ],
    ]);

    const excludedIds = new Set<number>([600]);
    const excludedNames = new Set<string>([normalizeArtistName('Already Reviewed Name')]);

    const hop1Map = accumulateHop1Candidates(seeds, hop1Related, excludedIds, excludedNames);

    // 500 excluded by normalized name
    expect(hop1Map.has(500)).toBe(false);

    // 300 reached from both 100 (2.0 * decay(0)=2.0) and 200 (1.5 * decay(0)=1.5) => 3.5
    const loBorges = hop1Map.get(300)!;
    expect(loBorges.totalWeight).toBeCloseTo(2.0 * hopDecay(0) + 1.5 * hopDecay(0), 6);
    expect(loBorges.bestPath).toMatchObject({
      hop: 1,
      seedArtistId: 100,
      seedAlbumTitle: 'Clube Da Esquina',
      seedScore: 10,
      viaArtistName: null,
    });

    const hop2Parents = selectHop2Parents(hop1Map, 6);
    const hop2Related = new Map<number, DeezerRelatedArtist[]>([
      [
        300,
        [
          { id: 700, name: 'Flávio Venturini', nbFan: 45_000, pictureUrl: null },
          { id: 600, name: 'Disliked Artist', nbFan: 20_000, pictureUrl: null },
          { id: 100, name: 'Milton Nascimento', nbFan: 500_000, pictureUrl: null }, // seed -> excluded
        ],
      ],
    ]);

    const finalCandidates = accumulateHop2Candidates(
      hop1Map,
      hop2Parents,
      hop2Related,
      excludedIds,
      excludedNames,
      new Set([100, 200]),
    );

    expect(finalCandidates.some((c) => c.artistId === 600)).toBe(false);
    expect(finalCandidates.some((c) => c.artistId === 100)).toBe(false);

    const flavio = finalCandidates.find((c) => c.artistId === 700)!;
    expect(flavio.totalWeight).toBeCloseTo(0.5 * loBorges.totalWeight * hopDecay(0), 6);
    expect(flavio.bestPath).toMatchObject({
      hop: 2,
      seedArtistId: 100,
      seedAlbumTitle: 'Clube Da Esquina',
      seedScore: 10,
      viaArtistName: 'Lô Borges',
    });
  });
});

describe('pickEntryAlbumForArtist', () => {
  it('picks the album with the most fans, skips excluded albums, and falls back to ep when no albums remain', () => {
    const albums: DeezerArtistAlbum[] = [
      {
        id: 1,
        title: 'Single Hit',
        coverUrl: null,
        genreId: 75,
        fans: 99_999,
        year: 2022,
        recordType: 'single',
      },
      {
        id: 2,
        title: 'Top Album',
        coverUrl: null,
        genreId: 75,
        fans: 50_000,
        year: 2019,
        recordType: 'album',
      },
      {
        id: 3,
        title: 'Second Album',
        coverUrl: null,
        genreId: 75,
        fans: 20_000,
        year: 2020,
        recordType: 'album',
      },
      {
        id: 4,
        title: 'Nice EP',
        coverUrl: null,
        genreId: 75,
        fans: 15_000,
        year: 2018,
        recordType: 'ep',
      },
    ];

    expect(pickEntryAlbumForArtist(albums, new Set())?.id).toBe(2);
    expect(pickEntryAlbumForArtist(albums, new Set([2]))?.id).toBe(3);
    expect(pickEntryAlbumForArtist(albums, new Set([2, 3]))?.id).toBe(4);
    expect(pickEntryAlbumForArtist(albums, new Set([2, 3, 4]))).toBeNull();
  });
});

describe('friend merge & genre adjustment', () => {
  it('merges same album from graph + friend by summing relevance and preserving friend reason', () => {
    const graph: DiscoveryGraphCandidate[] = [
      makeGraphCandidate({
        deezerAlbumId: 555,
        deezerArtistId: 77,
        artistFans: 60_000,
        relevance: 1.4,
        seedArtistId: 100,
      }),
    ];
    const friend: DiscoveryFriendCandidate[] = [
      {
        source: 'friend',
        deezerAlbumId: 555,
        title: 'Shared Gem',
        artistName: 'Artist 77',
        deezerArtistId: null,
        coverUrl: null,
        year: 2021,
        deezerGenreId: null,
        genreSlug: 'mpb',
        albumFans: 4000,
        artistFans: null,
        relevance: computeFriendRelevance(88, 9.5),
        hop: null,
        seedArtistId: null,
        reason: {
          friendDisplayName: 'Nina',
          friendUsername: 'nina',
          friendId: 'user-nina',
          matchPct: 88,
          friendScore: 9.5,
        },
      },
    ];

    const merged = mergeDiscoveryCandidates(graph, friend);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.source).toBe('friend');
    expect(merged[0]!.relevance).toBeCloseTo(1.4 + computeFriendRelevance(88, 9.5), 6);
    expect(merged[0]!.artistFans).toBe(60_000);
    expect(merged[0]!.deezerArtistId).toBe(77);
    expect(merged[0]!.seedArtistId).toBe(100);
  });

  it('adjusts relevance by normalized genre affinity in [-1, 1] scaled by 0.3', () => {
    const candidates: DiscoveryPoolCandidate[] = [
      makeGraphCandidate({ deezerAlbumId: 1, deezerArtistId: 1, genreSlug: 'mpb', relevance: 1.0 }),
      makeGraphCandidate({
        deezerAlbumId: 2,
        deezerArtistId: 2,
        genreSlug: 'metal',
        relevance: 1.0,
      }),
      makeGraphCandidate({
        deezerAlbumId: 3,
        deezerArtistId: 3,
        genreSlug: 'unknown',
        relevance: 1.0,
      }),
    ];

    const adjusted = applyGenreAdjustment(candidates, [
      { slug: 'mpb', affinity: 4.0 },
      { slug: 'metal', affinity: -2.0 },
    ]);

    expect(adjusted[0]!.relevance).toBeCloseTo(1.3, 6);
    expect(adjusted[1]!.relevance).toBeCloseTo(0.85, 6);
    expect(adjusted[2]!.relevance).toBeCloseTo(1.0, 6);
  });
});

describe('ranking: lambda by level, 1M cutoff in ladob, MMR diversity, wildcard at slot 4, dislike penalty', () => {
  it('reorders famous vs niche artists across conhecido, equilibrado, and ladob, and drops >1M fans in ladob', () => {
    const famous = makeGraphCandidate({
      deezerAlbumId: 1,
      deezerArtistId: 1,
      artistFans: 2_500_000, // > 1M -> cut in ladob
      relevance: 1.0,
      deezerGenreId: 1,
      seedArtistId: 10,
    });
    const mid = makeGraphCandidate({
      deezerAlbumId: 2,
      deezerArtistId: 2,
      artistFans: 500_000,
      relevance: 0.9,
      deezerGenreId: 2,
      seedArtistId: 20,
    });
    const niche = makeGraphCandidate({
      deezerAlbumId: 3,
      deezerArtistId: 3,
      artistFans: 2_000,
      relevance: 0.6,
      deezerGenreId: 3,
      seedArtistId: 30,
    });

    expect(computeFamePenalty(5_000)).toBeCloseTo(0, 2);
    expect(computeFamePenalty(100_000)).toBeCloseTo(0.5, 1);
    expect(computeFamePenalty(2_000_000)).toBeCloseTo(1, 1);

    const conhecido = rankDiscoveryCandidates([famous, mid, niche], { level: 'conhecido' });
    expect(conhecido.map((r) => r.candidate.deezerAlbumId)).toEqual([1, 2, 3]);

    const ladob = rankDiscoveryCandidates([famous, mid, niche], { level: 'ladob' });
    expect(ladob.some((r) => r.candidate.deezerAlbumId === 1)).toBe(false);
    expect(ladob[0]!.candidate.deezerAlbumId).toBe(3); // niche wins under lambda=0.8
  });

  it('penalizes duplicate artists via MMR so distinct artists appear first without repeats', () => {
    const candidates: DiscoveryPoolCandidate[] = [
      makeGraphCandidate({
        deezerAlbumId: 1,
        deezerArtistId: 10,
        relevance: 1.0,
        artistFans: 10_000,
        deezerGenreId: 1,
        seedArtistId: 100,
      }),
      makeGraphCandidate({
        deezerAlbumId: 2,
        deezerArtistId: 10, // same artist as #1
        relevance: 0.98,
        artistFans: 10_000,
        deezerGenreId: 1,
        seedArtistId: 100,
      }),
      makeGraphCandidate({
        deezerAlbumId: 3,
        deezerArtistId: 20,
        relevance: 0.85,
        artistFans: 10_000,
        deezerGenreId: 2,
        seedArtistId: 200,
      }),
      makeGraphCandidate({
        deezerAlbumId: 4,
        deezerArtistId: 30,
        relevance: 0.8,
        artistFans: 10_000,
        deezerGenreId: 3,
        seedArtistId: 300,
      }),
    ];

    const ranked = rankDiscoveryCandidates(candidates, { level: 'equilibrado', limit: 3 });
    expect(ranked.map((r) => r.candidate.deezerArtistId)).toEqual([10, 20, 30]);
    expect(new Set(ranked.map((r) => r.candidate.deezerArtistId)).size).toBe(3);
  });

  it('places the least-famous hop-2 candidate with normRel >= 0.25 as wildcard at position 4 (index 3)', () => {
    const candidates: DiscoveryPoolCandidate[] = [
      makeGraphCandidate({
        deezerAlbumId: 1,
        deezerArtistId: 1,
        hop: 1,
        relevance: 1.0,
        artistFans: 50_000,
        deezerGenreId: 1,
        seedArtistId: 10,
      }),
      makeGraphCandidate({
        deezerAlbumId: 2,
        deezerArtistId: 2,
        hop: 1,
        relevance: 0.95,
        artistFans: 50_000,
        deezerGenreId: 2,
        seedArtistId: 20,
      }),
      makeGraphCandidate({
        deezerAlbumId: 3,
        deezerArtistId: 3,
        hop: 1,
        relevance: 0.9,
        artistFans: 50_000,
        deezerGenreId: 3,
        seedArtistId: 30,
      }),
      makeGraphCandidate({
        deezerAlbumId: 4,
        deezerArtistId: 4,
        hop: 1,
        relevance: 0.85,
        artistFans: 50_000,
        deezerGenreId: 4,
        seedArtistId: 40,
      }),
      // Hop-2 with sqrt-normRel < 0.5 -> ineligible for wildcard even though fewest fans
      makeGraphCandidate({
        deezerAlbumId: 5,
        deezerArtistId: 5,
        hop: 2,
        relevance: 0.2,
        artistFans: 200,
        deezerGenreId: 5,
        seedArtistId: 50,
      }),
      // Hop-2 with normRel >= 0.25 and fewest fans -> MUST be wildcard at index 3
      makeGraphCandidate({
        deezerAlbumId: 6,
        deezerArtistId: 6,
        hop: 2,
        relevance: 0.3,
        artistFans: 1_500,
        deezerGenreId: 6,
        seedArtistId: 60,
      }),
      // Hop-2 with normRel >= 0.25 but more fans
      makeGraphCandidate({
        deezerAlbumId: 7,
        deezerArtistId: 7,
        hop: 2,
        relevance: 0.4,
        artistFans: 8_000,
        deezerGenreId: 7,
        seedArtistId: 70,
      }),
    ];

    const ranked = rankDiscoveryCandidates(candidates, { level: 'conhecido' });
    expect(ranked[3]!.candidate.deezerAlbumId).toBe(6);
    expect(ranked[3]!.wildcard).toBe(true);
    expect(ranked.filter((r) => r.wildcard)).toHaveLength(1);
  });

  it('applies 0.85 penalty per dislike sharing the same seedArtistId and excludes disliked album & artist', () => {
    const candidates: DiscoveryPoolCandidate[] = [
      makeGraphCandidate({
        deezerAlbumId: 10,
        deezerArtistId: 101,
        seedArtistId: 500,
        relevance: 1.0,
        artistFans: 20_000,
        deezerGenreId: 1,
      }),
      makeGraphCandidate({
        deezerAlbumId: 11,
        deezerArtistId: 102,
        seedArtistId: 500,
        relevance: 0.9,
        artistFans: 20_000,
        deezerGenreId: 2,
      }),
      makeGraphCandidate({
        deezerAlbumId: 12,
        deezerArtistId: 103,
        seedArtistId: 600,
        relevance: 0.85,
        artistFans: 20_000,
        deezerGenreId: 3,
      }),
    ];

    const ranked = rankDiscoveryCandidates(candidates, {
      level: 'equilibrado',
      feedback: [{ deezerAlbumId: 10, deezerArtistId: 101, kind: 'dislike' }],
    });

    // Album 10 excluded; album 11 shares seed 500 so its score is multiplied by 0.85 and drops below album 12
    expect(ranked.map((r) => r.candidate.deezerAlbumId)).toEqual([12, 11]);
    expect(ranked[1]!.score).toBeCloseTo(ranked[0]!.score * Math.sqrt(0.9 / 0.85) * 0.85, 5);
  });
});

describe('formatting, parsing, and snapshot helpers', () => {
  it('formats Deezer fan counts in pt-BR with dot decimals', () => {
    expect(formatDeezerFansPtBr(0)).toBe('0 fãs no Deezer');
    expect(formatDeezerFansPtBr(1)).toBe('1 fã no Deezer');
    expect(formatDeezerFansPtBr(842)).toBe('842 fãs no Deezer');
    expect(formatDeezerFansPtBr(1_000)).toBe('1 mil fãs no Deezer');
    expect(formatDeezerFansPtBr(1_240)).toBe('1.2 mil fãs no Deezer');
    expect(formatDeezerFansPtBr(43_210)).toBe('43 mil fãs no Deezer');
    expect(formatDeezerFansPtBr(1_000_000)).toBe('1 milhão de fãs no Deezer');
    expect(formatDeezerFansPtBr(1_240_000)).toBe('1.2 milhão de fãs no Deezer');
    expect(formatDeezerFansPtBr(2_500_000)).toBe('2.5 milhões de fãs no Deezer');

    expect(formatDeezerFansPtBr(0, 'en')).toBe('0 fans on Deezer');
    expect(formatDeezerFansPtBr(1, 'en')).toBe('1 fan on Deezer');
    expect(formatDeezerFansPtBr(842, 'en')).toBe('842 fans on Deezer');
    expect(formatDeezerFansPtBr(1_240, 'en')).toBe('1.2k fans on Deezer');
    expect(formatDeezerFansPtBr(43_210, 'en')).toBe('43k fans on Deezer');
    expect(formatDeezerFansPtBr(1_000_000, 'en')).toBe('1M fans on Deezer');
    expect(formatDeezerFansPtBr(2_500_000, 'en')).toBe('2.5M fans on Deezer');
  });

  it('formats friend discovery reason, level labels, and parses levels safely', () => {
    expect(
      formatFriendDiscoveryReason({
        friendDisplayName: 'Nina',
        friendUsername: 'nina',
        friendId: 'u1',
        matchPct: 88.2,
        friendScore: 9.5,
      }),
    ).toBe('Nina (88% de match) deu 9.5');

    expect(
      formatFriendDiscoveryReason(
        {
          friendDisplayName: 'Nina',
          friendUsername: 'nina',
          friendId: 'u1',
          matchPct: 88.2,
          friendScore: 9.5,
        },
        'en',
      ),
    ).toBe('Nina (88% match) gave 9.5');

    expect(getDiscoveryLevelLabel('conhecido', 'en')).toBe('Familiar');
    expect(getDiscoveryLevelLabel('equilibrado', 'en')).toBe('Balanced');
    expect(getDiscoveryLevelLabel('ladob', 'en')).toBe('Lado B');

    expect(parseDiscoveryLevel('conhecido')).toBe('conhecido');
    expect(parseDiscoveryLevel('ladob')).toBe('ladob');
    expect(parseDiscoveryLevel('INVALID')).toBe('equilibrado');
    expect(parseDiscoveryLevel(undefined)).toBe('equilibrado');
  });

  it('checks snapshot staleness, refresh cooldown, and pool JSON parsing', () => {
    const now = new Date('2026-12-13T12:00:00.000Z');
    expect(isSnapshotStale('2026-12-13T10:00:00.000Z', 10, 10, now)).toBe(false);
    expect(isSnapshotStale('2026-12-13T10:00:00.000Z', 10, 11, now)).toBe(true);
    expect(isSnapshotStale('2026-12-12T11:00:00.000Z', 10, 10, now)).toBe(true);

    expect(getManualRefreshRemainingMinutes('2026-12-13T11:55:30.000Z', now)).toBe(6);
    expect(getManualRefreshRemainingMinutes('2026-12-13T11:49:00.000Z', now)).toBe(0);

    const parsed = parseDiscoveryPool([
      makeGraphCandidate({ deezerAlbumId: 101, deezerArtistId: 201 }),
      { source: 'graph', deezerAlbumId: -1 },
      null,
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.deezerAlbumId).toBe(101);
  });
});

describe('discovery quality rules (studio albums, diversity caps, long-tail coverage)', () => {
  it('prefers studio albums over live records, compilations and soundtracks', () => {
    expect(isLikelyNonStudioTitle('Multishow Ao Vivo Caetano e Maria Gadú')).toBe(true);
    expect(isLikelyNonStudioTitle('20 Grandes Sucessos De Toquinho & Vinicius')).toBe(true);
    expect(isLikelyNonStudioTitle('Elis (Trilha Sonora Original Do Filme)')).toBe(true);
    expect(isLikelyNonStudioTitle('Nana Novelas')).toBe(true);
    expect(isLikelyNonStudioTitle('Acústico MTV')).toBe(true);
    expect(isLikelyNonStudioTitle('Pavarotti & Friends for Cambodia and Tibet')).toBe(true);
    expect(isLikelyNonStudioTitle('Clube Da Esquina')).toBe(false);
    expect(isLikelyNonStudioTitle('Liverpool')).toBe(false);
    expect(isLikelyNonStudioTitle('Bisturi')).toBe(false);

    const albums: DeezerArtistAlbum[] = [
      {
        id: 1,
        title: 'Ao Vivo No Rio',
        coverUrl: null,
        genreId: 75,
        fans: 90_000,
        year: 2010,
        recordType: 'album',
      },
      {
        id: 2,
        title: 'Pérola Negra',
        coverUrl: null,
        genreId: 75,
        fans: 40_000,
        year: 1973,
        recordType: 'album',
      },
    ];
    expect(pickEntryAlbumForArtist(albums, new Set())?.id).toBe(2);
    // Only non-studio records left: still recommend the artist rather than dropping it.
    expect(pickEntryAlbumForArtist(albums, new Set([2]))?.id).toBe(1);
  });

  it('allows one album per artist and at most 3 graph picks per seed', () => {
    const fromBigSeed = Array.from({ length: 6 }, (_, i) =>
      makeGraphCandidate({
        deezerAlbumId: 100 + i,
        deezerArtistId: 100 + i,
        seedArtistId: 1,
        relevance: 1 - i * 0.01,
        artistFans: 20_000,
        deezerGenreId: 200 + i,
      }),
    );
    const sameArtistTwice = makeGraphCandidate({
      deezerAlbumId: 999,
      deezerArtistId: 100,
      seedArtistId: 2,
      relevance: 0.99,
      artistFans: 20_000,
    });
    const otherSeed = [0, 1].map((i) =>
      makeGraphCandidate({
        deezerAlbumId: 300 + i,
        deezerArtistId: 300 + i,
        seedArtistId: 3,
        relevance: 0.5,
        artistFans: 20_000,
        deezerGenreId: 400 + i,
      }),
    );

    const ranked = rankDiscoveryCandidates([...fromBigSeed, sameArtistTwice, ...otherSeed], {
      level: 'conhecido',
    });
    const artistIds = ranked.map((r) => r.candidate.deezerArtistId);
    expect(new Set(artistIds).size).toBe(artistIds.length);
    expect(ranked.filter((r) => r.candidate.seedArtistId === 1)).toHaveLength(3);
    expect(ranked.filter((r) => r.candidate.seedArtistId === 3)).toHaveLength(2);
  });

  it('hides giants in equilibrado (>1.5M fans) but keeps them in conhecido', () => {
    const giant = makeGraphCandidate({
      deezerAlbumId: 1,
      deezerArtistId: 1,
      artistFans: 2_200_000,
      relevance: 1,
      seedArtistId: 1,
    });
    const mid = makeGraphCandidate({
      deezerAlbumId: 2,
      deezerArtistId: 2,
      artistFans: 120_000,
      relevance: 0.6,
      seedArtistId: 2,
    });
    expect(
      rankDiscoveryCandidates([giant, mid], { level: 'conhecido' })[0]!.candidate.deezerAlbumId,
    ).toBe(1);
    expect(
      rankDiscoveryCandidates([giant, mid], { level: 'equilibrado' }).map(
        (r) => r.candidate.deezerAlbumId,
      ),
    ).toEqual([2]);
  });

  function artist(
    id: number,
    seedArtistId: number,
    totalWeight: number,
    artistFans: number,
  ): DiscoveryArtistCandidate {
    return {
      artistId: id,
      artistName: 'Artist ' + id,
      artistFans,
      totalWeight,
      bestPath: {
        hop: 1,
        seedArtistId,
        seedAlbumTitle: 'X',
        seedScore: 9,
        viaArtistName: null,
        pathWeight: totalWeight,
      },
    };
  }

  it('expands hop 2 from every seed (round-robin) and from smaller artists first', () => {
    const hop1 = new Map<number, DiscoveryArtistCandidate>();
    // Seed 1 dominates by weight with famous artists; seed 2 is weaker.
    [
      artist(1, 1, 3, 2_000_000),
      artist(2, 1, 2.9, 2_000_000),
      artist(3, 1, 2.5, 30_000),
      artist(4, 2, 1, 50_000),
    ].forEach((a) => hop1.set(a.artistId, a));
    const parents = selectHop2Parents(hop1, 3);
    expect(parents.map((p) => p.artistId)).toContain(4);
    // Within seed 1, the 30k-fan artist outranks a slightly heavier giant.
    expect(parents.map((p) => p.artistId)).toContain(3);
  });

  it('keeps long-tail artists in the candidate set even when giants carry more weight', () => {
    const all = [
      ...Array.from({ length: 10 }, (_, i) => artist(100 + i, 1, 10 - i * 0.1, 1_500_000)),
      artist(900, 1, 0.5, 8_000),
      artist(901, 2, 0.4, 12_000),
    ];
    const picked = selectCandidateArtists(all, 6).map((c) => c.artistId);
    expect(picked).toHaveLength(6);
    expect(picked).toContain(900);
    expect(picked).toContain(901);
  });
});
