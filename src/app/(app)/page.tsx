import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HomeDiscoverySection } from '@/components/discovery/home-discovery-section';
import { HomeOpenRounds } from '@/components/rounds/home-open-rounds';
import { HomeTrendingSection } from '@/components/trending/home-trending-section';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { getHomeDiscoveryPreview } from '@/lib/data/discovery';
import { getTabbedHomeFeed } from '@/lib/data/match';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { getViewerActiveRounds } from '@/lib/data/rounds';
import { getHomeTrendingPreview } from '@/lib/data/trending';
import {
  decodeFeedCursor,
  groupHomeFeedItems,
  parseHomeFeedTab,
  type HomeFeedTab,
} from '@/lib/domain/match';
import {
  formatReviewDatePtBr,
  ONBOARDING_TARGET_REVIEWS,
  formatReviewTag,
} from '@/lib/domain/review';
import { formatScore } from '@/lib/domain/score';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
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

function DiscoverShortcutIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="6.75" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M12.75 7.25L11.2 11.2L7.25 12.75L8.8 8.8L12.75 7.25Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RetroShortcutIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
      <path
        d="M4.5 15.5V9.5M10 15.5V4.5M15.5 15.5V7.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [identity, query, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);
  if (!identity) {
    redirect('/login');
  }

  const t = getTranslator(locale, 'home');
  const activeTab = parseHomeFeedTab(query.aba);
  const cursor = decodeFeedCursor(query.cursor);

  const homeTabs: readonly { key: HomeFeedTab; label: string; href: string }[] = [
    { key: 'tudo', label: t('tabAll'), href: '/' },
    { key: 'grupos', label: t('tabGroups'), href: '/?aba=grupos' },
    { key: 'seguindo', label: t('tabFollowing'), href: '/?aba=seguindo' },
  ];

  const [session, feed, activeRounds, discoveryPreview, trendingPreview] = await Promise.all([
    getCurrentSession(),
    getTabbedHomeFeed(identity.supabase, identity.user.id, activeTab, cursor, FEED_PAGE_SIZE),
    cursor ? Promise.resolve([]) : getViewerActiveRounds(identity.supabase, identity.user.id),
    cursor
      ? Promise.resolve({ hasSnapshot: false, items: [] })
      : getHomeDiscoveryPreview(identity.supabase, identity.user.id),
    cursor
      ? Promise.resolve({ items: [] })
      : getHomeTrendingPreview(identity.supabase, identity.user.id).catch(() => ({ items: [] })),
  ]);

  if (!session) {
    redirect('/login');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo');
  }

  const greetingName = resolveFallbackDisplayName(session.user, session.profile);
  const avatarUrl = session.profile?.avatar_url?.trim() || null;
  const avatarColor = session.profile?.avatar_color?.trim() || null;

  const needsOnboarding = feed.viewerReviewCount < ONBOARDING_TARGET_REVIEWS;
  const progressPercent = Math.min(
    100,
    Math.round((feed.viewerReviewCount / ONBOARDING_TARGET_REVIEWS) * 100),
  );

  const hasActionableRound = activeRounds.some(
    (round) => round.actionState === 'needs_pick' || round.actionState === 'needs_rating',
  );

  const activeTabLabel = homeTabs.find((tab) => tab.key === activeTab)?.label ?? t('tabAll');

  const baseTabHref = activeTab === 'tudo' ? '/' : `/?aba=${activeTab}`;
  const feedEntries = groupHomeFeedItems(feed.items);
  const now = new Date();

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <Link
            href={`/u/${username}`}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-pill"
          >
            <Avatar name={greetingName} src={avatarUrl} color={avatarColor} size="md" />
          </Link>
          <div className="min-w-0">
            <h1 className="display-condensed truncate text-headline text-papel">
              {t('greeting', { name: greetingName })}
            </h1>
            <p className="mt-0.5 truncate text-caption text-encarte">@{username}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!needsOnboarding ? (
            <Link
              href="/buscar"
              className={
                hasActionableRound
                  ? 'inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha'
                  : 'inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-3.5 py-2 text-caption font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90'
              }
            >
              {t('rateAlbumCta')}
            </Link>
          ) : null}
          <Link
            href="/buscar?tipo=pessoas"
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha"
          >
            {t('findFriendsCta')}
          </Link>
        </div>
      </header>

      {!cursor && activeRounds.length > 0 ? <HomeOpenRounds rounds={activeRounds} /> : null}

      <nav aria-label={t('shortcutsAria')} className="grid grid-cols-2 gap-2.5 lg:hidden">
        <Link
          href="/descobrir"
          className="flex min-h-11 items-center justify-center gap-2 rounded-control border border-linha bg-capa px-3 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
        >
          <DiscoverShortcutIcon />
          <span>{t('shortcutDiscover')}</span>
        </Link>
        <Link
          href="/retrospectiva"
          className="flex min-h-11 items-center justify-center gap-2 rounded-control border border-linha bg-capa px-3 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
        >
          <RetroShortcutIcon />
          <span>{t('shortcutRetro')}</span>
        </Link>
      </nav>

      {needsOnboarding ? (
        <Surface as="section" aria-labelledby="onboarding-rate3-heading" className="space-y-4">
          <div className="space-y-1.5">
            <h2 id="onboarding-rate3-heading" className="text-sub font-semibold text-papel">
              {t('onboardingHeading')}
            </h2>
            <p className="max-w-[58ch] text-body text-encarte">{t('onboardingBody')}</p>
          </div>

          <div className="space-y-2">
            <p className="text-caption font-semibold tabular-nums text-papel">
              {t('onboardingProgress', {
                current: feed.viewerReviewCount,
                target: ONBOARDING_TARGET_REVIEWS,
              })}
            </p>
            <div
              role="progressbar"
              aria-label={t('onboardingProgressAria')}
              aria-valuenow={feed.viewerReviewCount}
              aria-valuemin={0}
              aria-valuemax={ONBOARDING_TARGET_REVIEWS}
              className="h-2 w-full overflow-hidden rounded-pill bg-linha"
            >
              <div
                className="h-full rounded-pill bg-agulha transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
            >
              {t('onboardingSearchCta')}
            </Link>
          </div>
        </Surface>
      ) : null}

      {!needsOnboarding && !cursor ? <HomeDiscoverySection preview={discoveryPreview} /> : null}

      {!cursor && trendingPreview.items.length > 0 ? (
        <HomeTrendingSection preview={trendingPreview} />
      ) : null}

      <section aria-labelledby="home-feed-heading" className="space-y-4">
        <h2 id="home-feed-heading" className="sr-only">
          {t('feedHeadingSr', { tab: activeTabLabel })}
        </h2>

        <nav
          aria-label={t('feedFilterAria')}
          className="flex items-center gap-2 border-b border-linha"
        >
          {homeTabs.map((tab) => {
            const isActive = tab.key === activeTab;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
                  isActive
                    ? 'border-agulha text-papel'
                    : 'border-transparent text-encarte hover:text-papel',
                ].join(' ')}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {feedEntries.length === 0 ? (
          <div className="space-y-4 py-6">
            <p className="max-w-[58ch] text-body text-encarte">
              {activeTab === 'grupos'
                ? t('emptyGroups')
                : activeTab === 'seguindo'
                  ? t('emptyFollowing')
                  : t('emptyAll')}
            </p>
            <div className="flex flex-wrap gap-3">
              {activeTab === 'grupos' ? (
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
            <List aria-label={t('feedListAria', { tab: activeTabLabel })}>
              {feedEntries.map((entry) => {
                if (entry.kind === 'tracks') {
                  const item = entry.item;
                  const topTrackTitle = formatTrackDisplayTitle(item.topTrack.title);
                  const topTrackScore = formatScore(item.topTrack.score);
                  return (
                    <li key={entry.key} data-testid="feed-tracks-item" className="space-y-2.5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Link
                            href={`/u/${item.author.username}`}
                            className="-ml-2 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill"
                            aria-label={t('profileAria', { name: item.author.displayName })}
                          >
                            <Avatar
                              name={item.author.displayName}
                              src={item.author.avatarUrl}
                              color={item.author.avatarColor}
                              size="sm"
                              decorative
                            />
                          </Link>

                          <div className="min-w-0 flex-1 space-y-1">
                            {item.trackCount === 1 ? (
                              <p className="text-body text-papel">
                                <Link
                                  href={`/u/${item.author.username}`}
                                  className="font-semibold hover:text-agulha"
                                >
                                  {item.author.displayName}
                                </Link>{' '}
                                <span className="text-encarte">
                                  {t('tracksSingleVerb', {
                                    score: topTrackScore,
                                    track: topTrackTitle,
                                  })}
                                </span>{' '}
                                <Link
                                  href={`/album/${item.album.id}`}
                                  className="font-semibold hover:text-agulha"
                                >
                                  {item.album.title}
                                </Link>
                              </p>
                            ) : (
                              <p className="text-body text-papel">
                                <Link
                                  href={`/u/${item.author.username}`}
                                  className="font-semibold hover:text-agulha"
                                >
                                  {item.author.displayName}
                                </Link>{' '}
                                <span className="text-encarte">
                                  {t('tracksManyVerb', { count: item.trackCount })}
                                </span>{' '}
                                <Link
                                  href={`/album/${item.album.id}`}
                                  className="font-semibold hover:text-agulha"
                                >
                                  {item.album.title}
                                </Link>{' '}
                                <span className="text-encarte">
                                  {t('tracksManyHighlight', {
                                    track: topTrackTitle,
                                    score: topTrackScore,
                                  })}
                                </span>
                              </p>
                            )}

                            <div className="flex items-center gap-2.5">
                              <Link href={`/album/${item.album.id}`} className="shrink-0">
                                <Cover
                                  src={item.album.coverUrl}
                                  alt={t('coverAlt', { title: item.album.title })}
                                  size="sm"
                                  seed={`${item.album.artist}-${item.album.title}`}
                                />
                              </Link>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-caption text-encarte">
                                  {item.album.artist}
                                </p>
                                <p className="text-caption tabular-nums text-encarte/80">
                                  {formatReviewDatePtBr(item.createdAt, now, locale)}
                                </p>
                                {item.group ? (
                                  <Link
                                    href={`/grupos/${item.group.id}`}
                                    className="mt-0.5 inline-flex min-h-7 items-center py-0.5 text-caption font-semibold text-contraponto hover:text-contraponto/80"
                                  >
                                    {item.group.name}
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>

                        <Score
                          value={item.topTrack.score}
                          size="md"
                          tone="other"
                          className="shrink-0"
                        />
                      </div>
                    </li>
                  );
                }

                if (entry.kind === 'single') {
                  const item = entry.item;
                  const isOwn = item.author.id === identity.user.id;
                  return (
                    <li key={entry.key} className="space-y-2.5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Link
                            href={`/u/${item.author.username}`}
                            className="-ml-2 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill"
                            aria-label={t('profileAria', { name: item.author.displayName })}
                          >
                            <Avatar
                              name={item.author.displayName}
                              src={item.author.avatarUrl}
                              color={item.author.avatarColor}
                              size="sm"
                              decorative
                            />
                          </Link>

                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-body text-papel">
                              <Link
                                href={`/u/${item.author.username}`}
                                className="font-semibold hover:text-agulha"
                              >
                                {item.author.displayName}
                              </Link>{' '}
                              <span className="text-encarte">{t('ratedVerb')}</span>{' '}
                              <Link
                                href={`/album/${item.album.id}`}
                                className="font-semibold hover:text-agulha"
                              >
                                {item.album.title}
                              </Link>
                            </p>

                            <div className="flex items-center gap-2.5">
                              <Link href={`/album/${item.album.id}`} className="shrink-0">
                                <Cover
                                  src={item.album.coverUrl}
                                  alt={t('coverAlt', { title: item.album.title })}
                                  size="sm"
                                  seed={`${item.album.artist}-${item.album.title}`}
                                />
                              </Link>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-caption text-encarte">
                                  {item.album.artist}
                                </p>
                                <p className="text-caption tabular-nums text-encarte/80">
                                  {formatReviewDatePtBr(item.createdAt, now, locale)}
                                </p>
                                {item.group ? (
                                  <Link
                                    href={`/grupos/${item.group.id}`}
                                    className="mt-0.5 inline-flex min-h-7 items-center py-0.5 text-caption font-semibold text-contraponto hover:text-contraponto/80"
                                  >
                                    {item.group.name}
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>

                        <Score
                          value={item.score}
                          size="md"
                          tone={isOwn ? 'mine' : 'other'}
                          className="shrink-0"
                        />
                      </div>

                      {item.tags.length > 0 ? (
                        <ul
                          aria-label={t('reviewTagsAria')}
                          className="flex flex-wrap gap-1.5 pl-10"
                        >
                          {item.tags.map((tag) => (
                            <li
                              key={tag}
                              className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                            >
                              {formatReviewTag(tag, locale)}
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {item.body ? (
                        <p className="line-clamp-2 max-w-[60ch] pl-10 text-caption text-papel/85">
                          {item.body}
                        </p>
                      ) : null}
                    </li>
                  );
                }

                const first = entry.items[0]!;
                const { album, group } = first;

                return (
                  <li key={entry.key} data-testid="feed-group-item" className="space-y-2.5 py-4">
                    <div className="flex items-start gap-3">
                      <Link href={`/album/${album.id}`} className="shrink-0">
                        <Cover
                          src={album.coverUrl}
                          alt={t('coverAlt', { title: album.title })}
                          size="sm"
                          seed={`${album.artist}-${album.title}`}
                        />
                      </Link>

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-body text-papel">
                          <strong className="font-semibold tabular-nums">
                            {t('groupedScoresCount', { count: entry.items.length })}
                          </strong>{' '}
                          <span className="text-encarte">{t('groupedScoresPreposition')}</span>{' '}
                          <Link
                            href={`/album/${album.id}`}
                            className="font-semibold hover:text-agulha"
                          >
                            {album.title}
                          </Link>
                        </p>

                        <p className="truncate text-caption text-encarte">{album.artist}</p>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span className="text-caption tabular-nums text-encarte/80">
                            {formatReviewDatePtBr(entry.latestCreatedAt, now, locale)}
                          </span>
                          {group ? (
                            <Link
                              href={`/grupos/${group.id}`}
                              className="inline-flex min-h-7 items-center py-0.5 text-caption font-semibold text-contraponto hover:text-contraponto/80"
                            >
                              {group.name}
                            </Link>
                          ) : null}
                        </div>

                        <ul
                          aria-label={t('groupedScoresAria', { title: album.title })}
                          className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1"
                        >
                          {entry.items.map((item) => {
                            const isOwn = item.author.id === identity.user.id;
                            return (
                              <li key={item.reviewId} className="inline-flex items-baseline">
                                <span className="sr-only">{item.author.displayName}: </span>
                                <Score
                                  value={item.score}
                                  size="sm"
                                  tone={isOwn ? 'mine' : 'other'}
                                />
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>

                    <details className="group pl-[3.75rem]">
                      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-caption font-semibold text-encarte transition-colors hover:text-papel [&::-webkit-details-marker]:hidden">
                        <span className="group-open:hidden">
                          {t('showGroupedReviews', { count: entry.items.length })}
                        </span>
                        <span className="hidden group-open:inline">{t('hideGroupedReviews')}</span>
                        <span
                          aria-hidden="true"
                          className="inline-block transition-transform motion-reduce:transition-none group-open:rotate-180"
                        >
                          ▾
                        </span>
                      </summary>

                      <ul
                        aria-label={t('groupedReviewsAria', { title: album.title })}
                        className="mt-2 divide-y divide-linha border-l-2 border-linha pl-4"
                      >
                        {entry.items.map((item) => {
                          const isOwn = item.author.id === identity.user.id;
                          return (
                            <li key={item.reviewId} className="space-y-2 py-3">
                              <div className="flex items-center justify-between gap-3">
                                <Link
                                  href={`/u/${item.author.username}`}
                                  className="group/author flex min-h-11 min-w-0 items-center gap-2.5 rounded-control"
                                >
                                  <Avatar
                                    name={item.author.displayName}
                                    src={item.author.avatarUrl}
                                    color={item.author.avatarColor}
                                    size="sm"
                                    decorative
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-caption font-semibold text-papel group-hover/author:text-agulha">
                                      {item.author.displayName}
                                    </p>
                                    <p className="text-[0.75rem] tabular-nums text-encarte/80">
                                      {formatReviewDatePtBr(item.createdAt, now, locale)}
                                    </p>
                                  </div>
                                </Link>

                                <Score
                                  value={item.score}
                                  size="sm"
                                  tone={isOwn ? 'mine' : 'other'}
                                  className="shrink-0"
                                />
                              </div>

                              {item.tags.length > 0 ? (
                                <ul
                                  aria-label={t('reviewTagsAria')}
                                  className="flex flex-wrap gap-1.5 pl-9"
                                >
                                  {item.tags.map((tag) => (
                                    <li
                                      key={tag}
                                      className="rounded-pill border border-linha px-2 py-0.5 text-[0.75rem] text-encarte"
                                    >
                                      {formatReviewTag(tag, locale)}
                                    </li>
                                  ))}
                                </ul>
                              ) : null}

                              {item.body ? (
                                <p className="max-w-[58ch] pl-9 text-caption text-papel/85">
                                  {item.body}
                                </p>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </List>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {cursor ? (
                <Link
                  href={baseTabHref}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('newerCta')}
                </Link>
              ) : null}

              {feed.hasMore && feed.nextCursor ? (
                <Link
                  href={`/?aba=${activeTab}&cursor=${encodeURIComponent(feed.nextCursor)}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('loadMoreCta')}
                </Link>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
