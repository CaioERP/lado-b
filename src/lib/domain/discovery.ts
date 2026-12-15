import type { DeezerArtistAlbum, DeezerRelatedArtist } from '@/lib/catalog/deezer-types';
import { formatDecimal, formatScore } from '@/lib/domain/score';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const MIN_REVIEWS_FOR_DISCOVERY = 3;
export const MAX_SEED_ARTISTS = 8;
export const MAX_HOP2_PARENTS = 10;
/** Hop-2 parents taken per seed artist (round-robin) so one beloved seed can't own the graph. */
export const MAX_HOP2_PARENTS_PER_SEED = 2;
export const MAX_CANDIDATE_ARTISTS = 36;
export const DISCOVERY_RESULT_LIMIT = 12;
/** At most this many graph suggestions may trace back to the same seed artist. */
export const DISCOVERY_MAX_PER_SEED = 3;
export const DISCOVERY_WILDCARD_INDEX = 3; // position 4 (0-based index 3)
// normRel is sqrt-compressed, so 0.5 here equals a raw relevance ratio of 0.25.
export const DISCOVERY_WILDCARD_MIN_NORM_REL = 0.5;
/** "Lado B" hides artists above this; "Equilibrado" hides the true giants. */
export const DISCOVERY_LADOB_MAX_FANS = 300_000;
export const DISCOVERY_EQUILIBRADO_MAX_FANS = 1_500_000;
export const DISCOVERY_DISLIKE_SEED_PENALTY = 0.85;
export const DISCOVERY_MMR_PENALTY = 0.35;
export const DISCOVERY_SNAPSHOT_TTL_MS = 24 * 60 * 60 * 1000;
export const DISCOVERY_MANUAL_REFRESH_COOLDOWN_MS = 10 * 60 * 1000;

export const DISCOVERY_LEVELS = ['conhecido', 'equilibrado', 'ladob'] as const;
export type DiscoveryLevel = (typeof DISCOVERY_LEVELS)[number];

export const DISCOVERY_LEVEL_LAMBDA: Record<DiscoveryLevel, number> = {
  conhecido: 0.1,
  equilibrado: 0.5,
  ladob: 0.85,
};

export const DISCOVERY_LEVEL_LABELS: Record<DiscoveryLevel, string> = {
  conhecido: 'Conhecido',
  equilibrado: 'Equilibrado',
  ladob: 'Lado B',
};

export function getDiscoveryLevelLabel(
  level: DiscoveryLevel,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'discover');
  switch (level) {
    case 'conhecido':
      return t('levelConhecido');
    case 'equilibrado':
      return t('levelEquilibrado');
    case 'ladob':
      return t('levelLadob');
  }
}

export type DiscoveryFeedbackKind = 'known' | 'dislike';

export interface DiscoveryReviewInput {
  deezerAlbumId: number;
  albumTitle: string;
  artistName: string;
  deezerArtistId: number | null;
  score: number;
  createdAt: string;
}

export interface DiscoverySeedReview extends DiscoveryReviewInput {
  weight: number;
}

export interface DiscoverySeedArtist {
  deezerArtistId: number;
  artistName: string;
  weight: number;
  seedAlbumTitle: string;
  seedScore: number;
}

export interface DiscoveryGraphBestPath {
  hop: 1 | 2;
  seedArtistId: number;
  seedAlbumTitle: string;
  seedScore: number;
  viaArtistName: string | null;
  pathWeight: number;
}

export interface DiscoveryArtistCandidate {
  artistId: number;
  artistName: string;
  artistFans: number;
  totalWeight: number;
  bestPath: DiscoveryGraphBestPath;
}

export interface DiscoveryGraphReason {
  seedAlbumTitle: string;
  seedScore: number;
  viaArtistName: string | null;
}

export interface DiscoveryFriendReason {
  friendDisplayName: string;
  friendUsername: string;
  friendId: string;
  matchPct: number;
  friendScore: number;
}

export interface DiscoveryGraphCandidate {
  source: 'graph';
  deezerAlbumId: number;
  title: string;
  artistName: string;
  deezerArtistId: number;
  coverUrl: string | null;
  year: number | null;
  deezerGenreId: number | null;
  genreSlug: string | null;
  albumFans: number;
  artistFans: number;
  relevance: number;
  hop: 1 | 2;
  seedArtistId: number;
  reason: DiscoveryGraphReason;
}

export interface DiscoveryFriendCandidate {
  source: 'friend';
  deezerAlbumId: number;
  title: string;
  artistName: string;
  deezerArtistId: number | null;
  coverUrl: string | null;
  year: number | null;
  deezerGenreId: number | null;
  genreSlug: string | null;
  albumFans: number;
  artistFans: number | null;
  relevance: number;
  hop: null;
  seedArtistId: number | null;
  reason: DiscoveryFriendReason;
}

export type DiscoveryPoolCandidate = DiscoveryGraphCandidate | DiscoveryFriendCandidate;

export interface DiscoveryFeedbackEntry {
  deezerAlbumId: number;
  deezerArtistId: number | null;
  kind: DiscoveryFeedbackKind;
}

