import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { RoundNextNotice } from '@/components/rounds/round-next-notice';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { getRoundSheetTracks, isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { resolveReviewMentionsForBodies, type ResolvedReviewMentions } from '@/lib/data/mentions';
import { getRoundPageData } from '@/lib/data/rounds';
import { getGroupReviewsSocial, getRoundPolemica } from '@/lib/data/social';
import { canManageGroup } from '@/lib/domain/group';
import { formatMissingForGroupScore, toGroupScoreSummary } from '@/lib/domain/group-score';
import {
  canCloseRoundEarly,
  findNextPickerInRotation,
  formatAllRatedCountdownLabel,
  formatClosedEarlyByLabel,
  formatCloseRoundEarlyConfirmation,
  formatMissingMembersLabel,
  formatPickerTurnHeadline,
  formatRoundPickerLabel,
  formatRoundProgressLabel,
  formatRoundStatusChip,
  resolveNextRoundNotice,
} from '@/lib/domain/round';
import { isRoundControversial } from '@/lib/domain/score-spread';
import { emptyReactionSummaries, type ReviewSocialData } from '@/lib/domain/social';
import { buildStreamingLinks } from '@/lib/domain/streaming';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { CloseRoundEarlyButton } from './close-round-early-button';
import { RoundHeaderMenu } from './round-header-menu';
import { RoundListenActions } from './round-listen-button';
import { RoundRatingSheet } from './round-rating-sheet';
import { RoundReveal } from './round-reveal';
import { RoundTracksPreview } from './round-tracks-preview';

export const dynamic = 'force-dynamic';

interface RoundPageProps {
  params: Promise<{ id: string; number: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function parseRoundNumber(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return null;
  }
  return parsed;
}

export async function generateMetadata({ params }: RoundPageProps): Promise<Metadata> {
  const [{ id, number }, session, t] = await Promise.all([
    params,
    getSessionIdentity(),
    getTranslations('rounds'),
  ]);
  const roundNumber = parseRoundNumber(number);
  if (!isUuid(id) || roundNumber === null) {
    return { title: t('metadataNotFound') };
  }

  if (!session) {
    return { title: t('metadataNumberOnly', { number: roundNumber }) };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: t('metadataNotFound') };
  }

  return {
    title: t('metadataNumberWithGroup', { number: roundNumber, groupName: group.name }),
  };
}

export default async function RoundPage({ params, searchParams }: RoundPageProps) {
  const [session, { id, number }, query, locale] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login');
  }

  const roundNumber = parseRoundNumber(number);
  if (roundNumber === null) {
    notFound();
  }

  const data = await getRoundPageData(session.supabase, id, roundNumber, session.user.id);
  if (!data) {
    notFound();
  }

  const t = getTranslator(locale, 'rounds');
  const tHome = getTranslator(locale, 'home');

  const {
    group,
    viewerRole,
    round,
    progress,
    viewerHasReviewed,
    canSeeScores,
    comparison,
    groupScore,
    favoriteTrack,
    tracks,
    nextRound,
  } = data;

  const shouldOpenRatingSheet =
    firstParam(query.avaliar) === '1' &&
    round.state === 'open' &&
    !viewerHasReviewed &&
    round.album !== null;

  const canModerate = canManageGroup(viewerRole);
  const ratedMembers = progress.filter((member) => member.hasReviewed);
  const pendingMembers = progress.filter((member) => !member.hasReviewed);
  // Read from the pending list, so a failed progress load never tells someone they missed the round.
  const viewerMissedDeadline =
    round.state === 'closed' && pendingMembers.some((member) => member.userId === session.user.id);
  const isViewerPicker = round.picker?.id === session.user.id;
  const canCloseEarly = canCloseRoundEarly({
    state: round.state,
    isViewerPicker,
    canManageGroup: canModerate,
  });
  const nextPicker = group.roundsEnabled
    ? findNextPickerInRotation(progress, round.picker?.id ?? null, round.pickerRotationOrder)
    : null;
  const nextRoundNotice = resolveNextRoundNotice({
    state: round.state,
    viewerId: session.user.id,
    roundsEnabled: group.roundsEnabled,
    nextRound,
    predictedPicker: nextPicker
      ? { userId: nextPicker.userId, displayName: nextPicker.displayName }
      : null,
  });
  const closeConfirmationText = canCloseEarly
    ? formatCloseRoundEarlyConfirmation({
        // The viewer reads "você"/"you" (listed first) instead of their own display name.
        pendingMemberNames: [
          ...pendingMembers
            .filter((member) => member.userId === session.user.id)
            .map(() => t('youWord')),
          ...pendingMembers
            .filter((member) => member.userId !== session.user.id)
            .map((member) => member.displayName),
        ],
        nextPickerName: nextPicker?.displayName ?? null,
        isViewerNextPicker: nextPicker?.userId === session.user.id,
        roundsEnabled: group.roundsEnabled,
        locale,
      })
    : null;
  const allRatedNotice =
    round.state === 'open' && round.allRatedAt && round.closesAt
      ? formatAllRatedCountdownLabel(round.closesAt, canCloseEarly, undefined, locale)
      : null;
  const closedEarlyLabel =
    round.state === 'closed' && round.closedEarlyById !== null
      ? formatClosedEarlyByLabel(
          round.closedEarlyBy?.displayName ?? null,
          round.closedEarlyById === session.user.id,
          locale,
        )
      : null;
  const groupScoreSummary = groupScore ? toGroupScoreSummary(groupScore) : null;
  const missingGroupScoreHint =
    groupScore && !groupScore.isComplete
      ? formatMissingForGroupScore(groupScore.missingCount, groupScore.memberCount, locale)
      : null;
  const blindMissingLabel = !canSeeScores
    ? formatMissingMembersLabel(pendingMembers, session.user.id, locale)
    : null;

  const statusChipLabel = formatRoundStatusChip({
    state: round.state,
    closesAt: round.closesAt,
    locale,
  });
  const isOpenStatusChip = round.state === 'open';

  // Defense-in-depth: only load social threads, polêmica, and mentions when the viewer can see scores.
  const [socialByReviewId, roundPolemica, resolvedMentions] =
    canSeeScores && comparison && comparison.ratings.length > 0
      ? await Promise.all([
          getGroupReviewsSocial(
            session.supabase,
            group.id,
            comparison.ratings.map((item) => item.reviewId),
            session.user.id,
          ),
          round.state === 'closed'
            ? getRoundPolemica(session.supabase, round.id)
            : Promise.resolve(null),
          resolveReviewMentionsForBodies(
            session.supabase,
            comparison.ratings.map((item) => item.body),
          ),
        ])
      : [
          {} as Record<string, ReviewSocialData>,
          null,
          { users: {}, albums: {}, deezerAlbums: {} } as ResolvedReviewMentions,
        ];

  const visibleRoundPolemica =
    round.state === 'closed' &&
    roundPolemica !== null &&
    isRoundControversial(roundPolemica.ratingCount, roundPolemica.stdDev)
      ? roundPolemica
      : null;

  // Blind state: the rating sheet also lists the tracks, with only the viewer's own track scores.
  const sheetTracks =
    !canSeeScores && round.album
      ? await getRoundSheetTracks(session.supabase, round.album.id, session.user.id)
      : null;

  const streamingLinks = round.album
    ? buildStreamingLinks({
        title: round.album.title,
        artist: round.album.artist,
        deezerUrl: round.album.deezerUrl,
      })
    : null;

  const clientNamespaces = canSeeScores
    ? (['rounds', 'reveal', 'social', 'review', 'cards'] as const)
    : (['rounds', 'review', 'album'] as const);

  return (
    <TranslationsProvider namespaces={clientNamespaces}>
      <div className="space-y-6">
        {/* Header (all states) */}
        <header className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/grupos/${group.id}`}
              className="inline-flex min-h-11 min-w-0 items-center gap-1.5 text-caption font-medium text-encarte transition-colors hover:text-papel"
            >
              <span aria-hidden="true">←</span>
              <span className="truncate">
                {t('headerBackLink', { groupName: group.name, number: round.number })}
              </span>
            </Link>

            <RoundHeaderMenu
              groupId={group.id}
              roundId={round.id}
              roundNumber={round.number}
              albumId={round.album?.id ?? null}
              canCloseEarly={canCloseEarly}
              closeConfirmationText={closeConfirmationText}
              howItWorksTitle={tHome('roundHowItWorksSummary')}
              howItWorksBody={tHome('roundHowItWorksBody')}
            />
          </div>

          {round.state === 'awaiting_pick' || !round.album ? (
            <div className="space-y-2">
              <h1 className="display-condensed text-headline text-papel">
                {t('heading', { number: round.number })}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span
                  data-testid="round-status-chip"
                  className="inline-flex items-center rounded-pill border border-linha bg-capa px-2.5 py-0.5 text-[0.75rem] font-medium text-encarte"
                >
                  {statusChipLabel}
                </span>
                {round.picker ? (
                  <span data-testid="round-picker-label" className="text-caption text-encarte">
                    {formatRoundPickerLabel(
                      round.picker.displayName,
                      isViewerPicker,
                      round.state,
                      locale,
                    )}
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <div
              aria-label={t('roundAlbumAria')}
              data-testid="round-album-hero"
              data-compact={canSeeScores ? 'true' : 'false'}
              className={canSeeScores ? 'flex items-center gap-3.5' : 'flex items-start gap-4'}
            >
              <Link href={`/album/${round.album.id}`} className="shrink-0">
                <Cover
                  src={round.album.coverUrl}
                  alt={t('coverAlt', { title: round.album.title })}
                  size={canSeeScores ? 'sm' : 'lg'}
                  seed={`${round.album.artist}-${round.album.title}`}
                  className={canSeeScores ? 'h-12 w-12' : 'h-24 w-24 sm:h-28 sm:w-28'}
                />
              </Link>

              <div className="min-w-0 flex-1 space-y-1">
                <h1
                  className={[
                    'display-condensed text-papel',
                    canSeeScores ? 'text-sub sm:text-title' : 'text-title sm:text-headline',
                  ].join(' ')}
                >
                  <Link href={`/album/${round.album.id}`} className="hover:text-agulha">
                    {round.album.title}
                  </Link>
                </h1>

                <p
                  className={
                    canSeeScores ? 'truncate text-caption text-papel/90' : 'text-body text-papel/90'
                  }
                >
                  {round.album.artist}
                </p>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5">
                  <span
                    data-testid="round-status-chip"
                    className={[
                      'inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[0.75rem] tabular-nums leading-snug',
                      isOpenStatusChip
                        ? 'border-agulha/45 bg-capa font-semibold text-agulha'
                        : 'border-linha bg-capa font-medium text-encarte',
                    ].join(' ')}
                  >
                    {statusChipLabel}
                  </span>

                  {round.picker ? (
                    <span data-testid="round-picker-label" className="text-caption text-encarte">
                      {formatRoundPickerLabel(
                        round.picker.displayName,
                        isViewerPicker,
                        round.state,
                        locale,
                      )}
                    </span>
                  ) : null}

                  {closedEarlyLabel ? (
                    <span
                      data-testid="round-closed-early-label"
                      className="text-caption text-encarte/85"
                    >
                      {closedEarlyLabel}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </header>

        <RoundNextNotice notice={nextRoundNotice} groupId={group.id} locale={locale} />

        {/* Compact single-line all-rated notice below header (open round when everyone rated) */}
        {round.state === 'open' && allRatedNotice && round.album ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-y border-linha py-2.5">
            <p
              data-testid="round-all-rated-notice"
              className="min-w-0 flex-1 text-caption text-papel"
            >
              {allRatedNotice}
            </p>
            {canCloseEarly && closeConfirmationText ? (
              <CloseRoundEarlyButton
                groupId={group.id}
                roundId={round.id}
                roundNumber={round.number}
                albumId={round.album.id}
                confirmationDescription={closeConfirmationText}
                label={t('revealNowButton')}
                testId="reveal-now-button"
                className="shrink-0 px-3.5 py-2 text-caption"
              />
            ) : null}
          </div>
        ) : null}

        {/* State 1: Awaiting pick */}
        {round.state === 'awaiting_pick' || !round.album ? (
          <Surface as="section" aria-label={t('pickSectionAria')} className="space-y-4">
            <p className="text-body font-semibold text-papel">
              {formatPickerTurnHeadline(
                round.picker?.displayName ?? t('fallbackPicker'),
                isViewerPicker,
                round.pickerDeadline,
                undefined,
                locale,
              )}
            </p>
            <p className="max-w-[58ch] text-caption text-encarte">
              {t('awaitingPickHint', { count: group.roundDurationDays })}
            </p>
            {isViewerPicker ? (
              <div>
                <Link
                  href={`/buscar?grupo=${group.id}&rodada=${round.id}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                >
                  {t('pickAlbumCta')}
                </Link>
              </div>
            ) : null}
          </Surface>
        ) : !canSeeScores ? (
          /* State 2: Open and viewer has NOT rated -> BLIND (zero hidden scores in HTML) */
          <div className="space-y-5">
            <Surface as="section" aria-label={t('blindSectionAria')} className="space-y-4">
              <div className="space-y-0.5">
                <p className="text-sub font-semibold tabular-nums text-papel">
                  {formatRoundProgressLabel(ratedMembers.length, progress.length, locale)}
                </p>
                {blindMissingLabel ? (
                  <p className="text-caption text-encarte">{blindMissingLabel}</p>
                ) : null}
              </div>

              <ul
                aria-label={t('participationAria')}
                data-testid="blind-round-progress"
                className="flex flex-wrap items-start gap-3.5"
              >
                {progress.map((member) => {
                  const isViewer = member.userId === session.user.id;
                  const faceName = isViewer ? t('youWord') : member.displayName;
                  const accessibleStatus = member.hasReviewed
                    ? t('blindMemberRatedAccessible', { name: faceName })
                    : t('blindMemberPendingAccessible', { name: faceName });

                  return (
                    <li
                      key={member.userId}
                      data-blind-member={member.hasReviewed ? 'rated' : 'pending'}
                      title={accessibleStatus}
                      className="flex w-12 flex-col items-center gap-1.5 text-center"
                    >
                      <span className="relative inline-flex">
                        <Avatar
                          name={member.displayName}
                          src={member.avatarUrl}
                          color={member.avatarColor}
                          size="md"
                          decorative
                          className={member.hasReviewed ? undefined : 'opacity-40'}
                        />
                        {member.hasReviewed ? (
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-pill bg-agulha ring-2 ring-capa"
                          />
                        ) : null}
                      </span>
                      <span
                        aria-hidden="true"
                        className={[
                          'max-w-full truncate text-[0.75rem] leading-tight',
                          member.hasReviewed ? 'font-medium text-papel' : 'text-encarte',
                        ].join(' ')}
                      >
                        {faceName}
                      </span>
                      <span className="sr-only">{accessibleStatus}</span>
                    </li>
                  );
                })}
              </ul>

              <div className="space-y-2 pt-1">
                <RoundRatingSheet
                  viewerId={session.user.id}
                  groupId={group.id}
                  groupName={group.name}
                  roundNumber={round.number}
                  albumId={round.album.id}
                  albumTitle={round.album.title}
                  initialOpen={shouldOpenRatingSheet}
                  tracks={sheetTracks?.tracks}
                  trackRatings={sheetTracks?.trackRatings}
                  triggerClassName="w-full"
                />
                <p className="text-caption text-encarte">{t('blindNotice')}</p>
              </div>
            </Surface>

            {streamingLinks ? (
              <RoundListenActions
                albumHref={`/album/${round.album.id}`}
                streaming={streamingLinks}
              />
            ) : null}

            <RoundTracksPreview tracks={tracks} />
          </div>
        ) : (
          /* State 3: Revealed (open + viewer rated, OR closed) — static result immediately */
          <div className="space-y-6">
            {viewerMissedDeadline && round.album ? (
              <Surface
                as="section"
                aria-label={t('missedDeadlineAria')}
                data-testid="round-missed-deadline"
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <p className="min-w-0 flex-1 text-body text-papel">{t('missedDeadlineNotice')}</p>
                <Link
                  href={`/album/${round.album.id}?avaliar=1`}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                >
                  {t('rateAlbumCta')}
                </Link>
              </Surface>
            ) : null}

            {comparison && comparison.ratings.length > 0 ? (
              <RoundReveal
                roundId={round.id}
                roundNumber={round.number}
                roundState={round.state}
                groupId={group.id}
                groupName={group.name}
                albumId={round.album.id}
                albumTitle={round.album.title}
                viewerId={session.user.id}
                canModerate={canModerate}
                mean={comparison.mean}
                stdDev={comparison.stdDev}
                ratingCount={comparison.ratingCount}
                totalMembers={groupScore?.memberCount ?? progress.length}
                groupScoreSummary={groupScoreSummary}
                missingGroupScoreHint={missingGroupScoreHint}
                roundPolemica={visibleRoundPolemica}
                favoriteTrack={favoriteTrack}
                resolvedMentions={resolvedMentions}
                pendingMembers={pendingMembers.map((member) => ({
                  userId: member.userId,
                  displayName: member.displayName,
                }))}
                entries={comparison.ratings.map((item) => ({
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
                  social: socialByReviewId[item.reviewId] ?? {
                    reactions: emptyReactionSummaries(),
                    comments: [],
                  },
                }))}
              />
            ) : (
              <section className="space-y-4 border-t border-linha pt-6">
                <p className="max-w-[56ch] text-body text-encarte">{t('noReviewsEmpty')}</p>
                {favoriteTrack ? (
                  <div
                    data-testid="round-favorite-track"
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-caption font-semibold text-encarte">
                        {t('groupFavoriteTrackHeading')}
                      </p>
                      <p className="break-words text-body font-semibold text-papel">
                        {formatTrackDisplayTitle(favoriteTrack.title)}
                      </p>
                      <p className="text-caption tabular-nums text-encarte">
                        {t('trackRatingsCount', { count: favoriteTrack.ratingCount })}
                      </p>
                    </div>

                    <Score
                      value={Math.round(favoriteTrack.averageScore * 10) / 10}
                      size="md"
                      tone="contraponto"
                      className="shrink-0"
                    />
                  </div>
                ) : null}
              </section>
            )}
          </div>
        )}
      </div>
    </TranslationsProvider>
  );
}
