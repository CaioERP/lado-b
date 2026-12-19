import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import type { HomeTrendingPreview } from '@/lib/data/trending';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface HomeTrendingSectionProps {
  preview: HomeTrendingPreview;
}

export async function HomeTrendingSection({ preview }: HomeTrendingSectionProps) {
  if (preview.items.length === 0) {
    return null;
  }

  const locale = await getLocale();
  const t = getTranslator(locale, 'home');

  return (
    <section aria-labelledby="home-trending-heading" className="space-y-3 xl:hidden">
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

      <List aria-label={t('trendingHeading')}>
        {preview.items.map((item) => (
          <ListRow
            key={item.album.id}
            href={`/album/${item.album.id}`}
            leading={
              <Cover
                src={item.album.coverUrl}
                alt=""
                size="sm"
                seed={`${item.album.artist}-${item.album.title}`}
              />
            }
          >
            <p className="truncate text-body font-semibold text-papel">{item.album.title}</p>
            <p className="truncate text-caption text-encarte">{item.album.artist}</p>
            <p className="mt-0.5 truncate text-caption tabular-nums text-encarte/90">
              {t('trendingMeta', {
                count: item.reviewCount,
                score: item.formattedAverage,
              })}
            </p>
          </ListRow>
        ))}
      </List>
    </section>
  );
}
