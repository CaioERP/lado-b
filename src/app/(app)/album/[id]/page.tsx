import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { DotPlot } from '@/components/match/dot-plot';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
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
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getOpenRoundsForAlbum } from '@/lib/data/rounds';
import { getGroupReviewsSocial } from '@/lib/data/social';
import { resolveAlbumYear } from '@/lib/domain/album';
import { canManageGroup } from '@/lib/domain/group';
import {
  computeGroupScore,
  MIN_GROUP_SCORE_MEMBERS,
  toGroupScoreSummary,
} from '@/lib/domain/group-score';
import { shouldAutoOpenRatingSheet } from '@/lib/domain/rating-sheet';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import { POLEMICA_STDDEV_THRESHOLD } from '@/lib/domain/round';
import { formatAverageScore } from '@/lib/domain/score';
import { REACTION_KINDS } from '@/lib/domain/social';
import { buildStreamingLinks } from '@/lib/domain/streaming';
import { matchTrackForHint, parseTrackHintParams } from '@/lib/domain/track-match';
import { deriveViewerFavoriteTrack, formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { intlLocale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import { getSessionIdentity } from '@/lib/supabase/server';
import { AlbumActions } from './album-actions';
import { AlbumHeaderScore, AlbumRatingNotice, AlbumRatingProvider } from './album-rating-context';
import { AlbumTracklistPlacement } from './album-tracklist-placement';
import { FriendsScoresGate, type GateRaterAvatar } from './friends-scores-gate';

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

  const [groupSocialByReviewId, resolvedMentions, artistDeezerId] = await Promise.all([
    selectedGroup && groupComparison && groupComparison.ratings.length > 0
      ? getGroupReviewsSocial(
          session.supabase,
          selectedGroup.id,
          groupComparison.ratings.map((item) => item.reviewId),
          session.user.id,
        )
      : Promise.resolve<Awaited<ReturnType<typeof getGroupReviewsSocial>>>({}),
    resolveReviewMentionsForBodies(
      session.supabase,
      allVisibleReviews.map((rev) => rev.body),
    ),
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
  const showGroupSection = Boolean(selectedGroup && groupComparison && !isSelectedGroupBlind);

  const groupMemberIdsInComparison = new Set(
    showGroupSection ? (groupComparison?.ratings ?? []).map((item) => item.userId) : [],
  );
  const otherReviewsSectionItems = showGroupSection
    ? otherReviews.filter((review) => !groupMemberIdsInComparison.has(review.userId))
    : viewerReview
      ? [viewerReview, ...otherReviews]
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
    tracks.map((tr) => ({
      id: tr.id,
      title: tr.title,
      discNumber: tr.disc_number,
      position: tr.position,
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

  const hasVisibleOtherRatings =
    !viewerReview &&
    (stats.reviewCount > 0 ||
      (groupComparison !== null && groupComparison.ratingCount > 0) ||
      otherReviews.length > 0);

  // Avatars shown in the anti-anchoring gate (only from already RLS-visible reviews; zero scores).
  const gateRaters: GateRaterAvatar[] = (() => {
    if (showGroupSection && groupComparison && groupComparison.ratings.length > 0) {
      return groupComparison.ratings.map((item) => ({
        id: item.userId,
        displayName: item.displayName,
        avatarUrl: item.avatarUrl,
        avatarColor: item.avatarColor,
      }));
    }
    return otherReviews.map((review) => ({
      id: review.author.id,
      displayName: review.author.displayName,
      avatarUrl: review.author.avatarUrl,
      avatarColor: review.author.avatarColor,
    }));
  })();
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
                                <ReviewMentionText text={review.body} resolved={resolvedMentions} />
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

            {/* After rating: track preview sits below group scores and before Other reviews. On xl+, portaled to right rail. */}
            {viewerReview ? tracklistElement : null}

            {/* Other users' reviews (or all visible reviews including viewer's when there is no group section) */}
            {!showGroupSection || otherReviewsSectionItems.length > 0 ? (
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

                {otherReviewsSectionItems.length === 0 ? (
                  <p className="max-w-[60ch] text-body text-encarte">
                    {viewerReview ? t('noOtherReviewsWithYours') : t('noReviewsBeFirst')}
                  </p>
                ) : (
                  <List aria-label={t('otherReviewsListAria')}>
                    {otherReviewsSectionItems.map((review) => {
                      const isViewer = review.userId === session.user.id;
                      return (
                        <li key={review.id} id={`review-${review.id}`} className="space-y-2.5 py-4">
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
                                  {isViewer ? (
                                    <span className="ml-1.5 text-caption font-normal text-agulha">
                                      {t('youSuffix')}
                                    </span>
                                  ) : null}
                                </p>
                                <p className="truncate text-caption text-encarte">
                                  @{review.author.username}
                                </p>
                                <p className="text-caption text-encarte/80">
                                  {formatReviewDatePtBr(review.createdAt, now, locale)}
                                </p>
                              </div>
                            </Link>

                            <Score
                              value={review.score}
                              size="md"
                              tone={isViewer ? 'mine' : 'other'}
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
                              <ReviewMentionText text={review.body} resolved={resolvedMentions} />
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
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
