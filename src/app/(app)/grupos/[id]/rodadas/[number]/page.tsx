import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DotPlot } from '@/components/match/dot-plot';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getRoundPageData } from '@/lib/data/rounds';
import { getGroupReviewsSocial, getRoundPolemica } from '@/lib/data/social';
import { canManageGroup } from '@/lib/domain/group';
import { formatMissingForGroupScore, toGroupScoreSummary } from '@/lib/domain/group-score';
import {
  canCloseRoundEarly,
  findNextPickerInRotation,
  formatAllRatedCountdownLabel,
  formatBlindMemberStatus,
  formatClosedEarlyByLabel,
  formatCloseRoundEarlyConfirmation,
  formatPickerTurnHeadline,
  formatRoundClosesLabel,
  formatRoundPickerLabel,
  formatRoundProgressLabel,
  isRoundControversial,
  POLEMICA_STDDEV_THRESHOLD,
} from '@/lib/domain/round';
import { REACTION_KINDS, type ReviewSocialData } from '@/lib/domain/social';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { getRoundSheetTracks } from '@/lib/data/albums';
import { CloseRoundEarlyButton } from './close-round-early-button';
import { RoundRatingSheet } from './round-rating-sheet';
import { RoundReveal } from './round-reveal';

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
  const tSocial = getTranslator(locale, 'social');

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
  } = data;
  const shouldOpenRatingSheet =
    firstParam(query.avaliar) === '1' &&
    round.state === 'open' &&
    !viewerHasReviewed &&
    round.album !== null;

  const canModerate = canManageGroup(viewerRole);
  const ratedMembers = progress.filter((member) => member.hasReviewed);
  const pendingMembers = progress.filter((member) => !member.hasReviewed);
  const isViewerPicker = round.picker?.id === session.user.id;
  const canCloseEarly = canCloseRoundEarly({
    state: round.state,
    isViewerPicker,
    canManageGroup: canModerate,
  });
  const nextPicker = group.roundsEnabled
    ? findNextPickerInRotation(progress, round.picker?.id ?? null, round.pickerRotationOrder)
    : null;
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

  const stateLabel =
    round.state === 'awaiting_pick'
      ? t('stateAwaitingPick')
      : round.state === 'open' && round.closesAt
        ? formatRoundClosesLabel(round.closesAt, undefined, locale)
        : t('stateClosed');

  const stdDevText =
    comparison &&
    comparison.ratingCount >= 2 &&
    comparison.stdDev !== null &&
    Number.isFinite(comparison.stdDev) &&
    comparison.stdDev >= 0
      ? comparison.stdDev + 1e-9 >= POLEMICA_STDDEV_THRESHOLD
        ? tSocial('stdDevDivided')
        : comparison.stdDev < 1.0
          ? tSocial('stdDevSimilar')
          : tSocial('stdDevMixed')
      : null;

  // Defense-in-depth: only load social threads and polêmica when the viewer can see scores.
  const [socialByReviewId, roundPolemica] =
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
        ])
      : [{} as Record<string, ReviewSocialData>, null];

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

  const clientNamespaces = canSeeScores
    ? (['rounds', 'reveal', 'social', 'review'] as const)
    : (['rounds', 'review', 'album'] as const);

  return (
    <TranslationsProvider namespaces={clientNamespaces}>
      <div className="space-y-8">
        <div className="space-y-3">
          <Link
            href={`/grupos/${group.id}`}
            className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
          >
            {t('backToGroup', { name: group.name })}
          </Link>

          <header className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="display-condensed text-headline text-papel">
                {t('heading', { number: round.number })}
              </h1>
              <span className="text-caption tabular-nums text-encarte">{stateLabel}</span>
            </div>

            <p className="text-body text-encarte">{group.name}</p>

            {round.picker ? (
              <p data-testid="round-picker-label" className="text-caption text-encarte">
                {formatRoundPickerLabel(
                  round.picker.displayName,
                  isViewerPicker,
                  round.state,
                  locale,
                )}
              </p>
            ) : null}

            {closedEarlyLabel ? (
              <p data-testid="round-closed-early-label" className="text-caption text-encarte">
                {closedEarlyLabel}
              </p>
            ) : null}
          </header>
        </div>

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
        ) : (
          <>
            {/* Album header */}
            <section
              aria-label={t('roundAlbumAria')}
              className="flex flex-col gap-4 sm:flex-row sm:items-start"
            >
              <Link href={`/album/${round.album.id}`} className="shrink-0">
                <Cover
                  src={round.album.coverUrl}
                  alt={t('coverAlt', { title: round.album.title })}
                  size="lg"
                  seed={`${round.album.artist}-${round.album.title}`}
                  className="h-32 w-32 sm:h-36 sm:w-36"
                />
              </Link>

              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="display-condensed text-title text-papel">
                  <Link href={`/album/${round.album.id}`} className="hover:text-agulha">
                    {round.album.title}
                  </Link>
                </h2>
                <p className="text-body text-papel/90">{round.album.artist}</p>
                {round.album.year ? (
                  <p className="text-caption tabular-nums text-encarte">{round.album.year}</p>
                ) : null}

                <div className="pt-2">
                  <Link
                    href={`/album/${round.album.id}`}
                    className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto hover:text-contraponto/80"
                  >
                    {t('openAlbumPage')}
                  </Link>
                </div>
              </div>
            </section>

            {/* State 2: Open and viewer has NOT rated -> BLIND (zero hidden scores in HTML) */}
            {!canSeeScores ? (
              <div className="space-y-6">
                <Surface as="section" aria-label={t('blindSectionAria')} className="space-y-4">
                  <div className="space-y-1">
                    <p className="text-sub font-semibold tabular-nums text-papel">
                      {formatRoundProgressLabel(ratedMembers.length, progress.length, locale)}
                    </p>
                    <p className="max-w-[58ch] text-body text-encarte">{t('blindNotice')}</p>
                    {allRatedNotice ? (
                      <p
                        data-testid="round-all-rated-notice"
                        className="max-w-[58ch] pt-1 text-caption font-medium text-papel"
                      >
                        {allRatedNotice}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <RoundRatingSheet
                      groupId={group.id}
                      groupName={group.name}
                      roundNumber={round.number}
                      albumId={round.album.id}
                      albumTitle={round.album.title}
                      initialOpen={shouldOpenRatingSheet}
                      tracks={sheetTracks?.tracks}
                      trackRatings={sheetTracks?.trackRatings}
                    />
                    {canCloseEarly && closeConfirmationText ? (
                      <CloseRoundEarlyButton
                        groupId={group.id}
                        roundId={round.id}
                        roundNumber={round.number}
                        albumId={round.album.id}
                        confirmationDescription={closeConfirmationText}
                      />
                    ) : null}
                  </div>
                </Surface>

                <section aria-labelledby="blind-progress-heading" className="space-y-3">
                  <h2
                    id="blind-progress-heading"
                    className="text-caption font-semibold text-encarte"
                  >
                    {t('whoRatedHeading')}
                  </h2>

                  <ul
                    aria-label={t('participationAria')}
                    data-testid="blind-round-progress"
                    className="flex flex-wrap gap-2"
                  >
                    {progress.map((member) => {
                      const isViewer = member.userId === session.user.id;
                      return (
                        <li
                          key={member.userId}
                          data-blind-member={member.hasReviewed ? 'rated' : 'pending'}
                          className="inline-flex items-center gap-2 rounded-pill border border-linha bg-capa/70 py-1.5 pl-1.5 pr-3"
                        >
                          <Avatar
                            name={member.displayName}
                            src={member.avatarUrl}
                            color={member.avatarColor}
                            size="sm"
                            decorative
                          />
                          <span aria-hidden="true" className="text-caption font-medium text-papel">
                            {member.displayName}
                            {isViewer ? (
                              <span className="ml-1 font-normal text-agulha">{t('youParen')}</span>
                            ) : null}
                          </span>
                          <span
                            aria-hidden="true"
                            className={
                              member.hasReviewed
                                ? 'h-2.5 w-2.5 shrink-0 rounded-pill bg-contraponto'
                                : 'h-2.5 w-2.5 shrink-0 rounded-pill border-[1.5px] border-borda-controle bg-transparent'
                            }
                          />
                          <span className="sr-only">
                            {formatBlindMemberStatus(
                              member.displayName,
                              member.hasReviewed,
                              locale,
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  <p
                    aria-hidden="true"
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-encarte"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-pill bg-contraponto" />
                      {t('legendRated')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-pill border-[1.5px] border-borda-controle bg-transparent" />
                      {t('legendPending')}
                    </span>
                  </p>
                </section>
              </div>
            ) : (
              /* State 3: Revealed (open + viewer rated, OR closed) */
              <div className="space-y-8">
                {round.state === 'open' &&
                (allRatedNotice || (canCloseEarly && closeConfirmationText)) ? (
                  <Surface as="section" aria-label={t('closeSectionAria')} className="space-y-3">
                    {allRatedNotice ? (
                      <p
                        data-testid="round-all-rated-notice"
                        className="max-w-[58ch] text-body text-papel"
                      >
                        {allRatedNotice}
                      </p>
                    ) : (
                      <p className="max-w-[58ch] text-caption text-encarte">
                        {pendingMembers.length === 0
                          ? t('closeEarlyHintAllRated')
                          : t('closeEarlyHintOpen')}
                      </p>
                    )}

                    {canCloseEarly && closeConfirmationText ? (
                      <div>
                        <CloseRoundEarlyButton
                          groupId={group.id}
                          roundId={round.id}
                          roundNumber={round.number}
                          albumId={round.album.id}
                          confirmationDescription={closeConfirmationText}
                        />
                      </div>
                    ) : null}
                  </Surface>
                ) : null}

                {comparison && comparison.ratings.length > 0 ? (
                  <RoundReveal
                    roundId={round.id}
                    roundNumber={round.number}
                    groupId={group.id}
                    albumId={round.album.id}
                    viewerId={session.user.id}
                    canModerate={canModerate}
                    mean={comparison.mean}
                    ratingCount={comparison.ratingCount}
                    groupScoreSummary={groupScoreSummary}
                    roundPolemica={visibleRoundPolemica}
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
                        reactions: REACTION_KINDS.map((kind) => ({
                          kind,
                          count: 0,
                          reactedByViewer: false,
                        })),
                        comments: [],
                      },
                    }))}
                    afterReveal={
                      <>
                        {/* Round summary stats + M4 DotPlot */}
                        <section
                          aria-labelledby="round-stats-heading"
                          className="space-y-5 border-t border-linha pt-6"
                        >
                          <h2
                            id="round-stats-heading"
                            className="text-sub font-semibold text-papel"
                          >
                            {t('summaryHeading')}
                          </h2>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                              <p className="text-caption tabular-nums text-encarte">
                                {t('ratedOfTotal', {
                                  rated: comparison.ratingCount,
                                  total: groupScore?.memberCount ?? progress.length,
                                })}
                              </p>

                              {stdDevText ? (
                                <p className="text-caption tabular-nums text-papel/90">
                                  {stdDevText}
                                </p>
                              ) : (
                                <p className="text-caption text-encarte">
                                  {t('onlyOneScoreSoFar')}
                                </p>
                              )}
                            </div>

                            {missingGroupScoreHint ? (
                              <p className="text-caption text-encarte">{missingGroupScoreHint}</p>
                            ) : null}
                          </div>

                          <DotPlot
                            points={comparison.ratings.map((item) => ({
                              id: item.reviewId,
                              userId: item.userId,
                              username: item.username,
                              displayName: item.displayName,
                              avatarUrl: item.avatarUrl,
                              avatarColor: item.avatarColor,
                              score: item.score,
                              isViewer: item.userId === session.user.id,
                            }))}
                            mean={groupScoreSummary ? groupScoreSummary.exactMean : null}
                            stdDev={comparison.stdDev}
                            groupName={group.name}
                          />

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

                        {/* Pending members (if any) */}
                        {pendingMembers.length > 0 ? (
                          <section
                            aria-label={
                              round.state === 'open' ? t('pendingOpenAria') : t('pendingClosedAria')
                            }
                            className="space-y-2.5 border-t border-linha pt-5"
                          >
                            <h2 className="text-caption font-semibold text-encarte">
                              {round.state === 'open'
                                ? t('pendingOpenHeading')
                                : t('pendingClosedHeading')}
                            </h2>
                            <ul className="flex flex-wrap gap-2">
                              {pendingMembers.map((member) => (
                                <li
                                  key={member.userId}
                                  className="inline-flex items-center gap-2 rounded-pill border border-linha bg-vinil px-3 py-1.5"
                                >
                                  <Avatar
                                    name={member.displayName}
                                    src={member.avatarUrl}
                                    color={member.avatarColor}
                                    size="sm"
                                    decorative
                                  />
                                  <span className="text-caption text-encarte">
                                    {member.displayName}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </section>
                        ) : null}
                      </>
                    }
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
                    {!viewerHasReviewed ? (
                      <Link
                        href={`/album/${round.album.id}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                      >
                        {t('rateAlbumCta')}
                      </Link>
                    ) : null}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </TranslationsProvider>
  );
}
