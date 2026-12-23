import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RecentSearches } from '@/components/search/recent-searches';
import { SearchControls } from '@/components/search/search-controls';
import { SearchPendingProvider } from '@/components/search/search-pending-context';
import { SearchResultsShell } from '@/components/search/search-results-shell';
import { SearchRetryButton } from '@/components/search/search-retry-button';
import {
  SearchAlbumsSection,
  SearchArtistSection,
  SearchPeopleSection,
  SearchSectionError,
  SearchSongsSection,
  SearchTrendingPreview,
} from '@/components/search/search-sections';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { runUnifiedSearch, type UnifiedSearchData } from '@/lib/data/search';
import { getTrendingPageData, type TrendingPageData } from '@/lib/data/trending';
import {
  buildSearchHref,
  normalizeUnifiedSearchQuery,
  parseSearchTab,
  type SearchTab,
} from '@/lib/domain/search';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { GroupRoundSearchView } from './group-round-search';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('search');
  return {
    title: t('metadataTitle'),
  };
}

interface BuscarPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function FilterEmptyState({
  query,
  tab,
  t,
}: {
  query: string;
  tab: SearchTab;
  t: ReturnType<typeof getTranslator<'search'>>;
}) {
  return (
    <section className="space-y-3 border-t border-linha pt-6">
      <div className="space-y-1.5">
        <h2 className="display-condensed text-title text-papel">
          {t('nothingFoundHeading', { query })}
        </h2>
        <p className="max-w-[55ch] text-body text-encarte">{t('nothingFoundHint')}</p>
      </div>
      <Link
        href={buildSearchHref(tab, '')}
        className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
      >
        {t('clearSearchCta')}
      </Link>
    </section>
  );
}

function computeAnnouncement(
  data: UnifiedSearchData,
  tab: SearchTab,
  t: ReturnType<typeof getTranslator<'search'>>,
): string {
  if (data.allFailed) {
    return t('allFailedError');
  }

  if (tab === 'tudo') {
    const artistCount =
      data.sectionOrder.includes('artist') && data.artists.status === 'ok'
        ? data.artists.data.length
        : 0;
    const albumCount =
      data.sectionOrder.includes('albums') && data.albums.status === 'ok'
        ? Math.min(data.albums.data.items.length, 6)
        : 0;
    const songCount =
      data.sectionOrder.includes('songs') && data.songs.status === 'ok'
        ? Math.min(data.songs.data.items.length, 3)
        : 0;
    const peopleCount =
      data.sectionOrder.includes('people') && data.people.status === 'ok'
        ? Math.min(data.people.data.length, 3)
        : 0;
    const total = artistCount + albumCount + songCount + peopleCount;
    if (total > 0) {
      return t('liveResultsFound', { count: total, query: data.query });
    }
    const firstErr = [data.artists, data.albums, data.songs, data.people].find(
      (source) => source.status === 'error',
    );
    if (firstErr && firstErr.status === 'error') {
      return firstErr.message;
    }
    return t('liveNothingFound', { query: data.query });
  }

  if (tab === 'albuns') {
    if (data.albums.status === 'error') {
      return data.albums.message;
    }
    if (data.albums.status === 'ok' && data.albums.data.items.length > 0) {
      return t('albumsFoundCount', { count: Math.min(data.albums.data.items.length, 15) });
    }
    return t('liveNothingFound', { query: data.query });
  }

  if (tab === 'musicas') {
    if (data.songs.status === 'error') {
      return data.songs.message;
    }
    if (data.songs.status === 'ok' && data.songs.data.items.length > 0) {
      return t('songsFoundCount', { count: Math.min(data.songs.data.items.length, 15) });
    }
    return t('liveNothingFound', { query: data.query });
  }

  if (data.people.status === 'error') {
    return data.people.message;
  }
  if (data.people.status === 'ok' && data.people.data.length > 0) {
    return t('peopleFoundCount', { count: Math.min(data.people.data.length, 20) });
  }
  return t('liveNothingFound', { query: data.query });
}

