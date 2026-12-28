import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { isUuid } from '@/lib/data/albums';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  compareRetroWallItems,
  isValidAwardKey,
  parseRetroPeriod,
  type AwardKey,
  type RetroPeriod,
  type RetroPeriodBounds,
  type SeasonSpec,
} from '@/lib/domain/retention';
import {
  buildScoreDistribution,
  type ScoreCountInput,
  type ScoreDistributionSummary,
} from '@/lib/domain/score';
import type { PolemicaData } from '@/lib/domain/social';
import type { Database } from '@/lib/supabase/database.types';
import {
  arrayOf,
  field,
  num,
  object,
  optional,
  str,
  withDefault,
} from '@/lib/supabase/json-decode';

export interface MatchRecommendationItem {
  albumId: string;
  albumTitle: string;
  albumArtist: string;
  albumYear: number | null;
  albumCoverUrl: string | null;
  recommender: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  recommenderScore: number;
  matchScore: number;
  commonCount: number;
  rankScore: number;
}

export interface SeasonAwardWinner {
  awardKey: AwardKey;
  winner: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  metricValue: number;
  sampleCount: number;
}

export interface RetroAlbumHighlight {
  albumId: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  score: number;
  ratingCount: number | null;
}

export interface RetroGenreItem {
  genreId: string;
  slug: string;
  name: string;
  albumCount: number;
  avgScore: number;
}

export interface RetroTopMatch {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  finalMatch: number;
  commonCount: number;
  sharedInPeriod: number;
}

export interface RetroActiveMember {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  reviewCount: number;
  avgScore: number;
}

export interface RetroRoundResult {
  roundId: string;
  number: number;
  albumId: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  pickerDisplayName: string | null;
  closesAt: string;
  averageScore: number | null;
  ratingCount: number;
}

export interface PersonalRetrospectiveData {
  period: RetroPeriod;
  periodStart: string | null;
  periodEnd: string | null;
  reviewCount: number;
  averageScore: number | null;
  bestAlbum: RetroAlbumHighlight | null;
  worstAlbum: RetroAlbumHighlight | null;
  distribution: ScoreDistributionSummary;
  topGenres: RetroGenreItem[];
  topMatch: RetroTopMatch | null;
}

export interface GroupRetrospectiveData {
  period: RetroPeriod;
  periodStart: string | null;
  periodEnd: string | null;
  reviewCount: number;
  averageScore: number | null;
  bestAlbum: RetroAlbumHighlight | null;
  worstAlbum: RetroAlbumHighlight | null;
  distribution: ScoreDistributionSummary;
  topGenres: RetroGenreItem[];
  mostActiveMember: RetroActiveMember | null;
  roundResults: RetroRoundResult[];
  polemica: PolemicaData | null;
}

export interface ReviewCardData {
  reviewId: string;
  userId: string;
  score: number;
  body: string | null;
  createdAt: string;
  favoriteTrackTitle: string | null;
  tags: string[];
  album: {
    id: string;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarColor: string;
  };
}

const parseAlbumHighlight = object({
  albumId: field('album_id', str),
  title: str,
  artist: str,
  year: optional(num),
  coverUrl: field('cover_url', optional(str)),
  score: num,
  ratingCount: field('rating_count', optional(num)),
});

const decodeDistributionInputs = arrayOf(
  object({
    score: num,
    count: num,
  }),
);

function parseDistribution(raw: unknown): ScoreDistributionSummary {
  const inputs: ScoreCountInput[] = decodeDistributionInputs(raw);
  return buildScoreDistribution(inputs);
}

const parseTopGenres = arrayOf(
  object({
    genreId: field('genre_id', str),
    slug: str,
    name: str,
    albumCount: field('album_count', num),
    avgScore: field('avg_score', num),
  }),
);

const parseTopMatch = object({
  userId: field('user_id', str),
  username: str,
  displayName: field('display_name', str),
  avatarUrl: field('avatar_url', optional(str)),
  avatarColor: field('avatar_color', withDefault(str, '#B9A6FF')),
  finalMatch: field('final_match', num),
  commonCount: field('common_count', num),
  sharedInPeriod: field('shared_in_period', num),
});

