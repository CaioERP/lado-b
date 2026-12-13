import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import {
  fetchDeezerAlbumSummary,
  fetchDeezerArtistAlbums,
  fetchDeezerArtistFans,
  fetchDeezerGenres,
  fetchDeezerRelatedArtists,
  type DeezerResult,
} from '@/lib/catalog/deezer';
import type { DeezerRelatedArtist } from '@/lib/catalog/deezer-types';
import { getUserGenreProfile } from '@/lib/data/match';
import { getMatchRecommendations } from '@/lib/data/retention';
import {
  accumulateHop1Candidates,
  accumulateHop2Candidates,
  applyGenreAdjustment,
  computeFriendRelevance,
  DISCOVERY_RESULT_LIMIT,
  groupSeedArtists,
  isSnapshotStale,
  MAX_CANDIDATE_ARTISTS,
  MAX_HOP2_PARENTS,
  MAX_SEED_ARTISTS,
  mergeDiscoveryCandidates,
  MIN_REVIEWS_FOR_DISCOVERY,
  normalizeArtistName,
  parseDiscoveryPool,
  pickEntryAlbumForArtist,
  rankDiscoveryCandidates,
  selectHop2Parents,
  selectSeedReviews,
  type DiscoveryFeedbackEntry,
  type DiscoveryFeedbackKind,
  type DiscoveryFriendCandidate,
  type DiscoveryGraphCandidate,
  type DiscoveryLevel,
  type DiscoveryPoolCandidate,
  type DiscoveryReviewInput,
  type RankedDiscoveryItem,
} from '@/lib/domain/discovery';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/lib/supabase/database.types';
import { createClientFromCookieSnapshot } from '@/lib/supabase/server';

const MAX_DEEZER_CONCURRENCY = 4;
const DEEZER_MIN_INTERVAL_MS = 120;

const refreshInFlightByUser = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

class DeezerRateLimiter {
  private inFlight = 0;
  private nextDispatchAt = 0;
  private readonly waiters: Array<() => void> = [];
  public callCount = 0;
  public successCount = 0;
  public errorCount = 0;

  async run<T>(fn: () => Promise<DeezerResult<T>>): Promise<DeezerResult<T>> {
    await this.acquireSlot();
    try {
      this.callCount += 1;
      const result = await fn();
      if (result.ok) {
        this.successCount += 1;
      } else {
        this.errorCount += 1;
      }
      return result;
    } finally {
      this.releaseSlot();
    }
  }

  private async acquireSlot(): Promise<void> {
    if (this.inFlight >= MAX_DEEZER_CONCURRENCY) {
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
      });
    }
    this.inFlight += 1;

    const now = Date.now();
    const waitMs = Math.max(0, this.nextDispatchAt - now);
    this.nextDispatchAt = Math.max(now, this.nextDispatchAt) + DEEZER_MIN_INTERVAL_MS;

    if (waitMs > 0) {
      await sleep(waitMs);
    }
  }

  private releaseSlot(): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
    const next = this.waiters.shift();
    if (next) {
      next();
    }
  }
}

interface ViewerDiscoveryContext {
  reviews: Array<DiscoveryReviewInput & { albumId: string }>;
  queuedDeezerAlbumIds: Set<number>;
  feedback: DiscoveryFeedbackEntry[];
}

