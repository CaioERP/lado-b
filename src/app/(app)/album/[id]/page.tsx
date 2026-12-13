import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { getAlbumPageData, isUuid } from '@/lib/data/albums';
import { getViewerGroupsForAlbum } from '@/lib/data/groups';
import { getCurrentSession } from '@/lib/data/profiles';
import { formatReviewDatePtBr, formatTrackDuration } from '@/lib/domain/review';
import { buildStreamingLinks } from '@/lib/domain/streaming';
import { AlbumActions } from './album-actions';
import { ReviewComposer } from './review-composer';

export const dynamic = 'force-dynamic';

interface AlbumPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: AlbumPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) {
    return { title: 'Disco não encontrado' };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { title: 'Disco' };
  }

  const { data: album } = await session.supabase
    .from('albums')
    .select('title, artist')
    .eq('id', id)
    .maybeSingle();

  if (!album) {
    return { title: 'Disco não encontrado' };
  }

  return {
    title: `${album.title} — ${album.artist}`,
  };
}

export default async function AlbumPage({ params }: AlbumPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const { id } = await params;
  const [pageData, viewerGroups] = await Promise.all([
    getAlbumPageData(session.supabase, id, session.user.id),
    getViewerGroupsForAlbum(session.supabase, session.user.id, id),
  ]);

  if (!pageData) {
    notFound();
  }

  const { album, tracks, genres, stats, viewerReview, otherReviews, inQueue, pinnedPosition } =
    pageData;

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
        key={viewerReview ? `${viewerReview.id}-${viewerReview.updatedAt}` : `new-${album.id}`}
        albumId={album.id}
        albumTitle={album.title}
        tracks={tracks}
        initialReview={viewerReview}
      />

      {/* Other users' reviews */}
      <section aria-labelledby="album-reviews-heading" className="space-y-3 border-t border-linha pt-6">
        <h2 id="album-reviews-heading" className="text-sub font-semibold text-papel">
          Avaliações
        </h2>

        {otherReviews.length === 0 ? (
          <p className="max-w-[60ch] text-body text-encarte">
            {viewerReview
              ? 'Ninguém mais avaliou este disco ainda.'
              : 'Nenhuma avaliação por aqui ainda. Seja a primeira pessoa a dar nota.'}
          </p>
        ) : (
          <List aria-label="Avaliações de outros usuários">
            {otherReviews.map((review) => (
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