export interface DiscoveryGenreAffinity {
  slug: string;
  affinity: number;
}

export interface RankedDiscoveryItem {
  candidate: DiscoveryPoolCandidate;
  effectiveArtistFans: number;
  normRel: number;
  famePenalty: number;
  score: number;
  wildcard: boolean;
}

export interface RankDiscoveryOptions {
  level: DiscoveryLevel;
  excludedAlbumIds?: ReadonlySet<number>;
  excludedArtistIds?: ReadonlySet<number>;
  excludedArtistNames?: ReadonlySet<string>;
  feedback?: readonly DiscoveryFeedbackEntry[];
  limit?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function parseDiscoveryLevel(raw: string | string[] | undefined): DiscoveryLevel {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const normalized = (value ?? '').trim().toLowerCase();
  if (normalized === 'conhecido' || normalized === 'equilibrado' || normalized === 'ladob') {
    return normalized;
  }
  return 'equilibrado';
}

export function normalizeArtistName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeShrunkUserMean(scores: readonly number[]): number {
  const sum = scores.reduce((acc, score) => acc + score, 0);
  return (sum + 21) / (scores.length + 3);
}

export function computeSeedRecency(createdAtIso: string, now: Date = new Date()): number {
  const timestamp = Date.parse(createdAtIso);
  if (!Number.isFinite(timestamp)) {
    return 1;
  }
  const days = Math.max(0, (now.getTime() - timestamp) / 86_400_000);
  return Math.max(0.35, Math.pow(0.5, days / 365));
}

/**
 * Step 1a: Selects seed reviews (`score - mu >= 0.5`, fallback to top 3 scores)
 * and computes each seed review's weight.
 */
export function selectSeedReviews(
  reviews: readonly DiscoveryReviewInput[],
  now: Date = new Date(),
): { mu: number; seeds: DiscoverySeedReview[] } {
  if (reviews.length < MIN_REVIEWS_FOR_DISCOVERY) {
    return { mu: 0, seeds: [] };
  }

  const mu = computeShrunkUserMean(reviews.map((review) => review.score));
  const aboveThreshold = reviews.filter((review) => review.score - mu >= 0.5);

  const chosen =
    aboveThreshold.length >= 3
      ? aboveThreshold
      : [...reviews]
          .sort((a, b) => {
            if (b.score !== a.score) {
              return b.score - a.score;
            }
            const timeDiff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
            if (Number.isFinite(timeDiff) && timeDiff !== 0) {
              return timeDiff;
            }
            return a.albumTitle.localeCompare(b.albumTitle, 'pt-BR');
          })
          .slice(0, 3);

  const seeds: DiscoverySeedReview[] = chosen.map((review) => {
    const recency = computeSeedRecency(review.createdAt, now);
    // sqrt compresses the gap between a 10 and a 9 so a single favourite doesn't drown the rest.
    const weight = Math.sqrt(Math.max(review.score - mu, 0.25)) * recency;
    return {
      ...review,
      weight,
    };
  });

  return { mu, seeds };
}

/**
 * Step 1b: Groups seed reviews by `deezerArtistId`, sums their weights, keeps the highest-weight
 * album as representative for the explanation, and returns the top `maxSeeds` artists.
 */
export function groupSeedArtists(
  seedReviews: readonly DiscoverySeedReview[],
  maxSeeds: number = MAX_SEED_ARTISTS,
): DiscoverySeedArtist[] {
  const byArtist = new Map<
    number,
    {
      deezerArtistId: number;
      artistName: string;
      weight: number;
      bestReview: DiscoverySeedReview;
    }
  >();

  for (const review of seedReviews) {
    if (review.deezerArtistId === null || review.deezerArtistId <= 0) {
      continue;
    }

    const existing = byArtist.get(review.deezerArtistId);
    if (!existing) {
      byArtist.set(review.deezerArtistId, {
        deezerArtistId: review.deezerArtistId,
        artistName: review.artistName,
        weight: review.weight,
        bestReview: review,
      });
      continue;
    }

    existing.weight += review.weight;
    const isBetter =
      review.weight > existing.bestReview.weight ||
      (review.weight === existing.bestReview.weight && review.score > existing.bestReview.score) ||
      (review.weight === existing.bestReview.weight &&
        review.score === existing.bestReview.score &&
        Date.parse(review.createdAt) > Date.parse(existing.bestReview.createdAt));

    if (isBetter) {
      existing.bestReview = review;
    }
  }

  return Array.from(byArtist.values())
    .map((entry) => ({
      deezerArtistId: entry.deezerArtistId,
      artistName: entry.artistName,
      weight: entry.weight,
      seedAlbumTitle: entry.bestReview.albumTitle,
      seedScore: entry.bestReview.score,
    }))
    .sort((a, b) => {
      if (b.weight !== a.weight) {
        return b.weight - a.weight;
      }
      if (b.seedScore !== a.seedScore) {
        return b.seedScore - a.seedScore;
      }
      return a.deezerArtistId - b.deezerArtistId;
    })
    .slice(0, maxSeeds);
}

/**
 * Position decay for Deezer's related artist list: `1 / (1 + 0.15 * i)`.
 */
export function hopDecay(index: number): number {
  return 1 / (1 + 0.15 * Math.max(0, index));
}

/**
 * Step 2a: Accumulates hop-1 related artists from the seed artists, respecting artist exclusions.
 */
export function accumulateHop1Candidates(
  seeds: readonly DiscoverySeedArtist[],
  relatedBySeedArtistId: ReadonlyMap<number, readonly DeezerRelatedArtist[]>,
  excludedArtistIds: ReadonlySet<number>,
  excludedArtistNames: ReadonlySet<string>,
): Map<number, DiscoveryArtistCandidate> {
  const seedIdSet = new Set(seeds.map((seed) => seed.deezerArtistId));
  const candidates = new Map<number, DiscoveryArtistCandidate>();

  for (const seed of seeds) {
    const related = relatedBySeedArtistId.get(seed.deezerArtistId) ?? [];
    for (let i = 0; i < related.length; i += 1) {
      const artist = related[i]!;
      if (
        seedIdSet.has(artist.id) ||
        excludedArtistIds.has(artist.id) ||
        excludedArtistNames.has(normalizeArtistName(artist.name))
      ) {
        continue;
      }

      const edgeWeight = seed.weight * hopDecay(i);
      const existing = candidates.get(artist.id);
      if (!existing) {
        candidates.set(artist.id, {
          artistId: artist.id,
          artistName: artist.name,
          artistFans: artist.nbFan,
          totalWeight: edgeWeight,
          bestPath: {
            hop: 1,
            seedArtistId: seed.deezerArtistId,
            seedAlbumTitle: seed.seedAlbumTitle,
            seedScore: seed.seedScore,
            viaArtistName: null,
            pathWeight: edgeWeight,
          },
        });
      } else {
        existing.totalWeight += edgeWeight;
        existing.artistFans = Math.max(existing.artistFans, artist.nbFan);
        if (edgeWeight > existing.bestPath.pathWeight) {
          existing.bestPath = {
            hop: 1,
            seedArtistId: seed.deezerArtistId,
            seedAlbumTitle: seed.seedAlbumTitle,
            seedScore: seed.seedScore,
            viaArtistName: null,
            pathWeight: edgeWeight,
          };
        }
      }
    }
  }

  return candidates;
}

/**
 * Picks the hop-1 artists to expand into hop 2: round-robin across seeds (at most
 * `MAX_HOP2_PARENTS_PER_SEED` each), preferring less famous parents — expanding from a mid-size
 * artist is what reaches the long tail; expanding from a giant just returns more giants.
 */
export function selectHop2Parents(
  hop1Map: ReadonlyMap<number, DiscoveryArtistCandidate>,
  maxParents: number = MAX_HOP2_PARENTS,
): DiscoveryArtistCandidate[] {
  const parentScore = (candidate: DiscoveryArtistCandidate) =>
    candidate.totalWeight * (1 - 0.5 * computeFamePenalty(candidate.artistFans));

  const bySeed = new Map<number, DiscoveryArtistCandidate[]>();
  for (const candidate of hop1Map.values()) {
    const list = bySeed.get(candidate.bestPath.seedArtistId) ?? [];
    list.push(candidate);
    bySeed.set(candidate.bestPath.seedArtistId, list);
  }

  const queues = Array.from(bySeed.values()).map((list) =>
    list
      .sort((a, b) => parentScore(b) - parentScore(a) || a.artistId - b.artistId)
      .slice(0, MAX_HOP2_PARENTS_PER_SEED),
  );
  // Seeds whose best parent is strongest go first in each round.
  queues.sort((a, b) => parentScore(b[0]!) - parentScore(a[0]!) || a[0]!.artistId - b[0]!.artistId);

  const parents: DiscoveryArtistCandidate[] = [];
  for (
    let round = 0;
    round < MAX_HOP2_PARENTS_PER_SEED && parents.length < maxParents;
    round += 1
  ) {
    for (const queue of queues) {
      const next = queue[round];
      if (next && parents.length < maxParents) {
        parents.push(next);
      }
    }
  }
  return parents;
}

/**
 * Chooses which candidate artists get an album lookup: the strongest overall, the strongest per
 * seed, and the strongest among artists small enough for "Lado B" — so every level has material.
 */
export function selectCandidateArtists(
  all: readonly DiscoveryArtistCandidate[],
  maxCandidates: number = MAX_CANDIDATE_ARTISTS,
): DiscoveryArtistCandidate[] {
  const byWeight = [...all].sort(
    (a, b) => b.totalWeight - a.totalWeight || a.artistId - b.artistId,
  );
  const picked = new Map<number, DiscoveryArtistCandidate>();
  const take = (list: readonly DiscoveryArtistCandidate[], count: number) => {
    let added = 0;
    for (const candidate of list) {
      if (added >= count || picked.size >= maxCandidates) {
        break;
      }
      if (!picked.has(candidate.artistId)) {
        picked.set(candidate.artistId, candidate);
        added += 1;
      }
    }
  };

  const third = Math.ceil(maxCandidates / 3);
  take(byWeight, third);
  take(
    byWeight.filter((c) => c.artistFans <= DISCOVERY_LADOB_MAX_FANS),
    third,
  );

  const seeds = Array.from(new Set(byWeight.map((c) => c.bestPath.seedArtistId)));
  for (const seedId of seeds) {
    take(
      byWeight.filter((c) => c.bestPath.seedArtistId === seedId),
      DISCOVERY_MAX_PER_SEED,
    );
  }

  take(byWeight, maxCandidates);

  return Array.from(picked.values()).sort(
    (a, b) => b.totalWeight - a.totalWeight || a.artistId - b.artistId,
  );
}

/**
 * Step 2b: Accumulates hop-2 related artists on top of hop-1 candidates and returns the top
 * `maxCandidates` artists sorted by accumulated weight.
 */
export function accumulateHop2Candidates(
  hop1Map: ReadonlyMap<number, DiscoveryArtistCandidate>,
  hop2Parents: readonly DiscoveryArtistCandidate[],
  relatedByParentArtistId: ReadonlyMap<number, readonly DeezerRelatedArtist[]>,
  excludedArtistIds: ReadonlySet<number>,
  excludedArtistNames: ReadonlySet<string>,
  seedArtistIds: ReadonlySet<number>,
  maxCandidates: number = MAX_CANDIDATE_ARTISTS,
): DiscoveryArtistCandidate[] {
  const combined = new Map<number, DiscoveryArtistCandidate>();
  for (const [id, candidate] of hop1Map.entries()) {
    combined.set(id, {
      ...candidate,
      bestPath: { ...candidate.bestPath },
    });
  }

  for (const parent of hop2Parents) {
    const related = relatedByParentArtistId.get(parent.artistId) ?? [];
    for (let i = 0; i < related.length; i += 1) {
      const artist = related[i]!;
      if (
        artist.id === parent.artistId ||
        seedArtistIds.has(artist.id) ||
        excludedArtistIds.has(artist.id) ||
        excludedArtistNames.has(normalizeArtistName(artist.name))
      ) {
        continue;
      }

      const edgeWeight = 0.5 * parent.totalWeight * hopDecay(i);
      const existing = combined.get(artist.id);
      if (!existing) {
        combined.set(artist.id, {
          artistId: artist.id,
          artistName: artist.name,
          artistFans: artist.nbFan,
          totalWeight: edgeWeight,
          bestPath: {
            hop: 2,
            seedArtistId: parent.bestPath.seedArtistId,
            seedAlbumTitle: parent.bestPath.seedAlbumTitle,
            seedScore: parent.bestPath.seedScore,
            viaArtistName: parent.artistName,
            pathWeight: edgeWeight,
          },
        });
      } else {
        existing.totalWeight += edgeWeight;
        existing.artistFans = Math.max(existing.artistFans, artist.nbFan);
        if (edgeWeight > existing.bestPath.pathWeight) {
          existing.bestPath = {
            hop: 2,
            seedArtistId: parent.bestPath.seedArtistId,
            seedAlbumTitle: parent.bestPath.seedAlbumTitle,
            seedScore: parent.bestPath.seedScore,
            viaArtistName: parent.artistName,
            pathWeight: edgeWeight,
          };
        }
      }
    }
  }

  return selectCandidateArtists(Array.from(combined.values()), maxCandidates);
}

/**
 * Live recordings, compilations, soundtracks, tributes and remix records make poor entry points
 * (and Deezer's "most fans" often favours them), so they are only used when nothing else exists.
 */
const NON_STUDIO_TITLE_PATTERN = new RegExp(
  [
    'ao vivo',
    'en vivo',
    'live',
    'in concert',
    'concerto',
    'acustico',
    'acoustic',
    'unplugged',
    'mtv',
    'multishow',
    'especial',
    'greatest hits',
    'grandes sucessos',
    'sucessos',
    'best of',
    'the best',
    'o melhor',
    'melhores',
    'coletanea',
    'collection',
    'essential',
    'essentials',
    'anthology',
    'antologia',
    'trilha sonora',
    'soundtrack',
    'ost',
    'novela',
    'novelas',
    'remix',
    'remixes',
    'remixed',
    'karaoke',
    'tribute',
    'tributo',
    'songbook',
    'perfil',
    'raridades',
    'duetos',
    'friends',
    'hits',
    'bis',
  ]
    .map((term) => `\\b${term}\\b`)
    .join('|'),
);

export function isLikelyNonStudioTitle(title: string): boolean {
  return NON_STUDIO_TITLE_PATTERN.test(normalizeArtistName(title));
}

/**
 * Step 3: Chooses the entry-point album for a candidate artist:
 * prefers `recordType === 'album'` (falling back to `'ep'`), skips excluded album IDs,
 * and picks the one with the most fans.
 */
export function pickEntryAlbumForArtist(
  albums: readonly DeezerArtistAlbum[],
  excludedDeezerAlbumIds: ReadonlySet<number>,
): DeezerArtistAlbum | null {
  const available = albums.filter((album) => !excludedDeezerAlbumIds.has(album.id));
  if (available.length === 0) {
    return null;
  }

  const fullAlbums = available.filter((album) => album.recordType === 'album');
  const pool =
    fullAlbums.length > 0 ? fullAlbums : available.filter((album) => album.recordType === 'ep');

  if (pool.length === 0) {
    return null;
  }

  const studio = pool.filter((album) => !isLikelyNonStudioTitle(album.title));
  return [...(studio.length > 0 ? studio : pool)].sort((a, b) => {
    if (b.fans !== a.fans) {
      return b.fans - a.fans;
    }
    return a.id - b.id;
  })[0]!;
}

/**
 * Step 4a: Friend recommendation relevance `(match/100) * clamp((friendScore - 6) / 4, 0.1, 1)`.
 */
export function computeFriendRelevance(matchPct: number, friendScore: number): number {
  const matchFactor = clamp(matchPct / 100, 0, 1);
  const scoreFactor = clamp((friendScore - 6) / 4, 0.1, 1);
  return matchFactor * scoreFactor;
}

/**
 * Step 4b: Merges graph and friend candidates by `deezerAlbumId`.
 * When the same album appears in both sources, sums relevances and keeps the friend reason.
 */
export function mergeDiscoveryCandidates(
  graphCandidates: readonly DiscoveryGraphCandidate[],
  friendCandidates: readonly DiscoveryFriendCandidate[],
): DiscoveryPoolCandidate[] {
  const byAlbumId = new Map<number, DiscoveryPoolCandidate>();

  for (const candidate of graphCandidates) {
    byAlbumId.set(candidate.deezerAlbumId, { ...candidate });
  }

  for (const friend of friendCandidates) {
    const existing = byAlbumId.get(friend.deezerAlbumId);
    if (!existing) {
      byAlbumId.set(friend.deezerAlbumId, { ...friend });
      continue;
    }

    if (existing.source === 'graph') {
      byAlbumId.set(friend.deezerAlbumId, {
        source: 'friend',
        deezerAlbumId: friend.deezerAlbumId,
        title: friend.title || existing.title,
        artistName: friend.artistName || existing.artistName,
        deezerArtistId: friend.deezerArtistId ?? existing.deezerArtistId,
        coverUrl: friend.coverUrl ?? existing.coverUrl,
        year: friend.year ?? existing.year,
        deezerGenreId: friend.deezerGenreId ?? existing.deezerGenreId,
        genreSlug: friend.genreSlug ?? existing.genreSlug,
        albumFans: Math.max(friend.albumFans, existing.albumFans),
        artistFans: friend.artistFans ?? existing.artistFans,
        relevance: existing.relevance + friend.relevance,
        hop: null,
        seedArtistId: existing.seedArtistId,
        reason: friend.reason,
      });
    } else if (friend.relevance > existing.relevance) {
      byAlbumId.set(friend.deezerAlbumId, { ...friend });
    }
  }

  return Array.from(byAlbumId.values());
}

/**
 * Step 5: Adjusts candidate relevance using the user's normalized genre affinities:
 * `relevance *= 1 + 0.3 * genreFit` where `genreFit in [-1, 1]`.
 */
export function applyGenreAdjustment(
  candidates: readonly DiscoveryPoolCandidate[],
  genreProfile: readonly DiscoveryGenreAffinity[],
): DiscoveryPoolCandidate[] {
  let maxAbsAffinity = 0;
  for (const entry of genreProfile) {
    const abs = Math.abs(entry.affinity);
    if (Number.isFinite(abs) && abs > maxAbsAffinity) {
      maxAbsAffinity = abs;
    }
  }

  if (maxAbsAffinity <= 0) {
    return candidates.map((candidate) => ({ ...candidate }));
  }

  const normalizedBySlug = new Map<string, number>();
  for (const entry of genreProfile) {
    if (!entry.slug) {
      continue;
    }
    normalizedBySlug.set(entry.slug, clamp(entry.affinity / maxAbsAffinity, -1, 1));
  }

  return candidates.map((candidate) => {
    const genreFit = candidate.genreSlug ? (normalizedBySlug.get(candidate.genreSlug) ?? 0) : 0;
    return {
      ...candidate,
      relevance: candidate.relevance * (1 + 0.3 * genreFit),
    };
  });
}

export function resolveEffectiveArtistFans(candidate: DiscoveryPoolCandidate): number {
  if (candidate.artistFans !== null && Number.isFinite(candidate.artistFans)) {
    return Math.max(0, candidate.artistFans);
  }
  return Math.max(0, candidate.albumFans * 10);
}

/**
 * Fame penalty `m = clamp((log10(1 + artistFans) - 3.7) / 2.6, 0, 1)`:
 * ≈5 mil fãs → 0, ≈100 mil → 0.5, ≈2 milhões → 1.
 */
export function computeFamePenalty(artistFans: number): number {
  const safeFans = Math.max(0, Number.isFinite(artistFans) ? artistFans : 0);
  return clamp((Math.log10(1 + safeFans) - 3.7) / 2.6, 0, 1);
}

const LEVEL_MAX_FANS: Record<DiscoveryLevel, number> = {
  conhecido: Number.POSITIVE_INFINITY,
  equilibrado: DISCOVERY_EQUILIBRADO_MAX_FANS,
  ladob: DISCOVERY_LADOB_MAX_FANS,
};

function sameArtist(a: DiscoveryPoolCandidate, b: DiscoveryPoolCandidate): boolean {
  return (
    (a.deezerArtistId !== null &&
      b.deezerArtistId !== null &&
      a.deezerArtistId === b.deezerArtistId) ||
    normalizeArtistName(a.artistName) === normalizeArtistName(b.artistName)
  );
}

export function candidateSimilarity(a: DiscoveryPoolCandidate, b: DiscoveryPoolCandidate): number {
  let sim = 0;

  const sameArtist =
    (a.deezerArtistId !== null &&
      b.deezerArtistId !== null &&
      a.deezerArtistId === b.deezerArtistId) ||
    normalizeArtistName(a.artistName) === normalizeArtistName(b.artistName);
  if (sameArtist) {
    sim += 1;
  }

  if (a.deezerGenreId !== null && b.deezerGenreId !== null && a.deezerGenreId === b.deezerGenreId) {
    sim += 0.6;
  }

  if (a.seedArtistId !== null && b.seedArtistId !== null && a.seedArtistId === b.seedArtistId) {
    sim += 0.4;
  }

  return Math.min(1, sim);
}

/**
 * Step 6: Pure per-request ranking of the cached candidate pool for the chosen discovery level.
 */
export function rankDiscoveryCandidates(
  candidates: readonly DiscoveryPoolCandidate[],
  options: RankDiscoveryOptions,
): RankedDiscoveryItem[] {
  const {
    level,
    excludedAlbumIds = new Set<number>(),
    excludedArtistIds = new Set<number>(),
    excludedArtistNames = new Set<string>(),
    feedback = [],
    limit = DISCOVERY_RESULT_LIMIT,
  } = options;

  if (candidates.length === 0 || limit <= 0) {
    return [];
  }

  const allExcludedAlbumIds = new Set<number>(excludedAlbumIds);
  const dislikedArtistIds = new Set<number>();
  const dislikeCountBySeed = new Map<number, number>();

  for (const entry of feedback) {
    allExcludedAlbumIds.add(entry.deezerAlbumId);
    if (entry.kind !== 'dislike') {
      continue;
    }

    if (entry.deezerArtistId !== null && entry.deezerArtistId > 0) {
      dislikedArtistIds.add(entry.deezerArtistId);
    }

    const poolMatch =
      candidates.find((c) => c.deezerAlbumId === entry.deezerAlbumId) ??
      (entry.deezerArtistId !== null
        ? candidates.find((c) => c.deezerArtistId === entry.deezerArtistId)
        : undefined);

    if (poolMatch && poolMatch.seedArtistId !== null) {
      dislikeCountBySeed.set(
        poolMatch.seedArtistId,
        (dislikeCountBySeed.get(poolMatch.seedArtistId) ?? 0) + 1,
      );
    }
  }

  const eligible: Array<{
    candidate: DiscoveryPoolCandidate;
    effectiveArtistFans: number;
  }> = [];

  for (const candidate of candidates) {
    if (allExcludedAlbumIds.has(candidate.deezerAlbumId)) {
      continue;
    }

    if (candidate.deezerArtistId !== null && dislikedArtistIds.has(candidate.deezerArtistId)) {
      continue;
    }

    if (candidate.source === 'graph') {
      if (
        excludedArtistIds.has(candidate.deezerArtistId) ||
        excludedArtistNames.has(normalizeArtistName(candidate.artistName))
      ) {
        continue;
      }
    }

    const effectiveArtistFans = resolveEffectiveArtistFans(candidate);
    if (effectiveArtistFans > LEVEL_MAX_FANS[level]) {
      continue;
    }

    if (!Number.isFinite(candidate.relevance) || candidate.relevance <= 0) {
      continue;
    }

    eligible.push({ candidate, effectiveArtistFans });
  }

  if (eligible.length === 0) {
    return [];
  }

  const maxRel = eligible.reduce((max, item) => Math.max(max, item.candidate.relevance), 0);
  if (maxRel <= 0) {
    return [];
  }

  const lambda = DISCOVERY_LEVEL_LAMBDA[level];
  const scored: RankedDiscoveryItem[] = eligible.map(({ candidate, effectiveArtistFans }) => {
    // sqrt flattens the long relevance tail so the fame discount can actually reorder the list.
    const normRel = Math.sqrt(candidate.relevance / maxRel);
    const famePenalty = computeFamePenalty(effectiveArtistFans);
    const baseScore = normRel * (1 - lambda * famePenalty);
    const seedDislikes =
      candidate.seedArtistId !== null ? (dislikeCountBySeed.get(candidate.seedArtistId) ?? 0) : 0;
    const score = baseScore * Math.pow(DISCOVERY_DISLIKE_SEED_PENALTY, seedDislikes);

    return {
      candidate,
      effectiveArtistFans,
      normRel,
      famePenalty,
      score,
      wildcard: false,
    };
  });

  const remaining = [...scored];
  const chosen: RankedDiscoveryItem[] = [];
  const perSeedCount = new Map<number, number>();

  // Hard diversity rules (MMR below handles the softer genre/seed similarity):
  // one album per artist, and at most DISCOVERY_MAX_PER_SEED graph picks per seed artist.
  const isAllowed = (item: RankedDiscoveryItem) => {
    if (chosen.some((prev) => sameArtist(prev.candidate, item.candidate))) {
      return false;
    }
    const seedId = item.candidate.source === 'graph' ? item.candidate.seedArtistId : null;
    return seedId === null || (perSeedCount.get(seedId) ?? 0) < DISCOVERY_MAX_PER_SEED;
  };
  const recordPick = (item: RankedDiscoveryItem) => {
    chosen.push(item);
    const seedId = item.candidate.source === 'graph' ? item.candidate.seedArtistId : null;
    if (seedId !== null) {
      perSeedCount.set(seedId, (perSeedCount.get(seedId) ?? 0) + 1);
    }
  };

  for (let slot = 0; slot < limit; slot += 1) {
    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      if (!isAllowed(remaining[i]!)) {
        remaining.splice(i, 1);
      }
    }
    if (remaining.length === 0) {
      break;
    }

    if (slot === DISCOVERY_WILDCARD_INDEX) {
      let bestWildcardIdx = -1;
      for (let i = 0; i < remaining.length; i += 1) {
        const item = remaining[i]!;
        if (
          item.candidate.source !== 'graph' ||
          item.candidate.hop !== 2 ||
          item.normRel < DISCOVERY_WILDCARD_MIN_NORM_REL
        ) {
          continue;
        }

        if (bestWildcardIdx === -1) {
          bestWildcardIdx = i;
          continue;
        }

        const currentBest = remaining[bestWildcardIdx]!;
        if (
          item.effectiveArtistFans < currentBest.effectiveArtistFans ||
          (item.effectiveArtistFans === currentBest.effectiveArtistFans &&
            item.score > currentBest.score) ||
          (item.effectiveArtistFans === currentBest.effectiveArtistFans &&
            item.score === currentBest.score &&
            item.candidate.deezerAlbumId < currentBest.candidate.deezerAlbumId)
        ) {
          bestWildcardIdx = i;
        }
      }

      if (bestWildcardIdx !== -1) {
        const [picked] = remaining.splice(bestWildcardIdx, 1);
        recordPick({ ...picked!, wildcard: true });
        continue;
      }
    }

    let bestIdx = 0;
    let bestMmr = -Infinity;

    for (let i = 0; i < remaining.length; i += 1) {
      const item = remaining[i]!;
      let maxSim = 0;
      for (const prev of chosen) {
        const sim = candidateSimilarity(item.candidate, prev.candidate);
        if (sim > maxSim) {
          maxSim = sim;
        }
      }

      const mmrScore = item.score - DISCOVERY_MMR_PENALTY * maxSim;
      const currentBest = remaining[bestIdx]!;

      const isBetter =
        mmrScore > bestMmr ||
        (mmrScore === bestMmr && item.score > currentBest.score) ||
        (mmrScore === bestMmr &&
          item.score === currentBest.score &&
          item.candidate.deezerAlbumId < currentBest.candidate.deezerAlbumId);

      if (i === 0 || isBetter) {
        bestIdx = i;
        bestMmr = mmrScore;
      }
    }

    const [picked] = remaining.splice(bestIdx, 1);
    recordPick(picked!);
  }

