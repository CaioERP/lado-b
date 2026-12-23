import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TrendingFeature } from '@/components/trending/trending-feature';
import { TrendingPeople } from '@/components/trending/trending-people';
import { TrendingRow } from '@/components/trending/trending-row';
import { Surface } from '@/components/ui/surface';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getTrendingPageData } from '@/lib/data/trending';
import { parseTrendingSort, TRENDING_SORTS, type TrendingSort } from '@/lib/domain/trending';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { filterChipClasses } from '@/lib/ui/filter-chip';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('trending');
  return {
    title: t('metadataTitle'),
  };
}

interface EmAltaPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function buildSortHref(sort: TrendingSort): string {
  return sort === 'avaliados' ? '/em-alta' : `/em-alta?ordem=${sort}`;
}

export default async function EmAltaPage({ searchParams }: EmAltaPageProps) {
  const [session, query, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login?next=/em-alta');
  }

  const sort = parseTrendingSort(query.ordem);
  const t = getTranslator(locale, 'trending');
  const tShell = getTranslator(locale, 'shell');
  const data = await getTrendingPageData(session.supabase, session.user.id, sort);

  const firstAlbum = data.albums[0] ?? null;
  const otherAlbums = data.albums.slice(1);
  const resolvedMentions = await resolveReviewMentionsForBodies(
    session.supabase,
    firstAlbum?.featuredReview ? [firstAlbum.featuredReview.body] : [],
  );

  const sortLabels: Record<TrendingSort, string> = {
    avaliados: t('sortAvaliados'),
    nota: t('sortNota'),
  };

  return (
    <TranslationsProvider namespaces={['trending', 'profile']}>
      <div className="space-y-6">
        <header className="space-y-2">
          <div className="pb-1">
            <Link
              href="/?aba=descobrir"
              className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
            >
              {tShell('backToHome')}
            </Link>
          </div>
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
        </header>

        <nav aria-label={t('sortNavAria')} className="flex flex-wrap gap-2">
          {TRENDING_SORTS.map((itemSort) => {
            const active = itemSort === sort;
            return (
              <Link
                key={itemSort}
                href={buildSortHref(itemSort)}
                aria-current={active ? 'page' : undefined}
                className={filterChipClasses(active)}
              >
                {sortLabels[itemSort]}
              </Link>
            );
          })}
        </nav>

        {!data.hasAnyWindowReviews ? (
          <Surface as="section" className="space-y-4">
            <p className="max-w-[58ch] text-body text-encarte">{t('emptyWindow')}</p>
            <div>
              <Link
                href="/buscar"
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
              >
                {t('emptySearchCta')}
              </Link>
            </div>
          </Surface>
        ) : data.albums.length === 0 && sort === 'nota' ? (
          <Surface as="section" className="space-y-4">
            <p className="max-w-[58ch] text-body text-encarte">{t('emptyByScore')}</p>
            <div>
              <Link
                href="/em-alta"
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
              >
                {t('switchToMostReviewedCta')}
              </Link>
            </div>
          </Surface>
        ) : (
          <div className="space-y-6">
            {firstAlbum ? (
              <TrendingFeature
                item={firstAlbum}
                viewerId={session.user.id}
                resolvedMentions={resolvedMentions}
                locale={locale}
              />
            ) : null}

            {otherAlbums.length > 0 ? (
              <ol
                start={2}
                aria-label={t('rankedListAria')}
                className="divide-y divide-linha border-t border-linha"
              >
                {otherAlbums.map((item, idx) => (
                  <TrendingRow
                    key={item.album.id}
                    item={item}
                    position={idx + 2}
                    locale={locale}
                  />
                ))}
              </ol>
            ) : null}
          </div>
        )}

        <TrendingPeople reviewers={data.reviewers} variant="page" />
      </div>
    </TranslationsProvider>
  );
}
