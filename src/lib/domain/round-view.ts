import type { RoundSheetTracks, TrackRow } from '@/lib/data/albums';
import type { RoundPageData, RoundProgressMember } from '@/lib/data/rounds';
import { canManageGroup } from '@/lib/domain/group';
import {
  formatMissingForGroupScore,
  toGroupScoreSummary,
  type GroupScoreSummary,
} from '@/lib/domain/group-score';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';
import type { ReviewQuickTag } from '@/lib/domain/review';
import {
  findNextPickerInRotation,
  formatAllRatedCountdownLabel,
  formatClosedEarlyByLabel,
  formatCloseRoundEarlyConfirmation,
  formatMissingMembersLabel,
  formatRoundClosesLabel,
  formatRoundStatusChip,
  resolveNextRoundNotice,
  type GroupTrackAverage,
  type NextRoundNotice,
} from '@/lib/domain/round';
import { canShareRoundCard } from '@/lib/domain/round-card';
import type { RoundState } from '@/lib/domain/round-status';
import { isRoundControversial } from '@/lib/domain/score-spread';
import {
  emptyReactionSummaries,
  type PolemicaData,
  type ReviewSocialData,
} from '@/lib/domain/social';
import { buildStreamingLinks, type StreamingLinks } from '@/lib/domain/streaming';
import type { GroupFavoriteTrack } from '@/lib/domain/track-rating';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export interface RoundCardRating {
  displayName: string;
  avatarColor: string;
  score: number;
}

