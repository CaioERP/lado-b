import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DotPlot } from '@/components/match/dot-plot';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { getAlbumView } from '@/lib/data/album-view';
import { getAlbumRow, isUuid } from '@/lib/data/albums';
import { shouldAutoOpenRatingSheet } from '@/lib/domain/rating-sheet';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { AlbumActions } from './album-actions';
import { AlbumHeaderScore, AlbumRatingNotice, AlbumRatingProvider } from './album-rating-context';
import { AlbumReviewRow } from './album-review-row';
import { AlbumTracklistPlacement } from './album-tracklist-placement';
import { FriendsScoresGate } from './friends-scores-gate';

export const dynamic = 'force-dynamic';

interface AlbumPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export async function generateMetadata({ params }: AlbumPageProps): Promise<Metadata> {
  const [{ id }, session, t] = await Promise.all([
    params,
    getSessionIdentity(),
    getTranslations('album'),
  ]);
  if (!isUuid(id)) {
    return { title: t('metadataNotFound') };
  }

  if (!session) {
    return { title: t('metadataFallback') };
  }

  const album = await getAlbumRow(session.supabase, id);
  if (!album) {
    return { title: t('metadataNotFound') };
  }

  return {
    title: `${album.title} — ${album.artist}`,
  };
}

export default async function AlbumPage({ params, searchParams }: AlbumPageProps) {
  const [session, { id }, query, locale] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login');
  }

  const t = getTranslator(locale, 'album');
  const tReview = getTranslator(locale, 'review');

  const view = await getAlbumView(session.supabase, id, session.user.id, locale, {
    grupo: firstParam(query.grupo).trim(),
    faixa: firstParam(query.faixa).trim(),
    t: firstParam(query.t),
    d: firstParam(query.d),
  });

  if (!view) {
    notFound();
  }

  const {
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
    highlightTrackId,
    hasVisibleOtherRatings,
    gateRaters,
    gateRatedCount,
    headerMetaLine,
    globalAverageInlineLabel,
    artistDeezerId,
    resolvedMentions,
  } = view;

  const { album, tracks, trackRatings, viewerReview, inQueue, pinnedPosition, pinnedTrackIds } =
    pageData;
  const {
    comparisonGroups,
    selectedGroup,
    groupComparison,
    selectedOpenRound,
    isSelectedGroupBlind,
    showGroupSection,
  } = comparison;

  const initialOpenSheet = shouldAutoOpenRatingSheet(query.avaliar);
  const now = new Date();

  const tracklistElement = (
    <AlbumTracklistPlacement
      key={`tracklist-${album.id}`}
      albumId={album.id}
      tracks={tracks}
      initialRatings={trackRatings}
      initialPinnedTrackIds={pinnedTrackIds}
      highlightTrackId={highlightTrackId}
    />
  );

  return (
    <TranslationsProvider namespaces={['album', 'review', 'social', 'cards']}>
      <AlbumRatingProvider
        key={`rating-${album.id}`}
        viewerId={session.user.id}
        albumId={album.id}
        albumTitle={album.title}
        initialReview={viewerReview}
        initialOpenSheet={initialOpenSheet}
        openRounds={openRounds}
        tracks={tracks}
        trackRatings={trackRatings}
        pinnedTrackIds={pinnedTrackIds}
        initialDerivedFavoriteTrack={derivedFavoriteTrack}
      >
        <div className="space-y-6 pb-20 lg:pb-0">
          <header className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-start gap-4 sm:gap-5">
                <Cover
                  src={album.cover_url}
                  alt={t('coverAlt', { title: album.title })}
                  size="lg"
                  seed={`${album.artist}-${album.title}`}
                  className="h-24 w-24 shrink-0 sm:h-36 sm:w-36"
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <h1 className="display-condensed text-title text-papel sm:text-headline">
                    {album.title}
                  </h1>
                  <p className="text-body text-papel/90 sm:text-sub">
                    {artistDeezerId ? (
                      <Link
                        href={`/artista/${artistDeezerId}`}
                        className="inline-block py-0.5 underline-offset-4 transition-colors hover:text-agulha hover:underline"
                      >
                        {album.artist}
                      </Link>
                    ) : (
                      album.artist
                    )}
                  </p>
                  <p className="pt-0.5 text-caption tabular-nums text-encarte">{headerMetaLine}</p>
                </div>
              </div>

              <AlbumHeaderScore />
            </div>

            <AlbumActions
              key={`${album.id}-${inQueue}-${pinnedPosition ?? 'none'}`}
              albumId={album.id}
              albumTitle={album.title}
              streaming={streaming}
              initialInQueue={inQueue}
              initialPinnedPosition={pinnedPosition}
              initialGroups={viewerGroups}
            />
          </header>

          <AlbumRatingNotice />

          {/* Open round banner directly below the header when the viewer has not rated yet */}
          {!viewerReview && openRounds.length > 0 ? (
            <div
              data-testid="album-open-round-banner"
              className="space-y-1.5 rounded-control border border-contraponto/40 bg-capa px-4 py-3"
            >
              {openRounds.map((round) => (
                <p key={round.roundId} className="text-caption text-papel">
                  {tReview('openRoundBannerFull', {
                    roundNumber: round.roundNumber,
                    groupName: round.groupName,
                  })}
                </p>
              ))}
            </div>
          ) : null}

          {/* Before rating: track preview sits right below header (and round banner). On xl+, portaled to right rail. */}
          {!viewerReview ? tracklistElement : null}

          {/* Blind-round notice stays directly visible and never bypasses server blind rules */}
          {isSelectedGroupBlind && selectedGroup && selectedOpenRound ? (
            <section
              aria-labelledby="album-group-comparison-heading"
              className="space-y-3 border-t border-linha pt-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="album-group-comparison-heading"
                  className="text-sub font-semibold text-papel"
                >
                  {t('groupScoresHeading')}
                </h2>
                <Link
                  href={`/grupos/${selectedGroup.id}`}
                  className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto transition-colors hover:text-contraponto/80"
                >
                  {selectedGroup.name}
                </Link>
              </div>
              <p className="max-w-[60ch] text-body text-encarte">
                {t('blindRoundNotice', {
                  groupName: selectedGroup.name,
                  roundNumber: selectedOpenRound.roundNumber,
                })}
              </p>
              <Link
                href={`/grupos/${selectedOpenRound.groupId}/rodadas/${selectedOpenRound.roundNumber}`}
                className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto hover:text-contraponto/80"
              >
                {t('openRoundLink', { roundNumber: selectedOpenRound.roundNumber })}
              </Link>
            </section>
          ) : null}

          {/* Friends' scores and reviews (hidden behind opt-in gate before viewer rates) */}
          <FriendsScoresGate
            key={`gate-${album.id}-${Boolean(viewerReview)}`}
            hasViewerReview={Boolean(viewerReview)}
            hasVisibleOtherRatings={hasVisibleOtherRatings}
            raters={gateRaters}
            ratedCount={gateRatedCount}
          >
            {/* Group comparison comes first, with small "média geral" beside the group score */}
            {showGroupSection && selectedGroup && groupComparison ? (
              <section
                aria-labelledby="album-group-comparison-heading"
                className="space-y-5 border-t border-linha pt-6"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2
                      id="album-group-comparison-heading"
                      className="text-sub font-semibold text-papel"
                    >
                      {t('groupScoresHeading')}
                    </h2>
                    <Link
                      href={`/grupos/${selectedGroup.id}`}
                      className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto transition-colors hover:text-contraponto/80"
                    >
                      {selectedGroup.name}
                    </Link>
                  </div>

                  {comparisonGroups.length > 1 ? (
                    <nav aria-label={t('chooseGroupAria')} className="flex flex-wrap gap-2">
                      {comparisonGroups.map((group) => {
                        const isActive = group.id === selectedGroup.id;
                        return (
                          <Link
                            key={group.id}
                            href={`/album/${album.id}?grupo=${group.id}`}
                            aria-current={isActive ? 'true' : undefined}
                            className={[
                              'inline-flex min-h-11 items-center rounded-pill border px-3.5 py-2 text-caption font-semibold transition-colors',
                              isActive
                                ? 'border-contraponto bg-capa text-contraponto'
                                : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                            ].join(' ')}
                          >
                            {group.name}
                          </Link>
                        );
                      })}
                    </nav>
                  ) : null}
                </div>

                {groupComparison.ratingCount === 0 ? (
                  <div className="space-y-2">
                    <p className="max-w-[60ch] text-body text-encarte">
                      {t('groupNoRatingsYet', { groupName: selectedGroup.name })}
                    </p>
                    {globalAverageInlineLabel ? (
                      <p
                        data-testid="album-global-average"
                        className="text-caption tabular-nums text-encarte"
                      >
                        {globalAverageInlineLabel}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      {groupScoreSummary ? (
                        <GroupScoreBadge
                          groupScore={groupScoreSummary}
                          variant="prominent"
                          subtitle={t('groupAverageSubtitle')}
                          className="flex-1"
                        />
                      ) : (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                            <p className="text-caption tabular-nums text-encarte">
                              {t('groupRatedProgress', {
                                rated: groupComparison.ratingCount,
                                total: groupComparison.memberCount,
                              })}
                            </p>

                            {groupStdDevText ? (
                              <p className="text-caption tabular-nums text-papel/90">
                                {groupStdDevText}
                              </p>
                            ) : (
                              <p className="text-caption text-encarte">{t('groupSingleRating')}</p>
                            )}
                          </div>

                          {missingGroupScoreHint ? (
                            <p className="text-caption text-encarte">{missingGroupScoreHint}</p>
                          ) : null}
                        </div>
                      )}

                      {globalAverageInlineLabel ? (
                        <p
                          data-testid="album-global-average"
                          className="shrink-0 text-caption tabular-nums text-encarte"
                        >
                          {globalAverageInlineLabel}
                        </p>
                      ) : null}
                    </div>

                    <DotPlot
                      points={groupComparison.ratings.map((item) => ({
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
                      stdDev={groupComparison.stdDev}
                      groupName={selectedGroup.name}
                    />

                    <List aria-label={t('groupReviewsAria', { groupName: selectedGroup.name })}>
                      {groupRows.map((row) => (
                        <AlbumReviewRow
                          key={row.reviewId}
                          row={row}
                          locale={locale}
                          now={now}
                          resolvedMentions={resolvedMentions}
                          youSuffix={t('youSuffix')}
                          favoriteTrackLabel={t('favoriteTrackLabel')}
                          tagsAria={t('tagsAria')}
                          social={{
                            groupId: selectedGroup.id,
                            viewerId: session.user.id,
                            canModerate: canModerateSelectedGroup,
                            albumId: album.id,
                          }}
                        />
                      ))}
                    </List>
                  </>
                )}
              </section>
            ) : null}

            {/* After rating: track preview sits below group scores and before Other reviews. On xl+, portaled to right rail. */}
            {viewerReview ? tracklistElement : null}

            {/* Other users' reviews (or all visible reviews including viewer's when there is no group section) */}
            {!showGroupSection || otherRows.length > 0 ? (
              <section
                aria-labelledby="album-reviews-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="album-reviews-heading" className="text-sub font-semibold text-papel">
                    {showGroupSection ? t('otherReviewsHeading') : t('reviewsHeading')}
                  </h2>

                  {!showGroupSection && globalAverageInlineLabel ? (
                    <p
                      data-testid="album-global-average"
                      className="text-caption tabular-nums text-encarte"
                    >
                      {globalAverageInlineLabel}
                    </p>
                  ) : null}
                </div>

                {otherRows.length === 0 ? (
                  <p className="max-w-[60ch] text-body text-encarte">
                    {viewerReview ? t('noOtherReviewsWithYours') : t('noReviewsBeFirst')}
                  </p>
                ) : (
                  <List aria-label={t('otherReviewsListAria')}>
                    {otherRows.map((row) => (
                      <AlbumReviewRow
                        key={row.reviewId}
                        row={row}
                        locale={locale}
                        now={now}
                        resolvedMentions={resolvedMentions}
                        youSuffix={t('youSuffix')}
                        favoriteTrackLabel={t('favoriteTrackLabel')}
                        tagsAria={t('tagsAria')}
                      />
                    ))}
                  </List>
                )}
              </section>
            ) : null}
          </FriendsScoresGate>
        </div>
      </AlbumRatingProvider>
    </TranslationsProvider>
  );
}
