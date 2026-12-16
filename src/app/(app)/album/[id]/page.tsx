import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { DotPlot } from '@/components/match/dot-plot';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { fetchDeezerAlbumSummary } from '@/lib/catalog/deezer';
import {
  backfillAlbumDeezerArtistIds,
  getAlbumPageData,
  getAlbumRow,
  isUuid,
} from '@/lib/data/albums';
import { getViewerGroupsForAlbum } from '@/lib/data/groups';
import { buildAlbumGroupComparisonFromReviews } from '@/lib/data/match';
import { getOpenRoundsForAlbum } from '@/lib/data/rounds';
import { getGroupReviewsSocial } from '@/lib/data/social';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import { getSessionIdentity } from '@/lib/supabase/server';
import { resolveAlbumYear } from '@/lib/domain/album';
import { canManageGroup } from '@/lib/domain/group';
import {
  computeGroupScore,
  MIN_GROUP_SCORE_MEMBERS,
  toGroupScoreSummary,
} from '@/lib/domain/group-score';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import { POLEMICA_STDDEV_THRESHOLD } from '@/lib/domain/round';
import { REACTION_KINDS } from '@/lib/domain/social';
import { buildStreamingLinks } from '@/lib/domain/streaming';
import { matchTrackForHint, parseTrackHintParams } from '@/lib/domain/track-match';
import { deriveViewerFavoriteTrack, formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { intlLocale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { AlbumActions } from './album-actions';
import { FriendsScoresGate } from './friends-scores-gate';
import { ReviewComposer } from './review-composer';
import { TracklistSection } from './tracklist-section';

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

  const [pageData, viewerGroups, openRounds] = await Promise.all([
    getAlbumPageData(session.supabase, id, session.user.id),
    getViewerGroupsForAlbum(session.supabase, session.user.id, id),
    getOpenRoundsForAlbum(session.supabase, id),
  ]);

  if (!pageData) {
    notFound();
  }

  const {
    album,
    tracks,
    trackRatings,
    genres,
    stats,
    viewerReview,
    otherReviews,
    inQueue,
    pinnedPosition,
    pinnedTrackIds,
  } = pageData;

  const allVisibleReviews = viewerReview ? [viewerReview, ...otherReviews] : otherReviews;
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

  const requestedGroupId = firstParam(query.grupo).trim();
  const selectedGroup =
    comparisonGroups.find((group) => group.id === requestedGroupId) ?? comparisonGroups[0] ?? null;

  // Derived from the already-loaded RLS-filtered reviews + group membership (avoids an extra RT).
  const groupComparison = selectedGroup
    ? buildAlbumGroupComparisonFromReviews(
        selectedGroup.id,
        selectedGroup.memberIds,
        selectedGroup.memberCount,
        allVisibleReviews,
      )
    : null;

  const [groupSocialByReviewId, artistDeezerId] = await Promise.all([
    selectedGroup && groupComparison && groupComparison.ratings.length > 0
      ? getGroupReviewsSocial(
          session.supabase,
          selectedGroup.id,
          groupComparison.ratings.map((item) => item.reviewId),
          session.user.id,
        )
      : Promise.resolve<Awaited<ReturnType<typeof getGroupReviewsSocial>>>({}),
    (async (): Promise<number | null> => {
      if (album.deezer_artist_id !== null) {
        return album.deezer_artist_id;
      }
      if (album.deezer_id <= 0) {
        return null;
      }
      try {
        const summaryRes = await fetchDeezerAlbumSummary(album.deezer_id);
        if (!summaryRes.ok || !summaryRes.data.artistDeezerId) {
          return null;
        }
        const resolvedArtistId = summaryRes.data.artistDeezerId;
        const backfillPromise = backfillAlbumDeezerArtistIds([
          { albumId: album.id, deezerArtistId: resolvedArtistId },
        ]).catch(() => undefined);
        try {
          after(() => backfillPromise);
        } catch {
          void backfillPromise;
        }
        // Best-effort brief settle so an immediate click into /artista/{id} sees the backfilled row,
        // without ever blocking or failing the album page.
        await Promise.race([
          backfillPromise,
          new Promise<void>((resolve) => {
            setTimeout(resolve, 400);
          }),
        ]);
        return resolvedArtistId;
      } catch {
        return null;
      }
    })(),
  ]);
  const canModerateSelectedGroup = selectedGroup ? canManageGroup(selectedGroup.viewerRole) : false;

  const groupMemberIdsInComparison = new Set(
    (groupComparison?.ratings ?? []).map((item) => item.userId),
  );
  const nonGroupOtherReviews = groupComparison
    ? otherReviews.filter((review) => !groupMemberIdsInComparison.has(review.userId))
    : otherReviews;

  const groupStdDevText = (() => {
    const stdDev = groupComparison?.stdDev ?? null;
    if (
      !groupComparison ||
      groupComparison.ratingCount < 2 ||
      stdDev === null ||
      !Number.isFinite(stdDev) ||
      stdDev < 0
    ) {
      return null;
    }
    if (stdDev + 1e-9 >= POLEMICA_STDDEV_THRESHOLD) {
      return t('stdDevSplit');
    }
    if (stdDev < 1.0) {
      return t('stdDevClose');
    }
    return t('stdDevVaried');
  })();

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
    tracks.map((t) => ({
      id: t.id,
      title: t.title,
      discNumber: t.disc_number,
      position: t.position,
    })),
    viewerTrackScores,
  );

  // Resolve optional song-search landing hint (`?faixa=<deezerTrackId|uuid>&t=<title>&d=<durationS>`).
  const rawFaixaParam = firstParam(query.faixa).trim();
  let highlightTrackId: string | null = null;
  if (rawFaixaParam && isUuid(rawFaixaParam) && tracks.some((tr) => tr.id === rawFaixaParam)) {
    highlightTrackId = rawFaixaParam;
  } else {
    const trackHint = parseTrackHintParams({
      faixa: rawFaixaParam,
      t: firstParam(query.t),
      d: firstParam(query.d),
    });
    if (trackHint) {
      const matchedId = matchTrackForHint(
        tracks.map((tr) => ({
          id: tr.id,
          deezerId: tr.deezer_id,
          title: tr.title,
          durationS: tr.duration_s,
        })),
        trackHint,
      );
      highlightTrackId = matchedId;

      if (matchedId && trackHint.deezerTrackId !== null) {
        const matchedTrack = tracks.find((tr) => tr.id === matchedId);
        if (matchedTrack && matchedTrack.deezer_id === null) {
          try {
            const admin = createCatalogAdminClient();
            if (admin) {
              await admin
                .from('tracks')
                .update({ deezer_id: trackHint.deezerTrackId })
                .eq('id', matchedTrack.id)
                .is('deezer_id', null);
            }
          } catch {
            // Lazy deezer_id backfill is best-effort and must never fail page render.
          }
        }
      }
    }
  }

  const selectedOpenRound = selectedGroup
    ? (openRounds.find((round) => round.groupId === selectedGroup.id) ?? null)
    : null;
  const isSelectedGroupBlind = Boolean(
    selectedGroup &&
    groupComparison &&
    groupComparison.ratingCount === 0 &&
    selectedOpenRound &&
    !viewerReview,
  );

  const hasVisibleOtherRatings =
    !viewerReview &&
    (stats.reviewCount > 0 ||
      (groupComparison !== null && groupComparison.ratingCount > 0) ||
      nonGroupOtherReviews.length > 0);

  const displayYear = resolveAlbumYear(album);
  const displayTrackCount = tracks.length > 0 ? tracks.length : album.track_count;
  const trackCountLabel = t('trackCount', { count: displayTrackCount });
  const reviewCountLabel = t('reviewCountUnit', { count: stats.reviewCount });
  const now = new Date();

  return (
    <TranslationsProvider namespaces={['album', 'review', 'social', 'cards']}>
      <div className="space-y-6">
        <header className="space-y-3.5">
          <div className="flex items-start gap-4 sm:gap-5">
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
              <p className="pt-0.5 text-caption tabular-nums text-encarte">
                {displayYear ? `${displayYear}, ${trackCountLabel}` : trackCountLabel}
              </p>

              {genres.length > 0 ? (
                <ul aria-label={t('genresAria')} className="flex flex-wrap gap-1.5 pt-1">
                  {genres.slice(0, 5).map((genre) => (
                    <li
                      key={genre.id}
                      className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                    >
                      {genre.name}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <AlbumActions
            key={`${album.id}-${inQueue}-${Boolean(viewerReview)}-${pinnedPosition ?? 'none'}`}
            albumId={album.id}
            albumTitle={album.title}
            streaming={streaming}
            initialInQueue={inQueue}
            hasReview={Boolean(viewerReview)}
            initialPinnedPosition={pinnedPosition}
            initialGroups={viewerGroups}
          />
        </header>

        {/* Tracklist (collapsed by default) with optional per-track ratings */}
        <TracklistSection
          key={`tracklist-${album.id}`}
          albumId={album.id}
          tracks={tracks}
          initialRatings={trackRatings}
          initialPinnedTrackIds={pinnedTrackIds}
          canRate
          highlightTrackId={highlightTrackId}
        />

        {/* Viewer review composer */}
        <ReviewComposer
          key={`composer-${album.id}`}
          albumId={album.id}
          albumTitle={album.title}
          initialReview={viewerReview}
          openRounds={openRounds}
          derivedFavoriteTrack={derivedFavoriteTrack}
        />

        {/* Blind-round notice stays directly visible and never bypasses server blind rules */}
        {isSelectedGroupBlind && selectedGroup && selectedOpenRound ? (
          <section
            aria-labelledby="album-group-comparison-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="album-group-comparison-heading" className="text-sub font-semibold text-papel">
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

        {/* Friends' scores, stats, and reviews (hidden behind opt-in gate before viewer rates) */}
        <FriendsScoresGate
          key={`gate-${album.id}-${Boolean(viewerReview)}`}
          hasViewerReview={Boolean(viewerReview)}
          hasVisibleOtherRatings={hasVisibleOtherRatings}
        >
          {/* Album stats */}
          {stats.reviewCount > 0 || viewerReview ? (
            <section aria-label={t('statsAria')} className="border-t border-linha pt-5">
              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
                <div className="flex items-baseline gap-2.5">
                  <Score
                    value={
                      stats.averageScore !== null ? Math.round(stats.averageScore * 10) / 10 : null
                    }
                    size="md"
                    tone="other"
                  />
                  <span className="text-caption text-encarte">
                    {stats.averageScore !== null ? t('averageLabel') : t('noAverageYet')}
                  </span>
                </div>

                <p className="text-body text-encarte">
                  <strong className="font-semibold tabular-nums text-papel">
                    {stats.reviewCount}
                  </strong>{' '}
                  {reviewCountLabel}
                </p>
              </div>
            </section>
          ) : null}

          {/* Group comparison (dot plot, mean, std dev, and group members' reviews) */}
          {selectedGroup && groupComparison && !isSelectedGroupBlind ? (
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
                <p className="max-w-[60ch] text-body text-encarte">
                  {t('groupNoRatingsYet', { groupName: selectedGroup.name })}
                </p>
              ) : (
                <>
                  {groupScoreSummary ? (
                    <GroupScoreBadge
                      groupScore={groupScoreSummary}
                      variant="prominent"
                      subtitle={t('groupAverageSubtitle')}
                    />
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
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
                    {groupComparison.ratings.map((review) => {
                      const isViewer = review.userId === session.user.id;
                      return (
                        <li
                          key={review.reviewId}
                          id={`review-${review.reviewId}`}
                          className="space-y-2.5 py-4"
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
                                      {t('youSuffix')}
                                    </span>
                                  ) : null}
                                </p>
                                <p className="truncate text-caption text-encarte">
                                  @{review.username}
                                </p>
                                <p className="text-caption text-encarte/80">
                                  {formatReviewDatePtBr(review.createdAt, now, locale)}
                                </p>
                              </div>
                            </Link>

                            <Score
                              value={review.score}
                              size="md"
                              tone={isViewer ? 'mine' : 'contraponto'}
                              className="shrink-0"
                            />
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
                              {review.body}
                            </p>
                          ) : null}

                          <ReviewSocialBar
                            key={`${selectedGroup.id}-${review.reviewId}`}
                            groupId={selectedGroup.id}
                            reviewId={review.reviewId}
                            viewerId={session.user.id}
                            canModerate={canModerateSelectedGroup}
                            albumId={album.id}
                            initialSocial={
                              groupSocialByReviewId[review.reviewId] ?? {
                                reactions: REACTION_KINDS.map((kind) => ({
                                  kind,
                                  count: 0,
                                  reactedByViewer: false,
                                })),
                                comments: [],
                              }
                            }
                          />
                        </li>
                      );
                    })}
                  </List>
                </>
              )}
            </section>
          ) : null}

          {/* Other users' reviews (outside the selected group, or all other reviews when no group section) */}
          {!groupComparison || nonGroupOtherReviews.length > 0 ? (
            <section
              aria-labelledby="album-reviews-heading"
              className="space-y-3 border-t border-linha pt-6"
            >
              <h2 id="album-reviews-heading" className="text-sub font-semibold text-papel">
                {groupComparison ? t('otherReviewsHeading') : t('reviewsHeading')}
              </h2>

              {nonGroupOtherReviews.length === 0 ? (
                <p className="max-w-[60ch] text-body text-encarte">
                  {viewerReview ? t('noOtherReviewsWithYours') : t('noReviewsBeFirst')}
                </p>
              ) : (
                <List aria-label={t('otherReviewsListAria')}>
                  {nonGroupOtherReviews.map((review) => (
                    <li key={review.id} className="space-y-2.5 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <Link
                          href={`/u/${review.author.username}`}
                          className="group flex min-h-11 min-w-0 items-center gap-3 rounded-control"
                        >
                          <Avatar
                            name={review.author.displayName}
                            src={review.author.avatarUrl}
                            color={review.author.avatarColor}
                            size="sm"
                            decorative
                          />
                          <div className="min-w-0">
                            <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                              {review.author.displayName}
                            </p>
                            <p className="truncate text-caption text-encarte">
                              @{review.author.username}
                            </p>
                            <p className="text-caption text-encarte/80">
                              {formatReviewDatePtBr(review.createdAt, now, locale)}
                            </p>
                          </div>
                        </Link>

                        <Score value={review.score} size="md" tone="other" className="shrink-0" />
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
                          {review.body}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </List>
              )}
            </section>
          ) : null}
        </FriendsScoresGate>
      </div>
    </TranslationsProvider>
  );
}
