import type { AlbumReviewItem } from '@/lib/data/albums';
import type { ReviewQuickTag } from '@/lib/domain/review';
import { formatDecimal, formatScore, isValidScore, MAX_SCORE, MIN_SCORE } from '@/lib/domain/score';
import { classifyScoreSpread, type ScoreSpread } from '@/lib/domain/score-spread';
import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export type MatchConfidence = 'preliminar' | 'confiavel' | 'solido';
export type HomeFeedTab = 'tudo' | 'grupos' | 'seguindo';

export const MATCH_MIN_COMMON_ALBUMS = 3;
export const MATCH_MIN_REVIEWS_FOR_GENRE = 3;

export type MatchPhraseKey =
  | 'phraseAlmostSameNone'
  | 'phraseAlmostSameSmallClash'
  | 'phraseAlmostSameBigClash'
  | 'phraseSimilarNone'
  | 'phraseSimilarSmallClash'
  | 'phraseSimilarBigClash'
  | 'phraseDifferentNone'
  | 'phraseDifferentSmallClash'
  | 'phraseDifferentBigClash'
  | 'phraseVeryDifferentNone'
  | 'phraseVeryDifferentSmallClash'
  | 'phraseVeryDifferentBigClash';

/**
 * Picks a single localized summary sentence key from the rounded match score and the biggest
 * clash (`absDiff`), returning `null` when no final match is available yet.
 */
export function getMatchPhraseKey(
  finalMatch: number | null,
  maxClash: number | null | undefined,
): MatchPhraseKey | null {
  if (finalMatch === null || !Number.isFinite(finalMatch)) {
    return null;
  }

  const rounded = Math.round(Math.min(100, Math.max(0, finalMatch)));
  const clashTier: 'BigClash' | 'SmallClash' | 'None' =
    maxClash !== null && maxClash !== undefined && Number.isFinite(maxClash)
      ? maxClash >= 2.5
        ? 'BigClash'
        : maxClash >= 1.5
          ? 'SmallClash'
          : 'None'
      : 'None';

  if (rounded >= 85) {
    return `phraseAlmostSame${clashTier}`;
  }
  if (rounded >= 70) {
    return `phraseSimilar${clashTier}`;
  }
  if (rounded >= 50) {
    return `phraseDifferent${clashTier}`;
  }
  return `phraseVeryDifferent${clashTier}`;
}

export interface MatchHighlightCandidate {
  albumId: string;
  title: string;
  scoreU: number;
  scoreV: number;
  absDiff: number;
}

export type MatchHighlightResult<T extends MatchHighlightCandidate> =
  | {
      kind: 'clash';
      item: T;
      agreements: T[];
      clashes: T[];
    }
  | {
      kind: 'shared';
      item: T;
      agreements: T[];
      clashes: T[];
    }
  | {
      kind: null;
      item: null;
      agreements: T[];
      clashes: T[];
    };

export function excludeClashes<T extends { albumId: string }>(
  agreements: readonly T[],
  clashes: readonly T[],
): T[] {
  const clashIds = new Set(clashes.map((item) => item.albumId));
  return agreements.filter((item) => !clashIds.has(item.albumId));
}

/**
 * Chooses the hero album for an unlocked match: the first clash if any exist, otherwise the
 * mutually loved agreement (both >= 8) with highest combined score (tie-breakers: smallest
 * difference, then title). Removes the highlighted album from the returned list so it never
 * renders twice. The database may list one album as both (agreement discounts each person's average),
 * so albums already shown as clashes are dropped from the agreements.
 */
export function pickMatchHighlight<T extends MatchHighlightCandidate>(
  agreements: readonly T[],
  clashes: readonly T[],
  locale: Locale = DEFAULT_LOCALE,
): MatchHighlightResult<T> {
  if (clashes.length > 0) {
    const [first, ...rest] = clashes;
    return {
      kind: 'clash',
      item: first!,
      agreements: excludeClashes(agreements, clashes),
      clashes: rest,
    };
  }

  const loved = agreements.filter((item) => item.scoreU >= 8 && item.scoreV >= 8);
  if (loved.length === 0) {
    return {
      kind: null,
      item: null,
      agreements: [...agreements],
      clashes: [],
    };
  }

  const collatorLocale = intlLocale(locale);
  const sorted = [...loved].sort((a, b) => {
    const sumDiff = b.scoreU + b.scoreV - (a.scoreU + a.scoreV);
    if (sumDiff !== 0) {
      return sumDiff;
    }
    const gapDiff = a.absDiff - b.absDiff;
    if (gapDiff !== 0) {
      return gapDiff;
    }
    return a.title.localeCompare(b.title, collatorLocale);
  });

  const chosen = sorted[0]!;
  return {
    kind: 'shared',
    item: chosen,
    agreements: agreements.filter((item) => item.albumId !== chosen.albumId),
    clashes: [],
  };
}

