import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DotPlot } from '@/components/match/dot-plot';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { getAlbumPageData, getAlbumRow, isUuid } from '@/lib/data/albums';
import { getViewerGroupsForAlbum } from '@/lib/data/groups';
import { buildAlbumGroupComparisonFromReviews } from '@/lib/data/match';
import { getOpenRoundsForAlbum } from '@/lib/data/rounds';
import { getGroupReviewsSocial } from '@/lib/data/social';
import { getSessionIdentity } from '@/lib/supabase/server';
import { canManageGroup } from '@/lib/domain/group';
import { formatStdDev } from '@/lib/domain/match';
import { formatReviewDatePtBr, formatTrackDuration } from '@/lib/domain/review';
import { REACTION_KINDS } from '@/lib/domain/social';
import { buildStreamingLinks } from '@/lib/domain/streaming';
import { AlbumActions } from './album-actions';
import { ReviewComposer } from './review-composer';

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
  const [{ id }, session] = await Promise.all([params, getSessionIdentity()]);
  if (!isUuid(id)) {
    return { title: 'Disco não encontrado' };
  }

  if (!session) {
    return { title: 'Disco' };
  }

  const album = await getAlbumRow(session.supabase, id);
  if (!album) {
    return { title: 'Disco não encontrado' };
  }

  return {
    title: `${album.title} — ${album.artist}`,
  };
}