export default async function BuscarPage({ searchParams }: BuscarPageProps) {
  const [session, params, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login?next=/buscar');
  }

  const rawGroupId = firstParam(params.grupo).trim();
  const rawRoundId = firstParam(params.rodada).trim();
  const candidateGroupId = isUuid(rawGroupId) ? rawGroupId : null;
  const candidateRoundId = isUuid(rawRoundId) ? rawRoundId : null;
  const query = normalizeUnifiedSearchQuery(firstParam(params.q));

  if (candidateGroupId) {
    const groupRow = await getGroupRow(session.supabase, candidateGroupId);
    if (groupRow) {
      return (
        <GroupRoundSearchView
          supabase={session.supabase}
          viewerId={session.user.id}
          locale={locale}
          groupRow={groupRow}
          candidateRoundId={candidateRoundId}
          query={query}
        />
      );
    }
  }

  const t = getTranslator(locale, 'search');
  const activeTab = parseSearchTab(params.tipo);
  const showFilters = query.length > 0 || activeTab !== 'tudo';

  const loadTrendingPreview = () =>
    getTrendingPageData(session.supabase, session.user.id, 'avaliados').catch(
      (): TrendingPageData => ({
        sort: 'avaliados',
        hasAnyWindowReviews: false,
        albums: [],
        reviewers: [],
      }),
    );

  const [searchData, initialTrending] = await Promise.all([
    query
      ? runUnifiedSearch(session.supabase, session.user.id, query, activeTab)
      : Promise.resolve(null),
    !query ? loadTrendingPreview() : Promise.resolve(null),
  ]);

  let emptyTudoTrending: TrendingPageData | null = null;
  let hasAnyError = false;
  let isEmptyTudo = false;

  if (searchData && activeTab === 'tudo' && !searchData.allFailed) {
    hasAnyError = [searchData.artists, searchData.albums, searchData.songs, searchData.people].some(
      (source) => source.status === 'error',
    );
    isEmptyTudo = searchData.sectionOrder.length === 0 && !hasAnyError;
    if (isEmptyTudo) {
      emptyTudoTrending = await loadTrendingPreview();
    }
  }

  const announcement = searchData ? computeAnnouncement(searchData, activeTab, t) : '';
  const hasOtherSectionsBesidesPeople = searchData
    ? searchData.sectionOrder.some((section) => section !== 'people')
    : false;

  const firstErrorMessage = searchData
    ? ([searchData.albums, searchData.songs, searchData.people, searchData.artists].find(
        (source): source is { status: 'error'; message: string } => source.status === 'error',
      )?.message ?? t('allFailedError'))
    : t('allFailedError');

  return (
    <TranslationsProvider namespaces={['search', 'profile']}>
      <SearchPendingProvider>
        <div className="space-y-6">
          <header>
            <h1 className="display-condensed text-headline text-papel">{t('headingDefault')}</h1>
          </header>

          <SearchControls
            initialQuery={query}
            tab={activeTab}
            userId={session.user.id}
            showFilters={showFilters}
          />

          <SearchResultsShell
            query={query}
            userId={session.user.id}
            groupMode={false}
            announcement={announcement}
          >
            {!searchData ? (
              <div className="space-y-6">
                <RecentSearches userId={session.user.id} variant="center" />
                {initialTrending && initialTrending.albums.length > 0 ? (
                  <SearchTrendingPreview albums={initialTrending.albums} locale={locale} />
                ) : (
                  <section className="border-t border-linha pt-6">
                    <p className="max-w-[55ch] text-body text-encarte">{t('initialEmptyHint')}</p>
                  </section>
                )}
              </div>
            ) : searchData.allFailed ? (
              <section className="space-y-3 border-t border-linha pt-6">
                <p role="alert" className="text-body text-atrito">
                  {firstErrorMessage}
                </p>
                <SearchRetryButton />
              </section>
            ) : activeTab === 'tudo' ? (
              isEmptyTudo ? (
                <div className="space-y-6">
                  <section className="space-y-3 border-t border-linha pt-6">
                    <div className="space-y-1.5">
                      <h2 className="display-condensed text-title text-papel">
                        {t('nothingFoundHeading', { query })}
                      </h2>
                      <p className="max-w-[55ch] text-body text-encarte">{t('nothingFoundHint')}</p>
                    </div>
                    {searchData.albums.status === 'ok' &&
                    searchData.albums.data.items.length > 0 ? (
                      <Link
                        href={buildSearchHref('albuns', query)}
                        className="inline-flex min-h-11 items-center text-caption font-semibold text-papel underline underline-offset-4 transition-colors hover:text-agulha"
                      >
                        {t('seeClosestAlbumsCta')}
                      </Link>
                    ) : null}
                  </section>

                  {emptyTudoTrending && emptyTudoTrending.albums.length > 0 ? (
                    <SearchTrendingPreview albums={emptyTudoTrending.albums} locale={locale} />
                  ) : null}
                </div>
              ) : (
                <div className="space-y-6">
                  {searchData.sectionOrder.map((section) => {
                    if (section === 'artist' && searchData.artists.status === 'ok') {
                      return (
                        <SearchArtistSection
                          key="artist"
                          artists={searchData.artists.data}
                          locale={locale}
                        />
                      );
                    }
                    if (section === 'albums' && searchData.albums.status === 'ok') {
                      return (
                        <SearchAlbumsSection
                          key="albums"
                          albums={searchData.albums.data.items}
                          query={query}
                          mode="tudo"
                          hasSimilar={true}
                          locale={locale}
                        />
                      );
                    }
                    if (section === 'songs' && searchData.songs.status === 'ok') {
                      return (
                        <SearchSongsSection
                          key="songs"
                          songs={searchData.songs.data.items}
                          query={query}
                          mode="tudo"
                          hasSimilar={true}
                          locale={locale}
                        />
                      );
                    }
                    if (section === 'people' && searchData.people.status === 'ok') {
                      return (
                        <SearchPeopleSection
                          key="people"
                          people={searchData.people.data}
                          query={query}
                          mode="tudo"
                          peopleFirst={searchData.peopleFirst}
                          hasOtherSections={hasOtherSectionsBesidesPeople}
                          locale={locale}
                        />
                      );
                    }
                    return null;
                  })}

                  {searchData.artists.status === 'error' ? (
                    <SearchSectionError message={searchData.artists.message} />
                  ) : null}
                  {searchData.albums.status === 'error' ? (
                    <SearchSectionError
                      heading={t('sectionAlbumsHeading')}
                      message={searchData.albums.message}
                    />
                  ) : null}
                  {searchData.songs.status === 'error' ? (
                    <SearchSectionError
                      heading={t('sectionSongsHeading')}
                      message={searchData.songs.message}
                    />
                  ) : null}
                  {searchData.people.status === 'error' ? (
                    <SearchSectionError
                      heading={t('sectionPeopleHeading')}
                      message={searchData.people.message}
                    />
                  ) : null}
                </div>
              )
            ) : activeTab === 'albuns' ? (
              searchData.albums.status === 'error' ? (
                <SearchSectionError message={searchData.albums.message} />
              ) : searchData.albums.status === 'ok' && searchData.albums.data.items.length > 0 ? (
                <SearchAlbumsSection
                  albums={searchData.albums.data.items}
                  query={query}
                  mode="filter"
                  hasSimilar={searchData.albums.data.hasSimilar}
                  locale={locale}
                />
              ) : (
                <FilterEmptyState query={query} tab="albuns" t={t} />
              )
            ) : activeTab === 'musicas' ? (
              searchData.songs.status === 'error' ? (
                <SearchSectionError message={searchData.songs.message} />
              ) : searchData.songs.status === 'ok' && searchData.songs.data.items.length > 0 ? (
                <SearchSongsSection
                  songs={searchData.songs.data.items}
                  query={query}
                  mode="filter"
                  hasSimilar={searchData.songs.data.hasSimilar}
                  locale={locale}
                />
              ) : (
                <FilterEmptyState query={query} tab="musicas" t={t} />
              )
            ) : searchData.people.status === 'error' ? (
              <SearchSectionError message={searchData.people.message} />
            ) : searchData.people.status === 'ok' && searchData.people.data.length > 0 ? (
              <SearchPeopleSection
                people={searchData.people.data}
                query={query}
                mode="filter"
                locale={locale}
              />
            ) : (
              <FilterEmptyState query={query} tab="pessoas" t={t} />
            )}
          </SearchResultsShell>
        </div>
      </SearchPendingProvider>
    </TranslationsProvider>
  );
}