  return chosen;
}

/**
 * Formats Deezer fan counts in localized phrasing with dot decimals:
 * - pt-BR: "850 fãs no Deezer", "1.2 mil fãs no Deezer", "2.5 milhões de fãs no Deezer"
 * - en: "850 fans on Deezer", "1.2k fans on Deezer", "2.5M fans on Deezer"
 */
export function formatDeezerFansPtBr(fans: number, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'discover');
  const safe = Number.isFinite(fans) ? Math.max(0, Math.round(fans)) : 0;

  if (safe < 1_000) {
    return t('fansUnderThousand', { count: safe });
  }

  if (safe < 999_500) {
    if (safe < 10_000) {
      const thousands = Math.round((safe / 1_000) * 10) / 10;
      const formatted = Number.isInteger(thousands) ? String(thousands) : formatDecimal(thousands);
      return t('fansThousands', { value: formatted });
    }

    const roundedThousands = Math.round(safe / 1_000);
    return t('fansThousands', { value: roundedThousands });
  }

  const millions = Math.round((safe / 1_000_000) * 10) / 10;
  const formatted = Number.isInteger(millions) ? String(millions) : formatDecimal(millions);
  return millions < 2
    ? t('fansMillionsOne', { value: formatted })
    : t('fansMillionsOther', { value: formatted });
}

