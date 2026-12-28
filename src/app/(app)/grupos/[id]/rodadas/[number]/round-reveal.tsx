'use client';

import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { RoundPublishedNotice } from '@/components/rounds/round-published-notice';
import { PolemicaBlock } from '@/components/social/polemica-block';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { formatGroupScoreAriaLabel, type GroupScoreSummary } from '@/lib/domain/group-score';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';
import { buildCardDownloadFilename } from '@/lib/domain/retention';
import { formatReviewDatePtBr, formatReviewTag, type ReviewQuickTag } from '@/lib/domain/review';
import {
  formatMissingMembersLabel,
  resolveRoundScoreTone,
  sortRoundReviewsDescending,
} from '@/lib/domain/round';
import { classifyScoreSpread, type ScoreSpread } from '@/lib/domain/score-spread';
import type { RoundState } from '@/lib/domain/round-status';
import { canShareRoundCard } from '@/lib/domain/round-card';
import type { PolemicaData, ReviewSocialData } from '@/lib/domain/social';
import { formatTrackDisplayTitle, type GroupFavoriteTrack } from '@/lib/domain/track-rating';
import { useLocale, useTranslations } from '@/lib/i18n/client';
import { FaceRuler } from './face-ruler';

const SOCIAL_SPREAD_KEYS: Record<ScoreSpread, 'stdDevSimilar' | 'stdDevMixed' | 'stdDevDivided'> = {
  similar: 'stdDevSimilar',
  mixed: 'stdDevMixed',
  divided: 'stdDevDivided',
};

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

interface RoundRevealProps {
  roundId: string;
  roundNumber: number;
  roundState: RoundState;
  groupId: string;
  groupName: string;
  albumId?: string;
  albumTitle: string;
  viewerId: string;
  canModerate: boolean;
  entries: readonly RoundRevealEntry[];
  pendingMembers: readonly PendingMemberSummary[];
  totalMembers: number;
  mean: number | null;
  stdDev: number | null;
  ratingCount: number;
  groupScoreSummary: GroupScoreSummary | null;
  missingGroupScoreHint: string | null;
  roundPolemica: PolemicaData | null;
  favoriteTrack: GroupFavoriteTrack | null;
  resolvedMentions?: ResolvedReviewMentions;
}

/**
 * Static post-reveal view for a round (Option A — no flip animation):
 * 1. Group card (Nota do grupo / partial status, Polêmica badge, dynamic face ruler, group favorite track)
 * 2. Full reviews list immediately below, sorted highest score first with the viewer's review marked in Agulha.
 */
