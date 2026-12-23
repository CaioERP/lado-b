import Link from 'next/link';
import { TrendingQueueButton } from '@/components/trending/trending-queue-button';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { TrendingPageAlbumItem } from '@/lib/data/trending';
import { formatScore } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface TrendingRowProps {
  item: TrendingPageAlbumItem;
  position: number;
  locale: Locale;
}

export function TrendingRow({ item, position, locale }: TrendingRowProps) {
  const t = getTranslator(locale, 'trending');
  const reviewers = item.reviewers.slice(0, 3);

  return (
    <li data-testid="trending-album-row" className="py-3.5">
      <div className="flex items-center justify-between gap-2.5 sm:gap-4">
        <span className="sr-only">{t('rankPositionSr', { position })}</span>

        <Link
          href={`/album/${item.album.id}`}
          className="group flex min-w-0 flex-1 items-center gap-3 rounded-control py-0.5"
        >
          <Cover
            src={item.album.coverUrl}
            alt=""
            size="md"
            seed={`${item.album.artist}-${item.album.title}`}
            className="h-14 w-14 sm:h-16 sm:w-16"
          />

          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
              {item.album.title}
            </p>
            <p className="truncate text-caption text-encarte">{item.album.artist}</p>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5">
              {reviewers.length > 0 ? (
                <span aria-hidden="true" className="flex items-center">
                  {reviewers.map((reviewer) => (
                    <Avatar
                      key={reviewer.id}
                      name={reviewer.displayName}
                      src={reviewer.avatarUrl}
                      color={reviewer.avatarColor}
                      size="sm"
                      decorative
                      className="-ml-1.5 h-5! w-5! text-[0.625rem]! ring-2 ring-vinil first:ml-0"
                    />
                  ))}
                </span>
              ) : null}
              <span className="text-[0.75rem] tabular-nums text-encarte">
                {t('albumReviewsCount', { count: item.reviewCount })}
              </span>
            </div>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="text-right">
            <Score value={item.averageScore} size="sm" tone="other" className="text-title!" />
            {item.viewerScore !== null ? (
              <p className="text-[0.75rem] font-semibold tabular-nums text-agulha">
                {t('scoreYou', { score: formatScore(item.viewerScore) })}
              </p>
            ) : (
              <p className="text-[0.75rem] text-encarte">{t('scoreAverageLabel')}</p>
            )}
          </div>

          {item.viewerScore === null ? (
            <TrendingQueueButton
              albumId={item.album.id}
              albumTitle={item.album.title}
              initialInQueue={item.inQueue}
              variant="row"
            />
          ) : null}
        </div>
      </div>
    </li>
  );
}