export function formatFriendDiscoveryReason(
  reason: DiscoveryFriendReason,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const pct = Math.max(0, Math.min(100, Math.round(reason.matchPct)));
  const t = getTranslator(locale, 'home');
  return t('discoverFriendReason', {
    name: reason.friendDisplayName,
    pct,
    score: formatScore(reason.friendScore),
  });
}

export function isSnapshotStale(
  computedAtIso: string,
  snapshotReviewCount: number,
  currentReviewCount: number,
  now: Date = new Date(),
): boolean {
  if (snapshotReviewCount !== currentReviewCount) {
    return true;
  }

  const computedMs = Date.parse(computedAtIso);
  if (!Number.isFinite(computedMs)) {
    return true;
  }

  return now.getTime() - computedMs > DISCOVERY_SNAPSHOT_TTL_MS;
}

export function getManualRefreshRemainingMinutes(
  computedAtIso: string | null | undefined,
  now: Date = new Date(),
): number {
  if (!computedAtIso) {
    return 0;
  }

  const computedMs = Date.parse(computedAtIso);
  if (!Number.isFinite(computedMs)) {
    return 0;
  }

  const remainingMs = DISCOVERY_MANUAL_REFRESH_COOLDOWN_MS - (now.getTime() - computedMs);
  if (remainingMs <= 0) {
    return 0;
  }

  return Math.max(1, Math.ceil(remainingMs / 60_000));
}

function asPositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  return null;
}

function asNonNegativeNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return null;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return null;
}

/**
 * Safely parses `discovery_snapshots.candidates` JSONB into validated `DiscoveryPoolCandidate[]`.
 */
export function parseDiscoveryPool(raw: unknown): DiscoveryPoolCandidate[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const items: DiscoveryPoolCandidate[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      continue;
    }

    const row = entry as Record<string, unknown>;
    const source = row.source;
    const deezerAlbumId = asPositiveInt(row.deezerAlbumId);
    const title = asNonEmptyString(row.title);
    const artistName = asNonEmptyString(row.artistName);
    const albumFans = asNonNegativeNumber(row.albumFans);
    const relevance = asNonNegativeNumber(row.relevance);

    if (!deezerAlbumId || !title || !artistName || albumFans === null || relevance === null) {
      continue;
    }

    const coverUrl = typeof row.coverUrl === 'string' && row.coverUrl.trim() ? row.coverUrl : null;
    const year =
      typeof row.year === 'number' &&
      Number.isInteger(row.year) &&
      row.year >= 1900 &&
      row.year <= 2100
        ? row.year
        : null;
    const deezerGenreId = asPositiveInt(row.deezerGenreId);
    const genreSlug = asNonEmptyString(row.genreSlug);
    const reasonRaw =
      row.reason && typeof row.reason === 'object' && !Array.isArray(row.reason)
        ? (row.reason as Record<string, unknown>)
        : null;

    if (!reasonRaw) {
      continue;
    }

    if (source === 'graph') {
      const deezerArtistId = asPositiveInt(row.deezerArtistId);
      const artistFans = asNonNegativeNumber(row.artistFans);
      const hop = row.hop === 1 || row.hop === 2 ? row.hop : null;
      const seedArtistId = asPositiveInt(row.seedArtistId);
      const seedAlbumTitle = asNonEmptyString(reasonRaw.seedAlbumTitle);
      const seedScore = asNonNegativeNumber(reasonRaw.seedScore);

      if (
        !deezerArtistId ||
        artistFans === null ||
        hop === null ||
        !seedArtistId ||
        !seedAlbumTitle ||
        seedScore === null
      ) {
        continue;
      }

      items.push({
        source: 'graph',
        deezerAlbumId,
        title,
        artistName,
        deezerArtistId,
        coverUrl,
        year,
        deezerGenreId,
        genreSlug,
        albumFans,
        artistFans,
        relevance,
        hop,
        seedArtistId,
        reason: {
          seedAlbumTitle,
          seedScore,
          viaArtistName: asNonEmptyString(reasonRaw.viaArtistName),
        },
      });
    } else if (source === 'friend') {
      const friendDisplayName = asNonEmptyString(reasonRaw.friendDisplayName);
      const friendUsername = asNonEmptyString(reasonRaw.friendUsername);
      const friendId = asNonEmptyString(reasonRaw.friendId);
      const matchPct = asNonNegativeNumber(reasonRaw.matchPct);
      const friendScore = asNonNegativeNumber(reasonRaw.friendScore);

      if (
        !friendDisplayName ||
        !friendUsername ||
        !friendId ||
        matchPct === null ||
        friendScore === null
      ) {
        continue;
      }

      items.push({
        source: 'friend',
        deezerAlbumId,
        title,
        artistName,
        deezerArtistId: asPositiveInt(row.deezerArtistId),
        coverUrl,
        year,
        deezerGenreId,
        genreSlug,
        albumFans,
        artistFans: asNonNegativeNumber(row.artistFans),
        relevance,
        hop: null,
        seedArtistId: asPositiveInt(row.seedArtistId),
        reason: {
          friendDisplayName,
          friendUsername,
          friendId,
          matchPct,
          friendScore,
        },
      });
    }
  }

  return items;
}