export function RoundReveal({
  roundId,
  roundNumber,
  roundState,
  groupId,
  groupName,
  albumId,
  albumTitle,
  viewerId,
  canModerate,
  entries,
  pendingMembers,
  totalMembers,
  mean,
  stdDev,
  ratingCount,
  groupScoreSummary,
  missingGroupScoreHint,
  roundPolemica,
  favoriteTrack,
  resolvedMentions,
}: RoundRevealProps) {
  const locale = useLocale();
  const t = useTranslations('reveal');
  const tRounds = useTranslations('rounds');
  const tSocial = useTranslations('social');

  const sortedEntries = useMemo(() => sortRoundReviewsDescending(entries), [entries]);

  const rulerPoints = useMemo(
    () =>
      entries.map((item) => ({
        id: item.reviewId,
        userId: item.userId,
        username: item.username,
        displayName: item.displayName,
        avatarUrl: item.avatarUrl,
        avatarColor: item.avatarColor,
        score: item.score,
        isViewer: item.userId === viewerId,
      })),
    [entries, viewerId],
  );

  // If navigated via a review deep-link (#review-<id>), scroll to it on mount.
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const hash = window.location.hash;
    if (!hash.startsWith('#review-')) {
      return;
    }
    const target = document.getElementById(hash.slice(1));
    if (target) {
      const reducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }
  }, []);

  const missingLabel =
    roundState === 'open' ? formatMissingMembersLabel(pendingMembers, viewerId, locale) : null;

  const spread = classifyScoreSpread(stdDev, ratingCount);
  const stdDevText = spread ? tSocial(SOCIAL_SPREAD_KEYS[spread]) : null;

  const isSingleScore = entries.length === 1;
  const isViewerOnlyScore = isSingleScore && entries[0]?.userId === viewerId;

  return (
    <div data-testid="round-reveal" className="space-y-6">
      <RoundPublishedNotice
        key={`${groupId}-${roundNumber}`}
        groupId={groupId}
        roundNumber={roundNumber}
      />

      {/* 1. Group summary card */}
      <Surface
        as="section"
        aria-label={tSocial('groupScoreLabel')}
        data-testid="round-group-card"
        data-round-id={roundId}
        className="space-y-4 border-contraponto/35"
      >
        <div
          data-testid={groupScoreSummary ? 'group-score-badge' : undefined}
          data-group-score={groupScoreSummary ? groupScoreSummary.formatted : undefined}
          className="flex flex-wrap items-start justify-between gap-3"
        >
          {/* Left: Nota do grupo (when complete) or partial / single-score status */}
          {groupScoreSummary ? (
            <div className="min-w-0 space-y-0.5">
              <p className="text-caption font-semibold text-encarte">
                {tSocial('groupScoreLabel')}
              </p>
              <p className="display-condensed text-score-lg text-contraponto">
                <span className="sr-only">
                  {formatGroupScoreAriaLabel(groupScoreSummary.score, locale)}
                </span>
                <span aria-hidden="true">{groupScoreSummary.formatted}</span>
              </p>
            </div>
          ) : (
            <div className="min-w-0 flex-1 space-y-1">
              {isSingleScore ? (
                <p className="text-sub font-semibold text-papel">
                  {isViewerOnlyScore ? tRounds('onlyYourScoreSoFar') : tRounds('onlyOneScoreSoFar')}
                </p>
              ) : (
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <p className="text-sub font-semibold tabular-nums text-papel">
                    {tRounds('ratedOfTotal', { rated: ratingCount, total: totalMembers })}
                  </p>
                  {stdDevText ? (
                    <span className="text-caption text-encarte">{stdDevText}</span>
                  ) : null}
                </div>
              )}

              {missingGroupScoreHint ? (
                <p className="text-caption text-encarte">{missingGroupScoreHint}</p>
              ) : null}
            </div>
          )}

          {/* Right: Polêmica badge + progress/missing summary */}
          <div className="flex flex-col items-end gap-1.5 text-right">
            {roundPolemica ? (
              <PolemicaBlock polemica={roundPolemica} groupId={groupId} variant="badge" />
            ) : null}

            {groupScoreSummary ? (
              <div className="space-y-0.5 text-caption tabular-nums text-encarte">
                <p>
                  {tRounds('ratedOfTotal', {
                    rated: groupScoreSummary.ratedCount,
                    total: groupScoreSummary.memberCount,
                  })}
                </p>
                {stdDevText ? (
                  <p className={groupScoreSummary.isControversial ? 'text-atrito' : 'text-encarte'}>
                    {stdDevText}
                  </p>
                ) : null}
              </div>
            ) : missingLabel ? (
              <p className="text-caption tabular-nums text-encarte">
                {isSingleScore
                  ? `${tRounds('ratedShortOfTotal', { rated: ratingCount, total: totalMembers })} · ${missingLabel}`
                  : missingLabel}
              </p>
            ) : null}
          </div>
        </div>

        {/* Face ruler */}
        <FaceRuler
          points={rulerPoints}
          mean={groupScoreSummary ? groupScoreSummary.exactMean : null}
          stdDev={stdDev}
          groupName={groupName}
        />

        {/* Group favorite track (when >= 2 group members rated tracks) */}
        {favoriteTrack ? (
          <div
            data-testid="round-favorite-track"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-3.5"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-caption text-encarte">
                <span>{tRounds('groupFavoriteTrackHeading')}: </span>
                <span className="font-semibold text-papel">
                  {formatTrackDisplayTitle(favoriteTrack.title)}
                </span>
              </p>
              <p className="text-caption tabular-nums text-encarte">
                {tRounds('trackRatingsCount', { count: favoriteTrack.ratingCount })}
              </p>
            </div>

            <Score
              value={Math.round(favoriteTrack.averageScore * 10) / 10}
              size="sm"
              tone="contraponto"
              className="shrink-0"
            />
          </div>
        ) : null}

        {canShareRoundCard(roundState, ratingCount) ? (
          <div className="flex justify-end border-t border-linha pt-3.5">
            <ShareCardButton
              cardUrl={`/api/cards/round/${roundId}`}
              filename={buildCardDownloadFilename('rodada', `${groupName}-${roundNumber}`)}
              shareTitle={tRounds('shareCardTitle', { number: roundNumber, groupName })}
              shareText={tRounds('shareCardText', {
                groupName,
                albumTitle,
                number: roundNumber,
              })}
              variant="secondary"
              compactOnMobile
            />
          </div>
        ) : null}
      </Surface>

      {/* 2. Full reviews list immediately below, highest score first */}
      <section aria-labelledby="round-reviews-heading" className="space-y-2">
        <h2 id="round-reviews-heading" className="text-caption font-semibold text-encarte">
          {t('reviewsSubheading')}
        </h2>

        <List
          aria-label={t('reviewsListAria', { number: roundNumber })}
          data-testid="round-reviews-list"
        >
          {sortedEntries.map((review) => {
            const isViewer = review.userId === viewerId;
            const tone = resolveRoundScoreTone({
              score: review.score,
              mean,
              ratingCount,
              isViewer,
            });

            return (
              <li
                key={review.reviewId}
                id={`review-${review.reviewId}`}
                data-review-score={review.score}
                data-score-tone={tone}
                className={['space-y-2.5 py-4', isViewer ? 'border-l-2 border-agulha pl-3' : '']
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="flex items-center justify-between gap-3">
                  <Link
                    href={`/u/${review.username}`}
                    className="group flex min-h-11 min-w-0 items-center gap-3 rounded-control"
                  >
                    <Avatar
                      name={review.displayName}
                      src={review.avatarUrl}
                      color={review.avatarColor}
                      size="sm"
                      decorative
                    />
                    <div className="min-w-0">
                      <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                        {review.displayName}
                        {isViewer ? (
                          <span className="ml-1.5 text-caption font-normal text-agulha">
                            {t('youParen')}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-caption text-encarte">@{review.username}</p>
                      <p className="text-caption text-encarte/80">
                        {formatReviewDatePtBr(review.createdAt, undefined, locale)}
                      </p>
                    </div>
                  </Link>

                  <Score value={review.score} size="md" tone={tone} className="shrink-0" />
                </div>

                {review.favoriteTrackTitle ? (
                  <p className="text-caption text-encarte">
                    {t('favoriteTrackLabel')}{' '}
                    <span className="text-papel">
                      {formatTrackDisplayTitle(review.favoriteTrackTitle)}
                    </span>
                  </p>
                ) : null}

                {review.tags.length > 0 ? (
                  <ul aria-label={t('tagsAria')} className="flex flex-wrap gap-1.5">
                    {review.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                      >
                        {formatReviewTag(tag, locale)}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {review.body ? (
                  <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">
                    <ReviewMentionText text={review.body} resolved={resolvedMentions} />
                  </p>
                ) : null}

                <ReviewSocialBar
                  key={`${groupId}-${review.reviewId}`}
                  groupId={groupId}
                  reviewId={review.reviewId}
                  viewerId={viewerId}
                  canModerate={canModerate}
                  albumId={albumId}
                  roundNumber={roundNumber}
                  initialSocial={review.social}
                />
              </li>
            );
          })}
        </List>
      </section>
    </div>
  );
}