const parseActiveMember = object({
  userId: field('user_id', str),
  username: str,
  displayName: field('display_name', str),
  avatarUrl: field('avatar_url', optional(str)),
  avatarColor: field('avatar_color', withDefault(str, '#B9A6FF')),
  reviewCount: field('review_count', num),
  avgScore: field('avg_score', num),
});

const parseRoundResults = arrayOf(
  object({
    roundId: field('round_id', str),
    number: num,
    albumId: field('album_id', str),
    title: str,
    artist: str,
    coverUrl: field('cover_url', optional(str)),
    pickerDisplayName: field('picker_display_name', optional(str)),
    closesAt: field('closes_at', str),
    averageScore: field('average_score', optional(num)),
    ratingCount: field('rating_count', num),
  }),
);

const decodePolemicaRow = object({
  albumId: field('album_id', str),
  albumTitle: field('album_title', str),
  albumArtist: field('album_artist', str),
  albumYear: field('album_year', optional(num)),
  albumCoverUrl: field('album_cover_url', optional(str)),
  ratingCount: field('rating_count', num),
  stdDev: field('stddev', num),
  meanScore: field('mean_score', num),
  minScore: field('min_score', num),
  maxScore: field('max_score', num),
  spread: num,
  minUserId: field('min_user_id', str),
  minUsername: field('min_username', str),
  minDisplayName: field('min_display_name', str),
  maxUserId: field('max_user_id', str),
  maxUsername: field('max_username', str),
  maxDisplayName: field('max_display_name', str),
});

function parsePolemicaJson(raw: unknown): PolemicaData | null {
  const parsed = decodePolemicaRow(raw);
  if (!parsed) {
    return null;
  }

  return {
    albumId: parsed.albumId,
    albumTitle: parsed.albumTitle,
    albumArtist: parsed.albumArtist,
    albumYear: parsed.albumYear,
    albumCoverUrl: parsed.albumCoverUrl,
    ratingCount: parsed.ratingCount,
    stdDev: parsed.stdDev,
    meanScore: parsed.meanScore,
    minScore: parsed.minScore,
    maxScore: parsed.maxScore,
    spread: parsed.spread,
    minRater: {
      userId: parsed.minUserId,
      username: parsed.minUsername,
      displayName: parsed.minDisplayName,
    },
    maxRater: {
      userId: parsed.maxUserId,
      username: parsed.maxUsername,
      displayName: parsed.maxDisplayName,
    },
  };
}

/**
 * Loads match-based album recommendations for the signed-in viewer.
 * Respects review_visible_to() via SECURITY INVOKER.
 */
export async function getMatchRecommendations(
  supabase: SupabaseClient<Database>,
  limit = 10,
): Promise<MatchRecommendationItem[]> {
  const boundedLimit = Math.min(50, Math.max(1, Math.trunc(limit)));
  const { data, error } = await supabase.rpc('match_recommendations', {
    result_limit: boundedLimit,
  });

  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row) => ({
    albumId: row.album_id,
    albumTitle: row.album_title,
    albumArtist: row.album_artist,
    albumYear: row.album_year,
    albumCoverUrl: row.album_cover_url,
    recommender: {
      id: row.recommender_id,
      username: row.recommender_username,
      displayName: row.recommender_display_name,
      avatarUrl: row.recommender_avatar_url,
      avatarColor: row.recommender_avatar_color,
    },
    recommenderScore: Number(row.recommender_score),
    matchScore: Number(row.match_score),
    commonCount: row.common_count,
    rankScore: Number(row.rank_score),
  }));
}

/**
 * Loads deterministic season award winners for a group (members only, blind-safe).
 */
export async function getGroupSeasonAwards(
  supabase: SupabaseClient<Database>,
  groupId: string,
  season: SeasonSpec,
): Promise<SeasonAwardWinner[]> {
  if (!isUuid(groupId)) {
    return [];
  }

  const { data, error } = await supabase.rpc('group_season_awards', {
    target_group_id: groupId,
    season_start: season.startIso,
    season_end: season.endIso,
  });

  if (error || !Array.isArray(data)) {
    return [];
  }

  const awards: SeasonAwardWinner[] = [];
  for (const row of data) {
    if (!isValidAwardKey(row.award_key)) {
      continue;
    }
    awards.push({
      awardKey: row.award_key,
      winner: {
        userId: row.winner_user_id,
        username: row.winner_username,
        displayName: row.winner_display_name,
        avatarUrl: row.winner_avatar_url,
        avatarColor: row.winner_avatar_color,
      },
      metricValue: Number(row.metric_value),
      sampleCount: row.sample_count,
    });
  }

  return awards;
}