export interface MatchGenreCandidate {
  affinityU: number;
  affinityV: number;
}

export interface SplitMatchGenresResult<TCommon, TDivergent> {
  both: TCommon[];
  moreYou: TDivergent[];
  moreOther: TDivergent[];
}

/**
 * Splits match genres into three tag rows: shared favorites ("Os dois gostam"), genres the viewer
 * favors ("Mais você"), and genres the other person favors ("Mais {nome}").
 */
export function splitMatchGenres<TCommon, TDivergent extends MatchGenreCandidate>(
  commonGenres: readonly TCommon[],
  divergentGenres: readonly TDivergent[],
): SplitMatchGenresResult<TCommon, TDivergent> {
  const moreYou: TDivergent[] = [];
  const moreOther: TDivergent[] = [];

  for (const genre of divergentGenres) {
    if (genre.affinityU > genre.affinityV) {
      moreYou.push(genre);
    } else if (genre.affinityV > genre.affinityU) {
      moreOther.push(genre);
    }
  }

  return {
    both: [...commonGenres],
    moreYou,
    moreOther,
  };
}

export type SuggestionTone = 'loved' | 'liked';

/**
 * Returns "loved" ("amou") only when every suggested album was rated 9 or higher;
 * otherwise returns "liked" ("gostou").
 */
export function getSuggestionTone(scores: readonly number[]): SuggestionTone {
  if (scores.length > 0 && scores.every((score) => Number.isFinite(score) && score >= 9)) {
    return 'loved';
  }
  return 'liked';
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMatchConfidence(raw: string | null | undefined): MatchConfidence | null {
  if (raw === 'preliminar' || raw === 'confiavel' || raw === 'solido') {
    return raw;
  }
  return null;
}

export function formatConfidenceLabel(
  confidence: MatchConfidence,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'match');
  switch (confidence) {
    case 'preliminar':
      return t('confidencePreliminar');
    case 'confiavel':
      return t('confidenceConfiavel');
    case 'solido':
      return t('confidenceSolido');
  }
}

export function formatCommonAlbumsCount(count: number, locale: Locale = DEFAULT_LOCALE): string {
  const safe = Math.max(0, Math.trunc(count));
  const t = getTranslator(locale, 'match');
  return t('commonAlbumsCount', { count: safe });
}

/**
 * Formats a 0..100 match or genre-affinity value as an integer percentage (e.g. "84%"),
 * or "–" when unavailable.
 */
export function formatMatchPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '–';
  }
  const clamped = Math.min(100, Math.max(0, value));
  return `${Math.round(clamped)}%`;
}

export function formatMatchAriaLabel(
  value: number | null,
  mode: 'match' | 'genre' = 'match',
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'match');
  if (value === null || !Number.isFinite(value)) {
    return mode === 'genre' ? t('noGenreAffinityAria') : t('noMatchAria');
  }
  const rounded = Math.round(Math.min(100, Math.max(0, value)));
  return mode === 'genre'
    ? t('genreAffinityPercentAria', { pct: rounded })
    : t('matchPercentAria', { pct: rounded });
}

/**
 * Formats the mean absolute rating difference in localized prose:
 * - pt-BR: "diferença média de 0.8 ponto" (< 2 uses singular "ponto"; >= 2 uses plural "pontos").
 * - en: "avg. difference of 0.8 points" (1.0 uses singular "point"; all others use "points").
 */
export function formatMeanAbsDiff(
  value: number | null,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) {
    return null;
  }

  const rounded = Math.round(value * 10) / 10;
  const normalized = rounded === 0 ? 0 : rounded;
  const formatted = formatDecimal(normalized);
  const t = getTranslator(locale, 'match');
  const isSingular = locale === 'en' ? normalized === 1 : normalized < 2;

  return isSingular
    ? t('meanAbsDiffSingular', { diff: formatted })
    : t('meanAbsDiffPlural', { diff: formatted });
}

const MATCH_SPREAD_KEYS: Record<ScoreSpread, 'stdDevSimilar' | 'stdDevMixed' | 'stdDevDivided'> = {
  similar: 'stdDevSimilar',
  mixed: 'stdDevMixed',
  divided: 'stdDevDivided',
};

/**
 * Formats the group score standard deviation in human prose:
 * - < 1.0: "notas parecidas" / "similar scores"
 * - 1.0 .. < 1.8: "notas variadas" / "mixed scores"
 * - >= 1.8: "grupo dividido" / "divided group"
 */
