import type { AlbumPageData, AlbumReviewItem } from '@/lib/data/albums';
import type { ViewerGroupAlbumOption } from '@/lib/data/groups';
import type { OpenAlbumRoundLink } from '@/lib/data/rounds';
import { resolveAlbumYear } from '@/lib/domain/album';
import { canManageGroup } from '@/lib/domain/group';
import {
  computeGroupScore,
  MIN_GROUP_SCORE_MEMBERS,
  toGroupScoreSummary,
  type GroupScoreSummary,
} from '@/lib/domain/group-score';
import {
  buildAlbumGroupComparisonFromReviews,
  type AlbumGroupComparisonData,
  type AlbumGroupRatingItem,
} from '@/lib/domain/match';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';
import type { ReviewQuickTag } from '@/lib/domain/review';
import { canSeeRoundScores } from '@/lib/domain/round-status';
import { formatAverageScore } from '@/lib/domain/score';
import { classifyScoreSpread, type ScoreSpread } from '@/lib/domain/score-spread';
import { emptyReactionSummaries, type ReviewSocialData } from '@/lib/domain/social';
import { buildStreamingLinks, type StreamingLinks } from '@/lib/domain/streaming';
import { matchTrackForHint, parseTrackHintParams } from '@/lib/domain/track-match';
import { deriveViewerFavoriteTrack } from '@/lib/domain/track-rating';
import { intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface GateRaterAvatar {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export interface AlbumComparison {
  comparisonGroups: ViewerGroupAlbumOption[];
  selectedGroup: ViewerGroupAlbumOption | null;
  groupComparison: AlbumGroupComparisonData | null;
  selectedOpenRound: OpenAlbumRoundLink | null;
  isSelectedGroupBlind: boolean;
  showGroupSection: boolean;
}

/**
 * Resolves comparable groups, selected group (`?grupo=`), derived group comparison,
 * and blind-round visibility using the shared `canSeeRoundScores` rule in `round-status.ts`.
 */
export function resolveAlbumComparison(input: {
  pageData: AlbumPageData;
  viewerGroups: ViewerGroupAlbumOption[];
  openRounds: OpenAlbumRoundLink[];
  requestedGroupId: string;
  locale: Locale;
}): AlbumComparison {
  const { pageData, viewerGroups, openRounds, requestedGroupId, locale } = input;
  const allVisibleReviews = pageData.viewerReview
    ? [pageData.viewerReview, ...pageData.otherReviews]
    : pageData.otherReviews;
  const reviewerIdSet = new Set<string>(allVisibleReviews.map((rev) => rev.userId));

  // Show group comparison for viewer groups that either contain this album or have members who rated it.
  const comparisonGroups = [...viewerGroups]
    .filter(
      (group) => group.hasAlbum || group.memberIds.some((memberId) => reviewerIdSet.has(memberId)),
    )
    .sort((a, b) => {
      if (a.hasAlbum !== b.hasAlbum) {
        return a.hasAlbum ? -1 : 1;
      }
      return a.name.localeCompare(b.name, intlLocale(locale));
    });

  const selectedGroup =
    comparisonGroups.find((group) => group.id === requestedGroupId) ?? comparisonGroups[0] ?? null;

  const groupComparison = selectedGroup
    ? buildAlbumGroupComparisonFromReviews(
        selectedGroup.id,
        selectedGroup.memberIds,
        selectedGroup.memberCount,
        allVisibleReviews,
      )
    : null;

  const selectedOpenRound = selectedGroup
    ? (openRounds.find((round) => round.groupId === selectedGroup.id) ?? null)
    : null;

  // Shared blind-round rule from round-status.ts (`canSeeRoundScores`): an open round for
  // this album stays blind until the viewer has reviewed, regardless of any ratings visible elsewhere.
  const isSelectedGroupBlind =
    selectedOpenRound !== null && !canSeeRoundScores('open', pageData.viewerReview !== null);

  const showGroupSection = Boolean(selectedGroup && groupComparison && !isSelectedGroupBlind);

  return {
    comparisonGroups,
    selectedGroup,
    groupComparison,
    selectedOpenRound,
    isSelectedGroupBlind,
    showGroupSection,
  };
}

export interface TrackHighlight {
  highlightTrackId: string | null;
  deezerIdBackfill: { trackId: string; deezerTrackId: number } | null;
}

/**
 * Resolves optional song-search landing hint (`?faixa=<deezerTrackId|uuid>&t=<title>&d=<durationS>`)
 * and returns a lazy `deezer_id` backfill descriptor when matched by hint against an unlinked track.
 */
export function resolveTrackHighlight(
  tracks: AlbumPageData['tracks'],
  query: { faixa: string; t: string; d: string },
): TrackHighlight {
  const rawFaixaParam = query.faixa.trim();
  if (
    rawFaixaParam &&
    UUID_REGEX.test(rawFaixaParam) &&
    tracks.some((tr) => tr.id === rawFaixaParam)
  ) {
    return { highlightTrackId: rawFaixaParam, deezerIdBackfill: null };
  }

  const trackHint = parseTrackHintParams({
    faixa: rawFaixaParam,
    t: query.t,
    d: query.d,
  });
  if (!trackHint) {
    return { highlightTrackId: null, deezerIdBackfill: null };
  }

  const matchedId = matchTrackForHint(
    tracks.map((tr) => ({
      id: tr.id,
      deezerId: tr.deezer_id,
      title: tr.title,
      durationS: tr.duration_s,
    })),
    trackHint,
  );
  if (!matchedId) {
    return { highlightTrackId: null, deezerIdBackfill: null };
  }

  let deezerIdBackfill: { trackId: string; deezerTrackId: number } | null = null;
  if (trackHint.deezerTrackId !== null) {
    const matchedTrack = tracks.find((tr) => tr.id === matchedId);
    if (matchedTrack && matchedTrack.deezer_id === null) {
      deezerIdBackfill = {
        trackId: matchedTrack.id,
        deezerTrackId: trackHint.deezerTrackId,
      };
    }
  }

  return { highlightTrackId: matchedId, deezerIdBackfill };
}

export interface AlbumReviewRowData {
  reviewId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  body: string | null;
  favoriteTrackTitle: string | null;
  tags: readonly ReviewQuickTag[];
  createdAt: string;
  isViewer: boolean;
  tone: 'mine' | 'contraponto' | 'other';
  social: ReviewSocialData | null;
}

export interface AlbumViewExtras {
  groupSocialByReviewId: Record<string, ReviewSocialData>;
  resolvedMentions: ResolvedReviewMentions;
  artistDeezerId: number | null;
}

export interface AlbumView {
  pageData: AlbumPageData;
  viewerGroups: ViewerGroupAlbumOption[];
  openRounds: OpenAlbumRoundLink[];
  comparison: AlbumComparison;
  canModerateSelectedGroup: boolean;
  groupRows: AlbumReviewRowData[];
  otherRows: AlbumReviewRowData[];
  groupStdDevText: string | null;
  groupScoreSummary: GroupScoreSummary | null;
  missingGroupScoreHint: string | null;
  streaming: StreamingLinks;
  derivedFavoriteTrack: ReturnType<typeof deriveViewerFavoriteTrack>;
  highlightTrackId: string | null;
  hasVisibleOtherRatings: boolean;
  gateRaters: GateRaterAvatar[];
  gateRatedCount: number;
  headerMetaLine: string;
  globalAverageInlineLabel: string | null;
  artistDeezerId: number | null;
  resolvedMentions: ResolvedReviewMentions;
}

const ALBUM_SPREAD_KEYS: Record<ScoreSpread, 'stdDevClose' | 'stdDevVaried' | 'stdDevSplit'> = {
  similar: 'stdDevClose',
  mixed: 'stdDevVaried',
  divided: 'stdDevSplit',
};

function normalizeGroupReviewRow(
  review: AlbumGroupRatingItem,
  viewerId: string,
  socialByReviewId: Record<string, ReviewSocialData>,
): AlbumReviewRowData {
  const isViewer = review.userId === viewerId;
  return {
    reviewId: review.reviewId,
    userId: review.userId,
    username: review.username,
    displayName: review.displayName,
    avatarUrl: review.avatarUrl,
    avatarColor: review.avatarColor,
    score: review.score,
    body: review.body,
    favoriteTrackTitle: review.favoriteTrackTitle,
    tags: review.tags,
    createdAt: review.createdAt,
    isViewer,
    tone: isViewer ? 'mine' : 'contraponto',
    social: socialByReviewId[review.reviewId] ?? {
      reactions: emptyReactionSummaries(),
      comments: [],
    },
  };
}

function normalizeOtherReviewRow(review: AlbumReviewItem, viewerId: string): AlbumReviewRowData {
  const isViewer = review.userId === viewerId;
  return {
    reviewId: review.id,
    userId: review.userId,
    username: review.author.username,
    displayName: review.author.displayName,
    avatarUrl: review.author.avatarUrl,
    avatarColor: review.author.avatarColor,
    score: review.score,
    body: review.body,
    favoriteTrackTitle: review.favoriteTrackTitle,
    tags: review.tags,
    createdAt: review.createdAt,
    isViewer,
    tone: isViewer ? 'mine' : 'other',
    social: null,
  };
}

/**
 * Builds the pure presentation view for the album page from loaded data, comparison state,
 * track highlight resolution, and async extras (social, mentions, artist Deezer id).
 */
export function buildAlbumView(input: {
  pageData: AlbumPageData;
  viewerGroups: ViewerGroupAlbumOption[];
  openRounds: OpenAlbumRoundLink[];
  comparison: AlbumComparison;
  highlight: TrackHighlight;
  extras: AlbumViewExtras;
  viewerId: string;
  locale: Locale;
}): AlbumView {
  const { pageData, viewerGroups, openRounds, comparison, highlight, extras, viewerId, locale } =
    input;
  const t = getTranslator(locale, 'album');
  const { album, tracks, trackRatings, genres, stats, viewerReview, otherReviews } = pageData;
  const { selectedGroup, groupComparison, showGroupSection } = comparison;

  const canModerateSelectedGroup = selectedGroup ? canManageGroup(selectedGroup.viewerRole) : false;

  const groupRows =
    showGroupSection && groupComparison
      ? groupComparison.ratings.map((item) =>
          normalizeGroupReviewRow(item, viewerId, extras.groupSocialByReviewId),
        )
      : [];

  const groupMemberIdsInComparison = new Set(
    showGroupSection ? (groupComparison?.ratings ?? []).map((item) => item.userId) : [],
  );
  const otherReviewsSectionItems = showGroupSection
    ? otherReviews.filter((review) => !groupMemberIdsInComparison.has(review.userId))
    : viewerReview
      ? [viewerReview, ...otherReviews]
      : otherReviews;
  const otherRows = otherReviewsSectionItems.map((review) =>
    normalizeOtherReviewRow(review, viewerId),
  );

  const spread = groupComparison
    ? classifyScoreSpread(groupComparison.stdDev, groupComparison.ratingCount)
    : null;
  const groupStdDevText = spread ? t(ALBUM_SPREAD_KEYS[spread]) : null;

  const groupScore =
    selectedGroup && groupComparison
      ? computeGroupScore(selectedGroup.memberIds, groupComparison.ratings)
      : null;
  const groupScoreSummary = groupScore ? toGroupScoreSummary(groupScore) : null;
  const missingGroupScoreHint =
    groupScore &&
    !groupScore.isComplete &&
    groupScore.memberCount >= MIN_GROUP_SCORE_MEMBERS &&
    groupScore.missingCount > 0
      ? t('missingForGroupScore', { count: groupScore.missingCount })
      : null;

  const streaming = buildStreamingLinks({
    title: album.title,
    artist: album.artist,
    deezerUrl: album.deezer_url,
  });

  const viewerTrackScores: Record<string, number | null> = {};
  for (const [trackId, summary] of Object.entries(trackRatings)) {
    viewerTrackScores[trackId] = summary.viewerScore;
  }
  const derivedFavoriteTrack = deriveViewerFavoriteTrack(
    tracks.map((tr) => ({
      id: tr.id,
      title: tr.title,
      discNumber: tr.disc_number,
      position: tr.position,
    })),
    viewerTrackScores,
  );

  const hasVisibleOtherRatings =
    !viewerReview &&
    (stats.reviewCount > 0 ||
      (groupComparison !== null && groupComparison.ratingCount > 0) ||
      otherReviews.length > 0);

  const gateRaters: GateRaterAvatar[] =
    showGroupSection && groupComparison && groupComparison.ratings.length > 0
      ? groupComparison.ratings.map((item) => ({
          id: item.userId,
          displayName: item.displayName,
          avatarUrl: item.avatarUrl,
          avatarColor: item.avatarColor,
        }))
      : otherReviews.map((review) => ({
          id: review.author.id,
          displayName: review.author.displayName,
          avatarUrl: review.author.avatarUrl,
          avatarColor: review.author.avatarColor,
        }));

  const gateRatedCount =
    showGroupSection && groupComparison && groupComparison.ratingCount > 0
      ? groupComparison.ratingCount
      : Math.max(stats.reviewCount, otherReviews.length);

  const displayYear = resolveAlbumYear(album);
  const displayTrackCount = tracks.length > 0 ? tracks.length : album.track_count;
  const trackCountLabel = t('trackCount', { count: displayTrackCount });
  const primaryGenre = genres[0]?.name ?? null;
  const headerMetaLine = [displayYear ? String(displayYear) : null, trackCountLabel, primaryGenre]
    .filter(Boolean)
    .join(' · ');

  const formattedGlobalAvg =
    stats.averageScore !== null && stats.reviewCount > 0
      ? formatAverageScore(stats.averageScore)
      : null;
  const globalAverageInlineLabel =
    formattedGlobalAvg !== null
      ? t('globalAverageInline', { score: formattedGlobalAvg, count: stats.reviewCount })
      : null;

  return {
    pageData,
    viewerGroups,
    openRounds,
    comparison,
    canModerateSelectedGroup,
    groupRows,
    otherRows,
    groupStdDevText,
    groupScoreSummary,
    missingGroupScoreHint,
    streaming,
    derivedFavoriteTrack,
    highlightTrackId: highlight.highlightTrackId,
    hasVisibleOtherRatings,
    gateRaters,
    gateRatedCount,
    headerMetaLine,
    globalAverageInlineLabel,
    artistDeezerId: extras.artistDeezerId,
    resolvedMentions: extras.resolvedMentions,
  };
}
