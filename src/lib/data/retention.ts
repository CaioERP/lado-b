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
import type { Database, Json } from '@/lib/supabase/database.types';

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

function isRecord(value: Json | null | undefined): value is Record<string, Json | undefined> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseNumber(value: Json | number | null | undefined): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseString(value: Json | null | undefined): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function parseAlbumHighlight(raw: Json | null | undefined): RetroAlbumHighlight | null {
  if (!isRecord(raw)) {
    return null;
  }
  const albumId = parseString(raw.album_id);
  const title = parseString(raw.title);
  const artist = parseString(raw.artist);
  const score = parseNumber(raw.score);
  if (!albumId || !title || !artist || score === null) {
    return null;
  }
  return {
    albumId,
    title,
    artist,
    year: parseNumber(raw.year),
    coverUrl: parseString(raw.cover_url),
    score,
    ratingCount: parseNumber(raw.rating_count),
  };
}

function parseDistribution(raw: Json | null | undefined): ScoreDistributionSummary {
  const inputs: ScoreCountInput[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!isRecord(entry)) {
        continue;
      }
      const score = parseNumber(entry.score);
      const count = parseNumber(entry.count);
      if (score !== null && count !== null) {
        inputs.push({ score, count });
      }
    }
  }
  return buildScoreDistribution(inputs);
}

function parseTopGenres(raw: Json | null | undefined): RetroGenreItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: RetroGenreItem[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const genreId = parseString(entry.genre_id);
    const slug = parseString(entry.slug);
    const name = parseString(entry.name);
    const albumCount = parseNumber(entry.album_count);
    const avgScore = parseNumber(entry.avg_score);
    if (!genreId || !slug || !name || albumCount === null || avgScore === null) {
      continue;
    }
    items.push({ genreId, slug, name, albumCount, avgScore });
  }
  return items;
}

function parseTopMatch(raw: Json | null | undefined): RetroTopMatch | null {
  if (!isRecord(raw)) {
    return null;
  }
  const userId = parseString(raw.user_id);
  const username = parseString(raw.username);
  const displayName = parseString(raw.display_name);
  const finalMatch = parseNumber(raw.final_match);
  const commonCount = parseNumber(raw.common_count);
  const sharedInPeriod = parseNumber(raw.shared_in_period);
  if (
    !userId ||
    !username ||
    !displayName ||
    finalMatch === null ||
    commonCount === null ||
    sharedInPeriod === null
  ) {
    return null;
  }
  return {
    userId,
    username,
    displayName,
    avatarUrl: parseString(raw.avatar_url),
    avatarColor: parseString(raw.avatar_color) ?? '#B9A6FF',
    finalMatch,
    commonCount,
    sharedInPeriod,
  };
}

function parseActiveMember(raw: Json | null | undefined): RetroActiveMember | null {
  if (!isRecord(raw)) {
    return null;
  }
  const userId = parseString(raw.user_id);
  const username = parseString(raw.username);
  const displayName = parseString(raw.display_name);
  const reviewCount = parseNumber(raw.review_count);
  const avgScore = parseNumber(raw.avg_score);
  if (!userId || !username || !displayName || reviewCount === null || avgScore === null) {
    return null;
  }
  return {
    userId,
    username,
    displayName,
    avatarUrl: parseString(raw.avatar_url),
    avatarColor: parseString(raw.avatar_color) ?? '#B9A6FF',
    reviewCount,
    avgScore,
  };
}

function parseRoundResults(raw: Json | null | undefined): RetroRoundResult[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: RetroRoundResult[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      continue;
    }
    const roundId = parseString(entry.round_id);
    const number = parseNumber(entry.number);
    const albumId = parseString(entry.album_id);
    const title = parseString(entry.title);
    const artist = parseString(entry.artist);
    const closesAt = parseString(entry.closes_at);
    const ratingCount = parseNumber(entry.rating_count);
    if (
      !roundId ||
      number === null ||
      !albumId ||
      !title ||
      !artist ||
      !closesAt ||
      ratingCount === null
    ) {
      continue;
    }
    items.push({
      roundId,
      number,
      albumId,
      title,
      artist,
      coverUrl: parseString(entry.cover_url),
      pickerDisplayName: parseString(entry.picker_display_name),
      closesAt,
      averageScore: parseNumber(entry.average_score),
      ratingCount,
    });
  }
  return items;
}

function parsePolemicaJson(raw: Json | null | undefined): PolemicaData | null {
  if (!isRecord(raw)) {
    return null;
  }
  const albumId = parseString(raw.album_id);
  const albumTitle = parseString(raw.album_title);
  const albumArtist = parseString(raw.album_artist);
  const ratingCount = parseNumber(raw.rating_count);
  const stdDev = parseNumber(raw.stddev);
  const meanScore = parseNumber(raw.mean_score);
  const minScore = parseNumber(raw.min_score);
  const maxScore = parseNumber(raw.max_score);
  const spread = parseNumber(raw.spread);
  const minUserId = parseString(raw.min_user_id);
  const minUsername = parseString(raw.min_username);
  const minDisplayName = parseString(raw.min_display_name);
  const maxUserId = parseString(raw.max_user_id);
  const maxUsername = parseString(raw.max_username);
  const maxDisplayName = parseString(raw.max_display_name);

  if (
    !albumId ||
    !albumTitle ||
    !albumArtist ||
    ratingCount === null ||
    stdDev === null ||
    meanScore === null ||
    minScore === null ||
    maxScore === null ||
    spread === null ||
    !minUserId ||
    !minUsername ||
    !minDisplayName ||
    !maxUserId ||
    !maxUsername ||
    !maxDisplayName
  ) {
    return null;
  }

  return {
    albumId,
    albumTitle,
    albumArtist,
    albumYear: parseNumber(raw.album_year),
    albumCoverUrl: parseString(raw.album_cover_url),
    ratingCount,
    stdDev,
    meanScore,
    minScore,
    maxScore,
    spread,
    minRater: {
      userId: minUserId,
      username: minUsername,
      displayName: minDisplayName,
    },
    maxRater: {
      userId: maxUserId,
      username: maxUsername,
      displayName: maxDisplayName,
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
    averageScore: parseNumber(row.average_score),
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
    averageScore: parseNumber(row.average_score),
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