export default async function AlbumPage({ params, searchParams }: AlbumPageProps) {
  const [session, { id }, query] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
  ]);
  if (!session) {
    redirect('/login');
  }

  const [pageData, viewerGroups, openRounds] = await Promise.all([
    getAlbumPageData(session.supabase, id, session.user.id),
    getViewerGroupsForAlbum(session.supabase, session.user.id, id),
    getOpenRoundsForAlbum(session.supabase, id),
  ]);

  if (!pageData) {
    notFound();
  }

  const { album, tracks, genres, stats, viewerReview, otherReviews, inQueue, pinnedPosition } =
    pageData;

  const allVisibleReviews = viewerReview ? [viewerReview, ...otherReviews] : otherReviews;
  const reviewerIdSet = new Set<string>(allVisibleReviews.map((rev) => rev.userId));

  // Show group comparison for viewer groups that either contain this album or have members who rated it.
  const comparisonGroups = [...viewerGroups]
    .filter(
      (group) =>
        group.hasAlbum || group.memberIds.some((memberId) => reviewerIdSet.has(memberId)),
    )
    .sort((a, b) => {
      if (a.hasAlbum !== b.hasAlbum) {
        return a.hasAlbum ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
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

  const groupSocialByReviewId =
    selectedGroup && groupComparison && groupComparison.ratings.length > 0
      ? await getGroupReviewsSocial(
          session.supabase,
          selectedGroup.id,
          groupComparison.ratings.map((item) => item.reviewId),
          session.user.id,
        )
      : {};
  const canModerateSelectedGroup = selectedGroup ? canManageGroup(selectedGroup.viewerRole) : false;

  const groupMemberIdsInComparison = new Set(
    (groupComparison?.ratings ?? []).map((item) => item.userId),
  );
  const nonGroupOtherReviews = groupComparison
    ? otherReviews.filter((review) => !groupMemberIdsInComparison.has(review.userId))
    : otherReviews;

  const groupStdDevText =
    groupComparison && groupComparison.ratingCount >= 2
      ? formatStdDev(groupComparison.stdDev)
      : null;

  const streaming = buildStreamingLinks({
    title: album.title,
    artist: album.artist,
    deezerUrl: album.deezer_url,
  });

  const displayTrackCount = tracks.length > 0 ? tracks.length : album.track_count;
  const trackCountLabel = displayTrackCount === 1 ? '1 faixa' : `${displayTrackCount} faixas`;
  const reviewCountLabel = stats.reviewCount === 1 ? 'avaliação' : 'avaliações';

  const discNumbers = Array.from(new Set(tracks.map((track) => track.disc_number))).sort(
    (a, b) => a - b,
  );
  const showDiscHeadings = discNumbers.length > 1;

  return (
    <div className="space-y-8">
      <header className="space-y-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Cover
            src={album.cover_url}
            alt={`Capa de ${album.title}`}
            size="lg"
            seed={`${album.artist}-${album.title}`}
            className="h-36 w-36 sm:h-44 sm:w-44"
          />

          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="display-condensed text-headline text-papel">{album.title}</h1>
            <p className="text-sub text-papel/90">{album.artist}</p>
            {album.year ? (
              <p className="pt-1 text-caption tabular-nums text-encarte">{album.year}</p>
            ) : null}
            <p className="text-caption tabular-nums text-encarte">{trackCountLabel}</p>

            {genres.length > 0 ? (
              <ul aria-label="Gêneros" className="flex flex-wrap gap-1.5 pt-2">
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

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={streaming.deezer}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
            >
              Ouvir no Deezer
            </a>
            <a
              href={streaming.spotify}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
            >
              Spotify
            </a>
            <a
              href={streaming.youtubeMusic}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
            >
              YouTube Music
            </a>
          </div>

          <AlbumActions
            key={`${album.id}-${inQueue}-${Boolean(viewerReview)}-${pinnedPosition ?? 'none'}`}
            albumId={album.id}
            albumTitle={album.title}
            initialInQueue={inQueue}
            hasReview={Boolean(viewerReview)}
            initialPinnedPosition={pinnedPosition}
            initialGroups={viewerGroups}
          />
        </div>
      </header>

      {/* Album stats */}
      <section aria-label="Estatísticas do disco" className="border-t border-linha pt-5">
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
          <div className="flex items-baseline gap-2.5">
            <Score
              value={stats.averageScore !== null ? Math.round(stats.averageScore * 10) / 10 : null}
              size="md"
              tone="other"
            />
            <span className="text-caption text-encarte">
              {stats.averageScore !== null
                ? 'média'
                : 'Sem média ainda'}
            </span>
          </div>

          <p className="text-body text-encarte">
            <strong className="font-semibold tabular-nums text-papel">{stats.reviewCount}</strong>{' '}
            {reviewCountLabel}
          </p>
        </div>
      </section>

      {/* Viewer review composer */}
      <ReviewComposer
        key={album.id}
        albumId={album.id}
        albumTitle={album.title}
        tracks={tracks}
        initialReview={viewerReview}
        openRounds={openRounds}
      />

      {/* Group comparison (dot plot, mean, std dev, and group members' reviews) */}
      {selectedGroup && groupComparison ? (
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
                Notas no grupo
              </h2>
              <Link
                href={`/grupos/${selectedGroup.id}`}
                className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto transition-colors hover:text-contraponto/80"
              >
                {selectedGroup.name}
              </Link>
            </div>

            {comparisonGroups.length > 1 ? (
              <nav aria-label="Escolher grupo para comparar" className="flex flex-wrap gap-2">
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
                          : 'border-linha bg-vinil text-encarte hover:border-encarte hover:text-papel',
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
            (() => {
              const selectedOpenRound =
                openRounds.find((round) => round.groupId === selectedGroup.id) ?? null;
              if (selectedOpenRound && !viewerReview) {
                return (
                  <div className="space-y-3">
                    <p className="max-w-[60ch] text-body text-encarte">
                      As notas de {selectedGroup.name} estão ocultas na Rodada{' '}
                      {selectedOpenRound.roundNumber} até você publicar a sua ou a rodada fechar.
                    </p>
                    <Link
                      href={`/grupos/${selectedOpenRound.groupId}/rodadas/${selectedOpenRound.roundNumber}`}
                      className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto hover:text-contraponto/80"
                    >
                      Abrir Rodada {selectedOpenRound.roundNumber}
                    </Link>
                  </div>
                );
              }
              return (
                <p className="max-w-[60ch] text-body text-encarte">
                  Nenhum membro de {selectedGroup.name} avaliou este disco ainda.
                </p>
              );
            })()
          ) : (
            <>
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <div className="flex items-baseline gap-2.5">
                  <Score
                    value={
                      groupComparison.mean !== null
                        ? Math.round(groupComparison.mean * 10) / 10
                        : null
                    }
                    size="md"
                    tone="contraponto"
                  />
                  <span className="text-caption text-encarte">média do grupo</span>
                </div>

                <p className="text-caption tabular-nums text-encarte">
                  {groupComparison.ratingCount} de {groupComparison.memberCount} avaliaram
                </p>

                {groupStdDevText ? (
                  <p className="text-caption tabular-nums text-papel/90">{groupStdDevText}</p>
                ) : (
                  <p className="text-caption text-encarte">Só 1 nota no grupo até agora</p>
                )}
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
                mean={groupComparison.mean}
                stdDev={groupComparison.stdDev}
                groupName={selectedGroup.name}
              />

              <List aria-label={`Avaliações de ${selectedGroup.name}`}>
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
                                  (você)
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-caption text-encarte">
                              @{review.username}
                            </p>
                            <p className="text-caption text-encarte/80">
                              {formatReviewDatePtBr(review.createdAt)}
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
                          Faixa favorita:{' '}
                          <span className="text-papel">{review.favoriteTrackTitle}</span>
                        </p>
                      ) : null}

                      {review.tags.length > 0 ? (
                        <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
                          {review.tags.map((tag) => (
                            <li
                              key={tag}
                              className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                            >
                              {tag}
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
            {groupComparison ? 'Outras avaliações' : 'Avaliações'}
          </h2>

          {nonGroupOtherReviews.length === 0 ? (
            <p className="max-w-[60ch] text-body text-encarte">
              {viewerReview
                ? 'Ninguém mais avaliou este disco ainda.'
                : 'Nenhuma avaliação por aqui ainda. Seja a primeira pessoa a dar nota.'}
            </p>
          ) : (
            <List aria-label="Avaliações de outros usuários">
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
                          {formatReviewDatePtBr(review.createdAt)}
                        </p>
                      </div>
                    </Link>

                    <Score value={review.score} size="md" tone="other" className="shrink-0" />
                  </div>

                  {review.favoriteTrackTitle ? (
                    <p className="text-caption text-encarte">
                      Faixa favorita:{' '}
                      <span className="text-papel">{review.favoriteTrackTitle}</span>
                    </p>
                  ) : null}

                  {review.tags.length > 0 ? (
                    <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
                      {review.tags.map((tag) => (
                        <li
                          key={tag}
                          className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                        >
                          {tag}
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

      {/* Tracklist */}
      <section aria-labelledby="album-tracks-heading" className="space-y-4 border-t border-linha pt-6">
        <h2 id="album-tracks-heading" className="text-sub font-semibold text-papel">
          Faixas
        </h2>

        {tracks.length === 0 ? (
          <p className="text-body text-encarte">Nenhuma faixa disponível para este disco.</p>
        ) : (
          <div className="space-y-5">
            {discNumbers.map((discNumber) => {
              const discTracks = tracks.filter((track) => track.disc_number === discNumber);
              return (
                <div key={discNumber} className="space-y-2">
                  {showDiscHeadings ? (
                    <h3 className="text-caption font-semibold text-encarte">Disco {discNumber}</h3>
                  ) : null}

                  <ol className="divide-y divide-linha">
                    {discTracks.map((track) => (
                      <li
                        key={track.id}
                        className="flex items-baseline justify-between gap-3 py-2.5"
                      >
                        <div className="flex min-w-0 items-baseline gap-3">
                          <span className="w-7 shrink-0 text-right text-caption tabular-nums text-encarte">
                            {track.position}
                          </span>
                          <span className="min-w-0 break-words text-body text-papel">
                            {track.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-caption tabular-nums text-encarte">
                          {formatTrackDuration(track.duration_s)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