export interface RoundCardData {
  roundNumber: number;
  groupName: string;
  album: {
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
  mean: number;
  ratedCount: number;
  memberCount: number;
  ratings: RoundCardRating[];
}

export interface RoundRevealEntry {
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
  social: ReviewSocialData;
}

export interface PendingMemberSummary {
  userId: string;
  displayName: string;
}

export interface RoundViewExtras {
  socialByReviewId: Record<string, ReviewSocialData>;
  roundPolemica: PolemicaData | null;
  resolvedMentions: ResolvedReviewMentions;
  sheetTracks: RoundSheetTracks | null;
}

export const EMPTY_ROUND_VIEW_EXTRAS: RoundViewExtras = {
  socialByReviewId: {},
  roundPolemica: null,
  resolvedMentions: { users: {}, albums: {}, deezerAlbums: {} },
  sheetTracks: null,
};

export interface RoundRevealView {
  round: { id: string; number: number; state: RoundState };
  group: { id: string; name: string };
  album: { id: string; title: string };
  viewerId: string;
  canModerate: boolean;
  entries: RoundRevealEntry[];
  pendingMembers: PendingMemberSummary[];
  totalMembers: number;
  mean: number | null;
  stdDev: number | null;
  ratingCount: number;
  groupScoreSummary: GroupScoreSummary | null;
  missingGroupScoreHint: string | null;
  roundPolemica: PolemicaData | null;
  favoriteTrack: GroupFavoriteTrack | null;
  resolvedMentions: ResolvedReviewMentions;
}

export interface RoundRailTrackRow {
  track: TrackRow;
  groupAverage: GroupTrackAverage | null;
  isFavorite: boolean;
}

export interface RoundRailView {
  showPendingSection: boolean;
  showTracksSection: boolean;
  pendingMembers: RoundProgressMember[];
  closesLabel: string | null;
  trackCount: number;
  showDiscHeadings: boolean;
  discs: { discNumber: number; tracks: RoundRailTrackRow[] }[];
}

export interface RoundView {
  data: RoundPageData;
  canModerate: boolean;
  shouldOpenRatingSheet: boolean;
  ratedMembers: RoundProgressMember[];
  pendingMembers: RoundProgressMember[];
  nextRoundNotice: NextRoundNotice | null;
  closeConfirmationText: string | null;
  allRatedNotice: string | null;
  closedEarlyLabel: string | null;
  blindMissingLabel: string | null;
  statusChip: { label: string; isOpen: boolean };
  streamingLinks: StreamingLinks | null;
  sheetTracks: RoundSheetTracks | null;
  favoriteTrack: GroupFavoriteTrack | null;
  reveal: RoundRevealView | null;
  rail: RoundRailView;
}

/**
 * Pure assembly of the round page, reveal panel, and right rail view model.
 * Enforces blind-round defense-in-depth: never exposes scores, averages, favorite track,
 * or polemica when `status.canSeeScores` is false.
 */
export function buildRoundView(input: {
  data: RoundPageData;
  viewerId: string;
  locale: Locale;
  extras: RoundViewExtras;
  ratingSheetRequested: boolean;
}): RoundView {
  const { data, viewerId, locale, extras, ratingSheetRequested } = input;
  const {
    group,
    viewerRole,
    round,
    progress,
    status,
    comparison,
    groupScore,
    favoriteTrack,
    nextRound,
  } = data;

  const t = getTranslator(locale, 'rounds');
  const shouldOpenRatingSheet = ratingSheetRequested && status.canRate && round.album !== null;
  const canModerate = canManageGroup(viewerRole);
  const ratedMembers = progress.filter((member) => member.hasReviewed);
  const pendingMembers = progress.filter((member) => !member.hasReviewed);

  const nextPicker = group.roundsEnabled
    ? findNextPickerInRotation(progress, round.picker?.id ?? null, round.pickerRotationOrder)
    : null;

  const nextRoundNotice = resolveNextRoundNotice({
    state: round.state,
    viewerId,
    roundsEnabled: group.roundsEnabled,
    nextRound,
    predictedPicker: nextPicker
      ? { userId: nextPicker.userId, displayName: nextPicker.displayName }
      : null,
  });

  const closeConfirmationText = status.canCloseEarly
    ? formatCloseRoundEarlyConfirmation({
        // The viewer reads "você"/"you" (listed first) instead of their own display name.
        pendingMemberNames: [
          ...pendingMembers.filter((member) => member.userId === viewerId).map(() => t('youWord')),
          ...pendingMembers
            .filter((member) => member.userId !== viewerId)
            .map((member) => member.displayName),
        ],
        nextPickerName: nextPicker?.displayName ?? null,
        isViewerNextPicker: nextPicker?.userId === viewerId,
        roundsEnabled: group.roundsEnabled,
        locale,
      })
    : null;

  const allRatedNotice =
    round.state === 'open' && round.allRatedAt && round.closesAt
      ? formatAllRatedCountdownLabel(round.closesAt, status.canCloseEarly, undefined, locale)
      : null;

  const closedEarlyLabel =
    round.state === 'closed' && round.closedEarlyById !== null
      ? formatClosedEarlyByLabel(
          round.closedEarlyBy?.displayName ?? null,
          round.closedEarlyById === viewerId,
          locale,
        )
      : null;

  const blindMissingLabel = !status.canSeeScores
    ? formatMissingMembersLabel(pendingMembers, viewerId, locale)
    : null;

  const statusChip = {
    label: formatRoundStatusChip({
      state: round.state,
      closesAt: round.closesAt,
      locale,
    }),
    isOpen: round.state === 'open',
  };

  const streamingLinks = round.album
    ? buildStreamingLinks({
        title: round.album.title,
        artist: round.album.artist,
        deezerUrl: round.album.deezerUrl,
      })
    : null;

  const sheetTracks = !status.canSeeScores && round.album ? extras.sheetTracks : null;
  const visibleFavoriteTrack = status.canSeeScores ? favoriteTrack : null;

  const reveal: RoundRevealView | null =
    status.canSeeScores &&
    round.album !== null &&
    comparison !== null &&
    comparison.ratings.length > 0
      ? {
          round: {
            id: round.id,
            number: round.number,
            state: round.state,
          },
          group: {
            id: group.id,
            name: group.name,
          },
          album: {
            id: round.album.id,
            title: round.album.title,
          },
          viewerId,
          canModerate,
          entries: comparison.ratings.map((item) => ({
            reviewId: item.reviewId,
            userId: item.userId,
            username: item.username,
            displayName: item.displayName,
            avatarUrl: item.avatarUrl,
            avatarColor: item.avatarColor,
            score: item.score,
            body: item.body,
            favoriteTrackTitle: item.favoriteTrackTitle,
            tags: item.tags,
            createdAt: item.createdAt,
            social: extras.socialByReviewId[item.reviewId] ?? {
              reactions: emptyReactionSummaries(),
              comments: [],
            },
          })),
          pendingMembers: pendingMembers.map((member) => ({
            userId: member.userId,
            displayName: member.displayName,
          })),
          totalMembers: groupScore?.memberCount ?? progress.length,
          mean: comparison.mean,
          stdDev: comparison.stdDev,
          ratingCount: comparison.ratingCount,
          groupScoreSummary: groupScore ? toGroupScoreSummary(groupScore) : null,
          missingGroupScoreHint:
            groupScore && !groupScore.isComplete
              ? formatMissingForGroupScore(groupScore.missingCount, groupScore.memberCount, locale)
              : null,
          roundPolemica:
            round.state === 'closed' &&
            extras.roundPolemica !== null &&
            isRoundControversial(extras.roundPolemica.ratingCount, extras.roundPolemica.stdDev)
              ? extras.roundPolemica
              : null,
          favoriteTrack: visibleFavoriteTrack,
          resolvedMentions: extras.resolvedMentions,
        }
      : null;

  const rail = buildRoundRailView({ data, viewerId, locale });

  return {
    data,
    canModerate,
    shouldOpenRatingSheet,
    ratedMembers,
    pendingMembers,
    nextRoundNotice,
    closeConfirmationText,
    allRatedNotice,
    closedEarlyLabel,
    blindMissingLabel,
    statusChip,
    streamingLinks,
    sheetTracks,
    favoriteTrack: visibleFavoriteTrack,
    reveal,
    rail,
  };
}

/**
 * Pure assembly of the right rail view model from `RoundPageData` alone.
 * Enforces blind-round defense-in-depth: never exposes track averages or favorite track
 * when `status.canSeeScores` is false.
 */
export function buildRoundRailView(input: {
  data: RoundPageData;
  viewerId: string;
  locale: Locale;
}): RoundRailView {
  const { data, locale } = input;
  const { round, progress, status, favoriteTrack, tracks, trackGroupAverages } = data;
  const pendingMembers = progress.filter((member) => !member.hasReviewed);
  const visibleFavoriteTrack = status.canSeeScores ? favoriteTrack : null;
  const discNumbers = Array.from(new Set(tracks.map((track) => track.disc_number))).sort(
    (a, b) => a - b,
  );

  return {
    showPendingSection: round.state === 'open',
    showTracksSection: round.album !== null && tracks.length > 0,
    pendingMembers,
    closesLabel:
      round.state === 'open' && round.closesAt
        ? formatRoundClosesLabel(round.closesAt, undefined, locale)
        : null,
    trackCount: tracks.length,
    showDiscHeadings: discNumbers.length > 1,
    discs: discNumbers.map((discNumber) => ({
      discNumber,
      tracks: tracks
        .filter((track) => track.disc_number === discNumber)
        .map((track) => ({
          track,
          // Defense-in-depth: strictly suppress track averages and favorite badges while blind.
          groupAverage: status.canSeeScores ? (trackGroupAverages[track.id] ?? null) : null,
          isFavorite:
            status.canSeeScores &&
            visibleFavoriteTrack !== null &&
            visibleFavoriteTrack.trackId === track.id,
        })),
    })),
  };
}

/**
 * Pure computation of the shareable PNG round card payload from `RoundPageData`.
 * Returns null for non-closed rounds, missing albums/comparisons, or fewer than 2 ratings.
 */
export function buildRoundCardData(pageData: RoundPageData): RoundCardData | null {
  if (!pageData.round.album || !pageData.comparison) {
    return null;
  }

  if (!canShareRoundCard(pageData.round.state, pageData.comparison.ratingCount)) {
    return null;
  }

  const ratings: RoundCardRating[] = pageData.comparison.ratings.map((item) => ({
    displayName: item.displayName,
    avatarColor: item.avatarColor,
    score: item.score,
  }));

  const fallbackMean =
    ratings.reduce((sum, item) => sum + item.score, 0) / Math.max(1, ratings.length);
  const mean =
    pageData.groupScore?.isComplete && pageData.groupScore.score !== null
      ? pageData.groupScore.score
      : (pageData.comparison.mean ?? fallbackMean);

  return {
    roundNumber: pageData.round.number,
    groupName: pageData.group.name,
    album: {
      title: pageData.round.album.title,
      artist: pageData.round.album.artist,
      year: pageData.round.album.year,
      coverUrl: pageData.round.album.coverUrl,
    },
    mean,
    ratedCount: pageData.comparison.ratingCount,
    memberCount: pageData.groupScore?.memberCount ?? pageData.comparison.memberCount,
    ratings,
  };
}
