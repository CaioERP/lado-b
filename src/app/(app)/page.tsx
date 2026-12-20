import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HomeDiscoverySection } from '@/components/discovery/home-discovery-section';
import { HomeFeed } from '@/components/home/home-feed';
import { HomeFeedFilter, homeFeedFilterLabel } from '@/components/home/home-feed-filter';
import { HomeOnboarding } from '@/components/home/home-onboarding';
import { HomeTabs } from '@/components/home/home-tabs';
import { HomeOpenRounds, isActionableRound } from '@/components/rounds/home-open-rounds';
import { HomeTrendingSection } from '@/components/trending/home-trending-section';
import { getHomeDiscoveryPreview } from '@/lib/data/discovery';
import { getTabbedHomeFeed } from '@/lib/data/match';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getCurrentSession } from '@/lib/data/profiles';
import { getViewerReviewCount } from '@/lib/data/reviews';
import { getViewerActiveRounds } from '@/lib/data/rounds';
import { getHomeTrendingPreview } from '@/lib/data/trending';
import { homeFeedPageHref, homeFilterHref, parseHomeView } from '@/lib/domain/home';
import { decodeFeedCursor, groupHomeFeedItems } from '@/lib/domain/match';
import { ONBOARDING_TARGET_REVIEWS } from '@/lib/domain/review';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home');
  return {
    title: t('metadataTitle'),
  };
}

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const FEED_PAGE_SIZE = 30;

type SessionIdentity = NonNullable<Awaited<ReturnType<typeof getSessionIdentity>>>;

export default async function HomePage({ searchParams }: HomePageProps) {
  const [identity, query, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);
  if (!identity) {
    redirect('/login');
  }

  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }
  if (!session.profile?.username?.trim()) {
    redirect('/bem-vindo');
  }

  const t = getTranslator(locale, 'home');
  const view = parseHomeView(query.aba);

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{t('pageHeadingSr')}</h1>
      <HomeTabs active={view.tab} locale={locale} />

      {view.tab === 'descobrir' ? (
        <DiscoverTab identity={identity} />
      ) : (
        <FriendsTab
          identity={identity}
          filter={view.filter}
          rawCursor={query.cursor}
          locale={locale}
        />
      )}
    </div>
  );
}

async function FriendsTab({
  identity,
  filter,
  rawCursor,
  locale,
}: {
  identity: SessionIdentity;
  filter: ReturnType<typeof parseHomeView>['filter'];
  rawCursor: string | string[] | undefined;
  locale: Locale;
}) {
  const t = getTranslator(locale, 'home');
  const cursor = decodeFeedCursor(rawCursor);

  const [feed, activeRounds] = await Promise.all([
    getTabbedHomeFeed(identity.supabase, identity.user.id, filter, cursor, FEED_PAGE_SIZE),
    cursor ? Promise.resolve([]) : getViewerActiveRounds(identity.supabase, identity.user.id),
  ]);

  const needsOnboarding = feed.viewerReviewCount < ONBOARDING_TARGET_REVIEWS;
  const hasActionableRound = activeRounds.some(isActionableRound);
  const filterLabel = homeFeedFilterLabel(filter, locale);
  const feedEntries = groupHomeFeedItems(feed.items);
  const resolvedMentions = await resolveReviewMentionsForBodies(
    identity.supabase,
    feed.items.map((item) => (item.kind === 'review' ? item.body : null)),
  );

  return (
    <>
      {/* With the xl right rail visible, the open rounds live there instead. */}
      {!cursor ? <HomeOpenRounds rounds={activeRounds} className="xl:hidden" /> : null}

      {!cursor && needsOnboarding ? (
        <HomeOnboarding
          reviewCount={feed.viewerReviewCount}
          primary={!hasActionableRound}
          locale={locale}
        />
      ) : null}

      <section aria-labelledby="home-feed-heading" className="space-y-3">
        <h2 id="home-feed-heading" className="sr-only">
          {t('feedHeadingSr', { tab: filterLabel })}
        </h2>

        <HomeFeedFilter active={filter} locale={locale} />

        {feedEntries.length === 0 ? (
          <div className="space-y-4 py-6">
            <p className="max-w-[58ch] text-body text-encarte">
              {filter === 'grupos'
                ? t('emptyGroups')
                : filter === 'seguindo'
                  ? t('emptyFollowing')
                  : t('emptyAll')}
            </p>
            <div className="flex flex-wrap gap-3">
              {filter === 'grupos' ? (
                <Link
                  href="/grupos"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('viewGroupsCta')}
                </Link>
              ) : (
                <Link
                  href="/buscar?tipo=pessoas"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('searchPeopleCta')}
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            <HomeFeed
              entries={feedEntries}
              listLabel={t('feedListAria', { tab: filterLabel })}
              viewerId={identity.user.id}
              locale={locale}
              resolvedMentions={resolvedMentions}
            />

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {cursor ? (
                <Link
                  href={homeFilterHref(filter)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('newerCta')}
                </Link>
              ) : null}

              {feed.hasMore && feed.nextCursor ? (
                <Link
                  href={homeFeedPageHref(filter, feed.nextCursor)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('loadMoreCta')}
                </Link>
              ) : null}
            </div>
          </>
        )}
      </section>
    </>
  );
}

async function DiscoverTab({ identity }: { identity: SessionIdentity }) {
  const [discoveryPreview, trendingPreview, viewerReviewCount, activeRounds] = await Promise.all([
    getHomeDiscoveryPreview(identity.supabase, identity.user.id),
    getHomeTrendingPreview(identity.supabase, identity.user.id).catch(() => ({ items: [] })),
    getViewerReviewCount(identity.supabase, identity.user.id),
    getViewerActiveRounds(identity.supabase, identity.user.id),
  ]);

  const needsOnboarding = viewerReviewCount < ONBOARDING_TARGET_REVIEWS;
  const hasActionableRound = activeRounds.some(isActionableRound);

  return (
    <>
      <HomeTrendingSection preview={trendingPreview} />
      <HomeDiscoverySection
        preview={discoveryPreview}
        needsOnboarding={needsOnboarding}
        primaryCta={!hasActionableRound}
      />
    </>
  );
}
