import Link from 'next/link';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { TrendingQueueButton } from '@/components/trending/trending-queue-button';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { TrendingPageAlbumItem } from '@/lib/data/trending';
import type { ResolvedReviewMentions } from '@/lib/domain/mentions';
import { formatScore } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface TrendingFeatureProps {
  item: TrendingPageAlbumItem;
  viewerId: string;
  resolvedMentions: ResolvedReviewMentions;
  locale: Locale;
}

export function TrendingFeature({
  item,
  viewerId,
  resolvedMentions,
  locale,
}: TrendingFeatureProps) {
  const t = getTranslator(locale, 'trending');
  const albumHref = `/album/${item.album.id}`;
  const reviewers = item.reviewers.slice(0, 5);
  const featured = item.featuredReview;
  const isViewerReview = featured?.author.id === viewerId;

  return (
    <article
      data-testid="trending-album-row"
      className="grid grid-cols-1 gap-4 border-t border-linha pt-5 md:grid-cols-[minmax(0,16.25rem)_minmax(0,1fr)] md:items-start md:gap-6"
    >
      <span className="sr-only">{t('rankPositionSr', { position: 1 })}</span>

      <Link
        href={albumHref}
        tabIndex={-1}
        aria-hidden="true"
        className="block w-full rounded-cover transition-opacity hover:opacity-90"
      >
        <Cover
          src={item.album.coverUrl}
          alt=""
          size="full"
          sizes="(min-width: 768px) 260px, calc(100vw - 40px)"
          seed={`${item.album.artist}-${item.album.title}`}
        />
      </Link>

      <div className="min-w-0 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h2 className="display-condensed text-title text-papel">
              <Link
                href={albumHref}
                className="rounded-control transition-colors hover:text-agulha"
              >
                {item.album.title}
              </Link>
            </h2>
            <p className="text-body text-encarte">
              {item.album.artist}
              {item.album.year ? <span className="tabular-nums"> · {item.album.year}</span> : null}
            </p>
          </div>

          <div className="shrink-0 text-right">
            <Score value={item.averageScore} size="md" tone="other" />
            {item.viewerScore !== null ? (
              <p className="text-caption font-semibold tabular-nums text-agulha">
                {t('scoreYou', { score: formatScore(item.viewerScore) })}
              </p>
            ) : (
              <p className="text-caption text-encarte">{t('scoreAverageLabel')}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {reviewers.length > 0 ? (
            <ul
              aria-label={t('reviewersListAria', { title: item.album.title })}
              className="-ml-2 flex items-center"
            >
              {reviewers.map((reviewer) => (
                <li key={reviewer.id} className="-ml-3 first:ml-0">
                  <Link
                    href={`/u/${reviewer.username}`}
                    aria-label={t('profileAria', { name: reviewer.displayName })}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill transition-transform hover:z-10 hover:scale-105 focus-visible:z-10"
                  >
                    <Avatar
                      name={reviewer.displayName}
                      src={reviewer.avatarUrl}
                      color={reviewer.avatarColor}
                      size="sm"
                      decorative
                      className="ring-2 ring-vinil"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}

          <span className="text-caption tabular-nums text-encarte">
            {t('albumReviewsCount', { count: item.reviewCount })}
          </span>
        </div>

        {featured ? (
          <blockquote className="space-y-1">
            <p className="line-clamp-3 text-body text-papel/90">
              “
              <ReviewMentionText text={featured.body} resolved={resolvedMentions} />”
            </p>
            <footer className="text-caption font-semibold tabular-nums">
              {isViewerReview ? (
                <span className="text-agulha">
                  {t('featuredReviewYou', { score: formatScore(featured.score) })}
                </span>
              ) : (
                <Link
                  href={`/u/${featured.author.username}`}
                  className="inline-flex min-h-11 items-center text-contraponto transition-colors hover:underline"
                >
                  {t('featuredReviewAuthor', {
                    name: featured.author.displayName,
                    score: formatScore(featured.score),
                  })}
                </Link>
              )}
            </footer>
          </blockquote>
        ) : null}

        {item.viewerScore === null ? (
          <div>
            <TrendingQueueButton
              albumId={item.album.id}
              albumTitle={item.album.title}
              initialInQueue={item.inQueue}
              variant="feature"
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}