function normalizeRefTimeIso(refTime?: Date | string | null): string | undefined {
  if (!refTime) {
    return undefined;
  }
  if (refTime instanceof Date) {
    return Number.isNaN(refTime.getTime()) ? undefined : refTime.toISOString();
  }
  const trimmed = refTime.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Loads the signed-in user's personal retrospective for the requested period (America/Sao_Paulo bounds).
 */
export async function getPersonalRetrospective(
  supabase: SupabaseClient<Database>,
  period: RetroPeriod,
  refTime?: Date | string | null,
): Promise<PersonalRetrospectiveData | null> {
  const refIso = normalizeRefTimeIso(refTime);
  const { data, error } = await supabase.rpc('personal_retrospective', {
    period_key: period,
    ...(refIso ? { ref_time: refIso } : {}),
  });

  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    return null;
  }

  return {
    period: parseRetroPeriod(row.normalized_period),
    periodStart: row.period_start,
    periodEnd: row.period_end,
    reviewCount: row.review_count ?? 0,
    averageScore: num(row.average_score),
    bestAlbum: parseAlbumHighlight(row.best_album),
    worstAlbum: parseAlbumHighlight(row.worst_album),
    distribution: parseDistribution(row.score_distribution),
    topGenres: parseTopGenres(row.top_genres),
    topMatch: parseTopMatch(row.top_match),
  };
}

/**
 * Loads a group's retrospective for the requested period (members only, blind-safe).
 * Returns null if the caller is not a member of the group.
 */
export async function getGroupRetrospective(
  supabase: SupabaseClient<Database>,
  groupId: string,
  period: RetroPeriod,
  refTime?: Date | string | null,
): Promise<GroupRetrospectiveData | null> {
  if (!isUuid(groupId)) {
    return null;
  }

  const refIso = normalizeRefTimeIso(refTime);
  const { data, error } = await supabase.rpc('group_retrospective', {
    target_group_id: groupId,
    period_key: period,
    ...(refIso ? { ref_time: refIso } : {}),
  });

  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    return null;
  }

  return {
    period: parseRetroPeriod(row.normalized_period),
    periodStart: row.period_start,
    periodEnd: row.period_end,
    reviewCount: row.review_count ?? 0,
    averageScore: num(row.average_score),
    bestAlbum: parseAlbumHighlight(row.best_album),
    worstAlbum: parseAlbumHighlight(row.worst_album),
    distribution: parseDistribution(row.score_distribution),
    topGenres: parseTopGenres(row.top_genres),
    mostActiveMember: parseActiveMember(row.most_active_member),
    roundResults: parseRoundResults(row.round_results),
    polemica: parsePolemicaJson(row.polemica),
  };
}

export interface RetroWallItem {
  albumId: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  score: number;
  createdAt: string;
}

const RETRO_WALL_PAGE_SIZE = 1000;

/**
 * Loads the viewer's own rated albums for the period ([bounds.start, bounds.end)), ordered from
 * highest score to lowest with the same tie-breakers as `personal_retrospective.best_album`
 * (most recent `created_at` desc, album `title` asc, `album_id` asc).
 */
