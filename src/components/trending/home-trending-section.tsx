import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import type { HomeTrendingPreview } from '@/lib/data/trending';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface HomeTrendingSectionProps {
  preview: HomeTrendingPreview;
}

/** Descobrir tab: the week's top 5 as a row of covers, with the average under each one. */
export async function HomeTrendingSection({ preview }: HomeTrendingSectionProps) {
  if (preview.items.length === 0) {
    return null;
  }

  const locale = await getLocale();
  const t = getTranslator(locale, 'home');

  return (
    <section aria-labelledby="home-trending-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="home-trending-heading" className="text-sub font-semibold text-papel">
          {t('trendingHeading')}
        </h2>
        <Link
          href="/em-alta"
          className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto transition-colors hover:text-contraponto/80"
        >
          {t('trendingSeeAll')}
        </Link>
      </div>

      <ol aria-label={t('trendingHeading')} className="grid grid-cols-5 gap-2 sm:gap-3">
        {preview.items.map((item) => (
          <li key={item.album.id} className="min-w-0">
            <Link
              href={`/album/${item.album.id}`}
              aria-label={t('trendingCoverAria', {
                title: item.album.title,
                artist: item.album.artist,
                score: item.formattedAverage,
              })}
              className="group block space-y-1.5 rounded-cover"
            >
              <Cover
                src={item.album.coverUrl}
                alt=""
                size="full"
                sizes="(min-width: 640px) 125px, calc(20vw - 14px)"
                seed={`${item.album.artist}-${item.album.title}`}
              />
              <span
                aria-hidden="true"
                className="display-condensed block text-sub tabular-nums text-papel transition-colors group-hover:text-agulha"
              >
                {item.formattedAverage}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