export function formatStdDev(
  value: number | null,
  ratingCount: number,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  const spread = classifyScoreSpread(value, ratingCount);
  if (!spread) {
    return null;
  }

  const t = getTranslator(locale, 'match');
  return t(MATCH_SPREAD_KEYS[spread]);
}

export interface DotPlotInputPoint {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  isViewer: boolean;
}

export interface DotPlotPositionedPoint extends DotPlotInputPoint {
  /** Horizontal position along the 0..10 axis as a percentage (0..100). */
  xPercent: number;
  /** Vertical stack index (0 = closest to the axis) when multiple members share the same score. */
  stackIndex: number;
  /** Total number of dots stacked at this exact score. */
  stackSize: number;
}

export interface DotPlotLayout {
  points: DotPlotPositionedPoint[];
  meanPercent: number | null;
  maxStack: number;
  summaryText: string;
}

/**
 * Converts a 0..10 score into a horizontal percentage along the dot plot axis.
 */
export function scoreToAxisPercent(score: number): number {
  if (!Number.isFinite(score)) {
    return 0;
  }
  const clamped = Math.min(MAX_SCORE, Math.max(MIN_SCORE, score));
  return ((clamped - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * 100;
}

/**
 * Computes deterministic dot-plot coordinates and vertical stacking for colliding scores,
 * plus a localized screen-reader summary.
 */
export function computeDotPlotLayout(
  inputPoints: readonly DotPlotInputPoint[],
  mean: number | null,
  stdDev: number | null = null,
  locale: Locale = DEFAULT_LOCALE,
): DotPlotLayout {
  const validPoints = inputPoints.filter((point) => isValidScore(point.score));
  const collatorLocale = intlLocale(locale);
  const t = getTranslator(locale, 'match');

  // Group by exact 0.5-step score so identical scores stack vertically without overlapping.
  // Viewer dot is placed at stackIndex 0 (closest to the axis) for immediate visibility.
  const groupsByScore = new Map<number, DotPlotInputPoint[]>();
  for (const point of validPoints) {
    const existing = groupsByScore.get(point.score);
    if (existing) {
      existing.push(point);
    } else {
      groupsByScore.set(point.score, [point]);
    }
  }

  const sortedScores = Array.from(groupsByScore.keys()).sort((a, b) => a - b);
  const points: DotPlotPositionedPoint[] = [];
  let maxStack = 0;

  for (const score of sortedScores) {
    const group = groupsByScore.get(score) ?? [];
    group.sort((a, b) => {
      if (a.isViewer !== b.isViewer) {
        return a.isViewer ? -1 : 1;
      }
      return a.displayName.localeCompare(b.displayName, collatorLocale);
    });

    const xPercent = scoreToAxisPercent(score);
    const stackSize = group.length;
    if (stackSize > maxStack) {
      maxStack = stackSize;
    }

    for (let stackIndex = 0; stackIndex < group.length; stackIndex += 1) {
      const point = group[stackIndex]!;
      points.push({
        ...point,
        xPercent,
        stackIndex,
        stackSize,
      });
    }
  }

  const meanPercent = mean !== null && Number.isFinite(mean) ? scoreToAxisPercent(mean) : null;

  let summaryText: string;
  if (points.length === 0) {
    summaryText = t('dotPlotSummaryEmpty');
  } else {
    const sortedByScoreDesc = [...points].sort(
      (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName, collatorLocale),
    );
    const parts = sortedByScoreDesc.map((point) => {
      const formattedScore = formatScore(point.score);
      const label = point.isViewer
        ? t('dotPlotViewerName', { name: point.displayName })
        : point.displayName;
      return `${label}: ${formattedScore}`;
    });

    const headerParts: string[] = [];
    if (mean !== null && Number.isFinite(mean)) {
      headerParts.push(t('dotPlotSummaryMean', { mean: formatDecimal(mean) }));
    }
    const stdText = formatStdDev(stdDev, points.length, locale);
    if (stdText) {
      headerParts.push(stdText);
    }

    const prefix = headerParts.length > 0 ? `${headerParts.join(', ')}. ` : '';
    summaryText = t('dotPlotSummaryScores', { prefix, parts: parts.join('; ') });
  }

  return {
    points,
    meanPercent,
    maxStack,
    summaryText,
  };
}

export function parseHomeFeedTab(raw: string | string[] | undefined): HomeFeedTab {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  if (value === 'grupos' || value === 'seguindo') {
    return value;
  }
  return 'tudo';
}

export interface FeedCursor {
  createdAt: string;
  id: string;
}

export function encodeFeedCursor(cursor: FeedCursor): string {
  return `${cursor.createdAt}|${cursor.id}`;
}

export function decodeFeedCursor(raw: string | string[] | undefined): FeedCursor | null {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (!value) {
    return null;
  }

  const separatorIndex = value.lastIndexOf('|');
  if (separatorIndex <= 0) {
    return null;
  }

  const createdAt = value.slice(0, separatorIndex);
  const id = value.slice(separatorIndex + 1);

  if (!UUID_REGEX.test(id)) {
    return null;
  }

  const parsedDate = Date.parse(createdAt);
  if (Number.isNaN(parsedDate)) {
    return null;
  }

  return { createdAt: new Date(parsedDate).toISOString(), id };
}

export interface GroupableHomeFeedReviewItem {
  kind?: 'review';
  reviewId: string;
  score: number;
  createdAt: string;
  album: { id: string };
  group: { id: string } | null;
}

export interface GroupableHomeFeedTracksItem {
  kind: 'tracks';
  id: string;
  createdAt: string;
  album: { id: string };
  group: { id: string } | null;
  trackCount: number;
  topTrack: { title: string; score: number };
}

export type GroupableHomeFeedItem = GroupableHomeFeedReviewItem | GroupableHomeFeedTracksItem;

export type HomeFeedEntry<
  TReview extends GroupableHomeFeedReviewItem,
  TTracks extends GroupableHomeFeedTracksItem = never,
> =
  | {
      kind: 'single';
      key: string;
      item: TReview;
    }
  | {
      kind: 'group';
      key: string;
      latestCreatedAt: string;
      items: TReview[];
      tracks: TTracks[];
    }
  | {
      kind: 'tracks';
      key: string;
      item: TTracks;
    };

function pickLatestCreatedAt(current: string, candidate: string): string {
  const currentMs = Date.parse(current);
  const candidateMs = Date.parse(candidate);
  if (Number.isFinite(currentMs) && Number.isFinite(candidateMs)) {
    if (candidateMs !== currentMs) {
      return candidateMs > currentMs ? candidate : current;
    }
    return candidate > current ? candidate : current;
  }
  return current;
}

/**
 * Groups home feed items (reviews and track ratings) by album across people, groups and days,
 * placing each album at the position of its first-seen (most recent) item while preserving feed
 * order within each bucket. Singletons (1 review + 0 tracks, or 0 reviews + 1 track item) stay
 * ungrouped as `single` / `tracks`. Operates strictly on already RLS-filtered feed items so
 * nothing hidden is ever exposed.
 */
export function groupHomeFeedItems<T extends GroupableHomeFeedItem>(
  items: readonly T[],
): HomeFeedEntry<
  Extract<T, GroupableHomeFeedReviewItem>,
  Extract<T, GroupableHomeFeedTracksItem>
>[] {
  type TReview = Extract<T, GroupableHomeFeedReviewItem>;
  type TTracks = Extract<T, GroupableHomeFeedTracksItem>;

  const buckets = new Map<
    string,
    { latestCreatedAt: string; reviews: TReview[]; tracks: TTracks[] }
  >();
  const order: string[] = [];

  for (const item of items) {
    const bucketKey = item.album.id;
    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = { latestCreatedAt: item.createdAt, reviews: [], tracks: [] };
      buckets.set(bucketKey, bucket);
      order.push(bucketKey);
    } else {
      bucket.latestCreatedAt = pickLatestCreatedAt(bucket.latestCreatedAt, item.createdAt);
    }

    if (item.kind === 'tracks') {
      bucket.tracks.push(item as TTracks);
    } else {
      bucket.reviews.push(item as TReview);
    }
  }

  const entries: HomeFeedEntry<TReview, TTracks>[] = [];
  for (const bucketKey of order) {
    const bucket = buckets.get(bucketKey)!;
    if (bucket.reviews.length === 1 && bucket.tracks.length === 0) {
      const only = bucket.reviews[0]!;
      entries.push({
        kind: 'single',
        key: `${bucketKey}|${only.reviewId}`,
        item: only,
      });
    } else if (bucket.reviews.length === 0 && bucket.tracks.length === 1) {
      const only = bucket.tracks[0]!;
      entries.push({
        kind: 'tracks',
        key: `tracks|${only.id}`,
        item: only,
      });
    } else {
      entries.push({
        kind: 'group',
        key: bucketKey,
        latestCreatedAt: bucket.latestCreatedAt,
        items: bucket.reviews,
        tracks: bucket.tracks,
      });
    }
  }

  return entries;
}

interface WithAuthor {
  author: { id: string };
}

export interface GroupDetailRow<TReview extends WithAuthor, TTracks extends WithAuthor> {
  key: string;
  author: TReview['author'] | TTracks['author'];
  review: TReview | null;
  tracks: TTracks[];
  latestMs: number;
}

function parseTimeMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * One row per person inside a grouped album entry, most recent first: someone who scored the album
 * and rated tracks appears once, with the tracks attached to the review.
 */
export function buildGroupDetailRows<
  TReview extends GroupableHomeFeedReviewItem & WithAuthor,
  TTracks extends GroupableHomeFeedTracksItem & WithAuthor,
>(items: readonly TReview[], tracks: readonly TTracks[]): GroupDetailRow<TReview, TTracks>[] {
  const tracksByAuthor = new Map<string, TTracks[]>();
  for (const trackItem of tracks) {
    const list = tracksByAuthor.get(trackItem.author.id);
    if (list) {
      list.push(trackItem);
    } else {
      tracksByAuthor.set(trackItem.author.id, [trackItem]);
    }
  }

  const rows: GroupDetailRow<TReview, TTracks>[] = [];
  for (const review of items) {
    const authorTracks = tracksByAuthor.get(review.author.id) ?? [];
    // Each person's tracks belong to a single row.
    tracksByAuthor.delete(review.author.id);
    rows.push({
      key: review.reviewId,
      author: review.author,
      review,
      tracks: authorTracks,
      latestMs: Math.max(
        parseTimeMs(review.createdAt),
        ...authorTracks.map((item) => parseTimeMs(item.createdAt)),
      ),
    });
  }

  for (const authorTracks of tracksByAuthor.values()) {
    const first = authorTracks[0]!;
    rows.push({
      key: `tracks-${first.id}`,
      author: first.author,
      review: null,
      tracks: authorTracks,
      latestMs: Math.max(...authorTracks.map((item) => parseTimeMs(item.createdAt))),
    });
  }

  return rows.sort((a, b) => b.latestMs - a.latestMs);
}

/** Totals for one person's track items, which come split by day. */
export function summarizeTrackItems(
  tracks: readonly Pick<GroupableHomeFeedTracksItem, 'trackCount' | 'topTrack'>[],
): { trackCount: number; topScore: number } {
  return {
    trackCount: tracks.reduce((total, item) => total + item.trackCount, 0),
    topScore: Math.max(...tracks.map((item) => item.topTrack.score)),
  };
}

export interface AlbumGroupRatingItem {
  reviewId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  body: string | null;
  favoriteTrackTitle: string | null;
  tags: ReviewQuickTag[];
  createdAt: string;
}

export interface AlbumGroupComparisonData {
  groupId: string;
  ratings: AlbumGroupRatingItem[];
  mean: number | null;
  stdDev: number | null;
  ratingCount: number;
  memberCount: number;
}

/**
 * Derives an `AlbumGroupComparisonData` directly from already-loaded, RLS-filtered album reviews
 * and the selected group's member list, matching `public.album_group_comparison` without an
 * extra database round-trip.
 */
export function buildAlbumGroupComparisonFromReviews(
  groupId: string,
  memberIds: readonly string[],
  memberCount: number,
  visibleReviews: readonly AlbumReviewItem[],
): AlbumGroupComparisonData {
  const memberIdSet = new Set(memberIds);
  const ratings: AlbumGroupRatingItem[] = [];

  for (const review of visibleReviews) {
    if (!memberIdSet.has(review.userId)) {
      continue;
    }

    ratings.push({
      reviewId: review.id,
      userId: review.userId,
      username: review.author.username,
      displayName: review.author.displayName,
      avatarUrl: review.author.avatarUrl,
      avatarColor: review.author.avatarColor,
      score: review.score,
      body: review.body,
      favoriteTrackTitle: review.favoriteTrackTitle,
      tags: [...review.tags].sort(),
      createdAt: review.createdAt,
    });
  }

  if (ratings.length === 0) {
    return {
      groupId,
      ratings: [],
      mean: null,
      stdDev: null,
      ratingCount: 0,
      memberCount,
    };
  }

  ratings.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    if (Number.isFinite(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });

  const sum = ratings.reduce((acc, item) => acc + item.score, 0);
  const mean = sum / ratings.length;
  const variance =
    ratings.reduce((acc, item) => acc + (item.score - mean) ** 2, 0) / ratings.length;
  const stdDev = Math.sqrt(variance);

  return {
    groupId,
    ratings,
    mean,
    stdDev,
    ratingCount: ratings.length,
    memberCount,
  };
}