export async function getRetrospectiveWall(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  bounds: Pick<RetroPeriodBounds, 'start' | 'end'>,
  limit?: number | null,
): Promise<RetroWallItem[]> {
  if (!isUuid(viewerId)) {
    return [];
  }

  const normalizedLimit =
    typeof limit === 'number' && Number.isFinite(limit) && limit > 0 ? Math.trunc(limit) : null;

  const startIso = bounds.start ? bounds.start.toISOString() : null;
  const endIso = bounds.end ? bounds.end.toISOString() : null;

  const items: RetroWallItem[] = [];
  for (let offset = 0; ; offset += RETRO_WALL_PAGE_SIZE) {
    let query = supabase
      .from('reviews')
      .select(
        'album_id, score, created_at, album:albums!reviews_album_id_fkey(id, title, artist, cover_url)',
      )
      .eq('user_id', viewerId);

    if (startIso) {
      query = query.gte('created_at', startIso);
    }
    if (endIso) {
      query = query.lt('created_at', endIso);
    }

    const { data, error } = await query
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .order('album_id', { ascending: true })
      .range(offset, offset + RETRO_WALL_PAGE_SIZE - 1);

    if (error || !data || data.length === 0) {
      break;
    }

    for (const row of data) {
      if (!row.album) {
        continue;
      }
      items.push({
        albumId: row.album.id,
        title: row.album.title,
        artist: row.album.artist,
        coverUrl: row.album.cover_url,
        score: Number(row.score),
        createdAt: row.created_at,
      });
    }

    if (data.length < RETRO_WALL_PAGE_SIZE) {
      break;
    }

    // If a finite limit was requested and the last row of this page already has a strictly lower
    // (score, created_at) pair than the row at `normalizedLimit - 1`, later pages cannot alter
    // the top `normalizedLimit` items even after title tie-breaking.
    if (normalizedLimit !== null && items.length >= normalizedLimit) {
      const boundaryRow = data[normalizedLimit - 1];
      const lastRow = data[data.length - 1];
      if (
        offset === 0 &&
        boundaryRow &&
        lastRow &&
        (Number(lastRow.score) < Number(boundaryRow.score) ||
          lastRow.created_at < boundaryRow.created_at)
      ) {
        break;
      }
    }
  }

  items.sort(compareRetroWallItems);
  return normalizedLimit !== null ? items.slice(0, normalizedLimit) : items;
}

/**
 * Request-memoized personal retrospective loader shared between `page.tsx` and `@rail/retrospectiva`.
 */
export const getCachedPersonalRetrospective = cache(
  (
    supabase: SupabaseClient<Database>,
    period: RetroPeriod,
    refTimeIso: string | null,
  ): Promise<PersonalRetrospectiveData | null> =>
    getPersonalRetrospective(supabase, period, refTimeIso),
);

/**
 * Request-memoized group retrospective loader shared between `page.tsx` and `@rail/grupos/[id]/retrospectiva`.
 */
export const getCachedGroupRetrospective = cache(
  (
    supabase: SupabaseClient<Database>,
    groupId: string,
    period: RetroPeriod,
    refTimeIso: string | null,
  ): Promise<GroupRetrospectiveData | null> =>
    getGroupRetrospective(supabase, groupId, period, refTimeIso),
);

/**
 * Request-memoized personal wall loader.
 */
export const getCachedRetrospectiveWall = cache(
  (
    supabase: SupabaseClient<Database>,
    viewerId: string,
    startIso: string | null,
    endIso: string | null,
    limit: number | null,
  ): Promise<RetroWallItem[]> =>
    getRetrospectiveWall(
      supabase,
      viewerId,
      {
        start: startIso ? new Date(startIso) : null,
        end: endIso ? new Date(endIso) : null,
      },
      limit,
    ),
);

/**
 * Loads a single review for shareable card generation using the caller's session client.
 * Because public.reviews RLS enforces review_visible_to(), hidden blind-round reviews return null.
 */
export async function getVisibleReviewForCard(
  supabase: SupabaseClient<Database>,
  reviewId: string,
): Promise<ReviewCardData | null> {
  if (!isUuid(reviewId)) {
    return null;
  }

  const { data, error } = await supabase
    .from('reviews')
    .select(
      'id, user_id, score, body, created_at, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url), author:profiles!reviews_user_id_fkey(id, username, display_name, avatar_color), favorite_track:tracks!reviews_favorite_track_same_album_fkey(title), review_tags(tag)',
    )
    .eq('id', reviewId)
    .maybeSingle();

  if (error || !data || !data.album || !data.author || !data.author.username) {
    return null;
  }

  const tags = Array.isArray(data.review_tags) ? data.review_tags.map((t) => t.tag).sort() : [];

  return {
    reviewId: data.id,
    userId: data.user_id,
    score: Number(data.score),
    body: data.body,
    createdAt: data.created_at,
    favoriteTrackTitle: data.favorite_track?.title ?? null,
    tags,
    album: {
      id: data.album.id,
      title: data.album.title,
      artist: data.album.artist,
      year: resolveAlbumYear(data.album),
      coverUrl: data.album.cover_url,
    },
    author: {
      id: data.author.id,
      username: data.author.username,
      displayName: data.author.display_name,
      avatarColor: data.author.avatar_color,
    },
  };
}