async function loadViewerDiscoveryContext(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ViewerDiscoveryContext> {
  const [reviewsRes, queueRes, feedbackRes] = await Promise.all([
    supabase
      .from('reviews')
      .select(
        'score, created_at, album:albums!reviews_album_id_fkey(id, deezer_id, deezer_artist_id, title, artist)',
      )
      .eq('user_id', userId),
    supabase
      .from('listen_queue')
      .select('album:albums!listen_queue_album_id_fkey(deezer_id)')
      .eq('user_id', userId),
    supabase
      .from('discovery_feedback')
      .select('deezer_album_id, deezer_artist_id, kind')
      .eq('user_id', userId),
  ]);

  const reviews: Array<DiscoveryReviewInput & { albumId: string }> = [];
  for (const row of reviewsRes.data ?? []) {
    if (!row.album) {
      continue;
    }
    reviews.push({
      albumId: row.album.id,
      deezerAlbumId: row.album.deezer_id,
      albumTitle: row.album.title,
      artistName: row.album.artist,
      deezerArtistId: row.album.deezer_artist_id,
      score: Number(row.score),
      createdAt: row.created_at,
    });
  }

  const queuedDeezerAlbumIds = new Set<number>();
  for (const row of queueRes.data ?? []) {
    const deezerId = row.album?.deezer_id;
    if (typeof deezerId === 'number' && deezerId > 0) {
      queuedDeezerAlbumIds.add(deezerId);
    }
  }

  const feedback: DiscoveryFeedbackEntry[] = [];
  for (const row of feedbackRes.data ?? []) {
    if (row.kind !== 'known' && row.kind !== 'dislike') {
      continue;
    }
    feedback.push({
      deezerAlbumId: row.deezer_album_id,
      deezerArtistId: row.deezer_artist_id,
      kind: row.kind as DiscoveryFeedbackKind,
    });
  }

  return {
    reviews,
    queuedDeezerAlbumIds,
    feedback,
  };
}

function buildLiveExclusionSets(context: ViewerDiscoveryContext): {
  excludedAlbumIds: Set<number>;
  excludedArtistIds: Set<number>;
  excludedArtistNames: Set<string>;
} {
  const excludedAlbumIds = new Set<number>(context.queuedDeezerAlbumIds);
  const excludedArtistIds = new Set<number>();
  const excludedArtistNames = new Set<string>();

  for (const review of context.reviews) {
    excludedAlbumIds.add(review.deezerAlbumId);
    if (review.deezerArtistId !== null && review.deezerArtistId > 0) {
      excludedArtistIds.add(review.deezerArtistId);
    }
    const normalized = normalizeArtistName(review.artistName);
    if (normalized) {
      excludedArtistNames.add(normalized);
    }
  }

  for (const fb of context.feedback) {
    excludedAlbumIds.add(fb.deezerAlbumId);
    if (fb.kind === 'dislike' && fb.deezerArtistId !== null && fb.deezerArtistId > 0) {
      excludedArtistIds.add(fb.deezerArtistId);
    }
  }

  return { excludedAlbumIds, excludedArtistIds, excludedArtistNames };
}

async function backfillAlbumDeezerArtistIds(
  updates: ReadonlyArray<{ albumId: string; deezerArtistId: number }>,
): Promise<void> {
  if (updates.length === 0) {
    return;
  }

  const admin = createCatalogAdminClient();
  if (!admin) {
    return;
  }

  const uniqueByAlbumId = new Map<string, number>();
  for (const item of updates) {
    if (item.deezerArtistId > 0) {
      uniqueByAlbumId.set(item.albumId, item.deezerArtistId);
    }
  }

  await Promise.allSettled(
    Array.from(uniqueByAlbumId.entries()).map(([albumId, deezerArtistId]) =>
      admin
        .from('albums')
        .update({ deezer_artist_id: deezerArtistId })
        .eq('id', albumId)
        .is('deezer_artist_id', null),
    ),
  );
}

export type ComputeSnapshotResult =
  | {
      status: 'ok';
      candidates: DiscoveryPoolCandidate[];
      reviewCount: number;
      computedAt: string;
      deezerCalls: number;
      elapsedMs: number;
    }
  | {
      status: 'insufficient_reviews';
      reviewCount: number;
    }
  | {
      status: 'deezer_error';
      deezerCalls: number;
      elapsedMs: number;
    };

/**
 * Computes the discovery candidate pool from Deezer's related-artist graph, friend match
 * recommendations, and genre affinity profile, and persists it in `public.discovery_snapshots`.
 */
export async function computeAndSaveDiscoverySnapshot(
  supabase: SupabaseClient<Database>,
  userId: string,
  preloadedContext?: ViewerDiscoveryContext,
): Promise<ComputeSnapshotResult> {
  const startedAt = Date.now();
  const limiter = new DeezerRateLimiter();

  const [context, matchRecs, genreProfile] = await Promise.all([
    preloadedContext
      ? Promise.resolve(preloadedContext)
      : loadViewerDiscoveryContext(supabase, userId),
    getMatchRecommendations(supabase, 20),
    getUserGenreProfile(supabase, userId),
  ]);

  if (context.reviews.length < MIN_REVIEWS_FOR_DISCOVERY) {
    return { status: 'insufficient_reviews', reviewCount: context.reviews.length };
  }

  const { seeds: seedReviews } = selectSeedReviews(context.reviews);
  const artistBackfills: Array<{ albumId: string; deezerArtistId: number }> = [];

  // Fetch Deezer genre map and resolve missing deezer_artist_id on seed albums in parallel.
  const seedAlbumsMissingArtist = new Map<number, string>();
  for (const seed of seedReviews) {
    if (seed.deezerArtistId === null) {
      const reviewMatch = context.reviews.find((r) => r.deezerAlbumId === seed.deezerAlbumId);
      if (reviewMatch) {
        seedAlbumsMissingArtist.set(seed.deezerAlbumId, reviewMatch.albumId);
      }
    }
  }

  const friendAlbumIds = Array.from(new Set(matchRecs.map((rec) => rec.albumId)));
  const friendAlbumsPromise =
    friendAlbumIds.length > 0
      ? supabase.from('albums').select('id, deezer_id, deezer_artist_id').in('id', friendAlbumIds)
      : Promise.resolve({ data: [], error: null });

  const genresPromise = limiter.run(() => fetchDeezerGenres());

  const resolvedArtistByAlbumDeezerId = new Map<number, number>();
  const seedResolutionPromises = Array.from(seedAlbumsMissingArtist.entries()).map(
    async ([deezerAlbumId, albumId]) => {
      const res = await limiter.run(() => fetchDeezerAlbumSummary(deezerAlbumId));
      if (res.ok && res.data.artistDeezerId) {
        resolvedArtistByAlbumDeezerId.set(deezerAlbumId, res.data.artistDeezerId);
        artistBackfills.push({ albumId, deezerArtistId: res.data.artistDeezerId });
      }
    },
  );

  const [friendAlbumsRes, genresRes] = await Promise.all([
    friendAlbumsPromise,
    genresPromise,
    ...seedResolutionPromises,
  ]);

  const genreSlugById = new Map<number, string>();
  if (genresRes.ok) {
    for (const genre of genresRes.data) {
      genreSlugById.set(genre.id, genre.slug);
    }
  }

  // Hydrate resolved artist IDs onto seed reviews and exclusion sets.
  const hydratedSeedReviews = seedReviews.map((seed) => ({
    ...seed,
    deezerArtistId:
      seed.deezerArtistId ?? resolvedArtistByAlbumDeezerId.get(seed.deezerAlbumId) ?? null,
  }));

  const seedArtists = groupSeedArtists(hydratedSeedReviews, MAX_SEED_ARTISTS);
  const seedArtistIdSet = new Set(seedArtists.map((seed) => seed.deezerArtistId));

  const { excludedAlbumIds, excludedArtistIds, excludedArtistNames } =
    buildLiveExclusionSets(context);
  for (const resolvedId of resolvedArtistByAlbumDeezerId.values()) {
    excludedArtistIds.add(resolvedId);
  }

  // Hop 1: related artists for each seed artist (up to 8).
  const hop1RelatedByArtist = new Map<number, DeezerRelatedArtist[]>();
  await Promise.all(
    seedArtists.map(async (seed) => {
      const res = await limiter.run(() => fetchDeezerRelatedArtists(seed.deezerArtistId, 20));
      if (res.ok) {
        hop1RelatedByArtist.set(seed.deezerArtistId, res.data);
      }
    }),
  );

  const hop1Map = accumulateHop1Candidates(
    seedArtists,
    hop1RelatedByArtist,
    excludedArtistIds,
    excludedArtistNames,
  );
  const hop2Parents = selectHop2Parents(hop1Map, MAX_HOP2_PARENTS);

  // Hop 2: related artists for top 6 hop-1 artists.
  const hop2RelatedByParent = new Map<number, DeezerRelatedArtist[]>();
  await Promise.all(
    hop2Parents.map(async (parent) => {
      const res = await limiter.run(() => fetchDeezerRelatedArtists(parent.artistId, 20));
      if (res.ok) {
        hop2RelatedByParent.set(parent.artistId, res.data);
      }
    }),
  );

  const topCandidateArtists = accumulateHop2Candidates(
    hop1Map,
    hop2Parents,
    hop2RelatedByParent,
    excludedArtistIds,
    excludedArtistNames,
    seedArtistIdSet,
    MAX_CANDIDATE_ARTISTS,
  );

  // Pick entry album for each of the top 30 candidate artists.
  const graphCandidates: DiscoveryGraphCandidate[] = [];
  await Promise.all(
    topCandidateArtists.map(async (artistCandidate) => {
      const res = await limiter.run(() => fetchDeezerArtistAlbums(artistCandidate.artistId, 50));
      if (!res.ok) {
        return;
      }

      const entryAlbum = pickEntryAlbumForArtist(res.data, excludedAlbumIds);
      if (!entryAlbum) {
        return;
      }

      const genreSlug =
        entryAlbum.genreId !== null ? (genreSlugById.get(entryAlbum.genreId) ?? null) : null;

      graphCandidates.push({
        source: 'graph',
        deezerAlbumId: entryAlbum.id,
        title: entryAlbum.title,
        artistName: artistCandidate.artistName,
        deezerArtistId: artistCandidate.artistId,
        coverUrl: entryAlbum.coverUrl,
        year: entryAlbum.year,
        deezerGenreId: entryAlbum.genreId,
        genreSlug,
        albumFans: entryAlbum.fans,
        artistFans: artistCandidate.artistFans,
        relevance: artistCandidate.totalWeight,
        hop: artistCandidate.bestPath.hop,
        seedArtistId: artistCandidate.bestPath.seedArtistId,
        reason: {
          seedAlbumTitle: artistCandidate.bestPath.seedAlbumTitle,
          seedScore: artistCandidate.bestPath.seedScore,
          viaArtistName: artistCandidate.bestPath.viaArtistName,
        },
      });
    }),
  );

  // Build friend candidates from match_recommendations.
  const friendAlbumMetaById = new Map<
    string,
    { deezerId: number; deezerArtistId: number | null }
  >();
  for (const row of friendAlbumsRes.data ?? []) {
    friendAlbumMetaById.set(row.id, {
      deezerId: row.deezer_id,
      deezerArtistId: row.deezer_artist_id,
    });
  }

  const friendCandidates: DiscoveryFriendCandidate[] = [];
  await Promise.all(
    matchRecs.map(async (rec) => {
      const meta = friendAlbumMetaById.get(rec.albumId);
      if (!meta || meta.deezerId <= 0 || excludedAlbumIds.has(meta.deezerId)) {
        return;
      }

      const summaryRes = await limiter.run(() => fetchDeezerAlbumSummary(meta.deezerId));
      const summary = summaryRes.ok ? summaryRes.data : null;

      const resolvedArtistId = meta.deezerArtistId ?? summary?.artistDeezerId ?? null;
      if (meta.deezerArtistId === null && summary?.artistDeezerId) {
        artistBackfills.push({ albumId: rec.albumId, deezerArtistId: summary.artistDeezerId });
      }

      const artistFansRes =
        resolvedArtistId !== null
          ? await limiter.run(() => fetchDeezerArtistFans(resolvedArtistId))
          : null;
      const artistFans = artistFansRes?.ok ? artistFansRes.data : null;

      const deezerGenreId = summary?.genreId ?? null;
      const genreSlug =
        summary?.genreSlug ??
        (deezerGenreId !== null ? (genreSlugById.get(deezerGenreId) ?? null) : null);

      friendCandidates.push({
        source: 'friend',
        deezerAlbumId: meta.deezerId,
        title: rec.albumTitle,
        artistName: rec.albumArtist,
        deezerArtistId: resolvedArtistId,
        coverUrl: rec.albumCoverUrl ?? summary?.coverUrl ?? null,
        year: rec.albumYear ?? summary?.year ?? null,
        deezerGenreId,
        genreSlug,
        albumFans: summary?.fans ?? 0,
        artistFans,
        relevance: computeFriendRelevance(rec.matchScore, rec.recommenderScore),
        hop: null,
        seedArtistId: null,
        reason: {
          friendDisplayName: rec.recommender.displayName,
          friendUsername: rec.recommender.username,
          friendId: rec.recommender.id,
          matchPct: rec.matchScore,
          friendScore: rec.recommenderScore,
        },
      });
    }),
  );

  // Persist backfilled deezer_artist_id values on catalog albums (best-effort, admin client).
  await backfillAlbumDeezerArtistIds(artistBackfills);

  const merged = mergeDiscoveryCandidates(graphCandidates, friendCandidates);
  const adjusted = applyGenreAdjustment(merged, genreProfile);
  const elapsedMs = Date.now() - startedAt;

  if (adjusted.length === 0 && limiter.errorCount > 0 && limiter.successCount === 0) {
    return {
      status: 'deezer_error',
      deezerCalls: limiter.callCount,
      elapsedMs,
    };
  }

  const computedAt = new Date().toISOString();
  await supabase.from('discovery_snapshots').upsert(
    {
      user_id: userId,
      candidates: adjusted as unknown as Json[],
      review_count: context.reviews.length,
      computed_at: computedAt,
    },
    { onConflict: 'user_id' },
  );

  if (process.env.NODE_ENV === 'development') {
    console.info(
      `[discovery] computed snapshot: ${adjusted.length} candidates, ${limiter.callCount} Deezer calls in ${elapsedMs}ms`,
    );
  }

  return {
    status: 'ok',
    candidates: adjusted,
    reviewCount: context.reviews.length,
    computedAt,
    deezerCalls: limiter.callCount,
    elapsedMs,
  };
}

function scheduleBackgroundSnapshotRefresh(
  userId: string,
  cookieSnapshot: ReadonlyArray<{ name: string; value: string }>,
): void {
  if (refreshInFlightByUser.has(userId)) {
    return;
  }

  const runRefresh = async () => {
    if (refreshInFlightByUser.has(userId)) {
      return;
    }
    refreshInFlightByUser.add(userId);
    try {
      const bgSupabase = createClientFromCookieSnapshot(cookieSnapshot);
      if (!bgSupabase) {
        return;
      }
      await computeAndSaveDiscoverySnapshot(bgSupabase, userId);
    } catch {
      // Best-effort background refresh; never fail the request.
    } finally {
      refreshInFlightByUser.delete(userId);
    }
  };

  try {
    after(runRefresh);
  } catch {
    void runRefresh();
  }
}

export type DiscoveryPageData =
  | { kind: 'insufficient_reviews'; reviewCount: number }
  | { kind: 'deezer_error' }
  | {
      kind: 'ready';
      items: RankedDiscoveryItem[];
      computedAt: string;
      poolSize: number;
      coldMetrics?: {
        deezerCalls: number;
        elapsedMs: number;
      };
    };

/**
 * Loads `/descobrir` data for the signed-in user:
 * - < 3 reviews: returns empty state without calling Deezer.
 * - Existing snapshot: ranks immediately and triggers stale-while-revalidate in `after()` if >24h
 *   old or `review_count` changed.
 * - No snapshot: computes synchronously (inside `<Suspense>`), saves, and ranks.
 */
export async function loadDiscoveryPageData(
  supabase: SupabaseClient<Database>,
  userId: string,
  level: DiscoveryLevel,
): Promise<DiscoveryPageData> {
  // Capture cookie snapshot during render so `after()` never calls `cookies()` post-render.
  let cookieSnapshot: Array<{ name: string; value: string }> = [];
  try {
    cookieSnapshot = (await cookies()).getAll();
  } catch {
    cookieSnapshot = [];
  }

  const [snapshotRes, context] = await Promise.all([
    supabase
      .from('discovery_snapshots')
      .select('candidates, review_count, computed_at')
      .eq('user_id', userId)
      .maybeSingle(),
    loadViewerDiscoveryContext(supabase, userId),
  ]);

  if (context.reviews.length < MIN_REVIEWS_FOR_DISCOVERY) {
    return {
      kind: 'insufficient_reviews',
      reviewCount: context.reviews.length,
    };
  }

  const { excludedAlbumIds, excludedArtistIds, excludedArtistNames } =
    buildLiveExclusionSets(context);

  const snapshot = snapshotRes.data;
  if (snapshot) {
    const pool = parseDiscoveryPool(snapshot.candidates);
    const stale = isSnapshotStale(
      snapshot.computed_at,
      snapshot.review_count,
      context.reviews.length,
    );
    if (stale && cookieSnapshot.length > 0) {
      scheduleBackgroundSnapshotRefresh(userId, cookieSnapshot);
    }

    const items = rankDiscoveryCandidates(pool, {
      level,
      excludedAlbumIds,
      excludedArtistIds,
      excludedArtistNames,
      feedback: context.feedback,
      limit: DISCOVERY_RESULT_LIMIT,
    });

    return {
      kind: 'ready',
      items,
      computedAt: snapshot.computed_at,
      poolSize: pool.length,
    };
  }

  // Cold computation when no snapshot exists yet.
  const computed = await computeAndSaveDiscoverySnapshot(supabase, userId, context);
  if (computed.status === 'insufficient_reviews') {
    return {
      kind: 'insufficient_reviews',
      reviewCount: computed.reviewCount,
    };
  }

  if (computed.status === 'deezer_error') {
    return { kind: 'deezer_error' };
  }

  const items = rankDiscoveryCandidates(computed.candidates, {
    level,
    excludedAlbumIds,
    excludedArtistIds,
    excludedArtistNames,
    feedback: context.feedback,
    limit: DISCOVERY_RESULT_LIMIT,
  });

  return {
    kind: 'ready',
    items,
    computedAt: computed.computedAt,
    poolSize: computed.candidates.length,
    coldMetrics: {
      deezerCalls: computed.deezerCalls,
      elapsedMs: computed.elapsedMs,
    },
  };
}

export interface HomeDiscoveryPreview {
  hasSnapshot: boolean;
  items: RankedDiscoveryItem[];
}

/**
 * Read-only Home preview: reads an existing `discovery_snapshots` row and ranks the top 3 items
 * at level `equilibrado`. Never calls Deezer and never schedules background recomputation.
 */
export async function getHomeDiscoveryPreview(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<HomeDiscoveryPreview> {
  const { data: snapshot, error } = await supabase
    .from('discovery_snapshots')
    .select('candidates')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !snapshot) {
    return { hasSnapshot: false, items: [] };
  }

  const pool = parseDiscoveryPool(snapshot.candidates);
  if (pool.length === 0) {
    return { hasSnapshot: false, items: [] };
  }

  const context = await loadViewerDiscoveryContext(supabase, userId);
  const { excludedAlbumIds, excludedArtistIds, excludedArtistNames } =
    buildLiveExclusionSets(context);

  const items = rankDiscoveryCandidates(pool, {
    level: 'equilibrado',
    excludedAlbumIds,
    excludedArtistIds,
    excludedArtistNames,
    feedback: context.feedback,
    limit: 3,
  });

  return {
    hasSnapshot: true,
    items,
  };
}
