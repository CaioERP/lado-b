import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FollowButton } from '@/components/profile/follow-button';
import { ReviewMentionText } from '@/components/reviews/review-mention-text';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getTrendingPageData } from '@/lib/data/trending';
import { formatScore } from '@/lib/domain/score';
import { parseTrendingSort, TRENDING_SORTS, type TrendingSort } from '@/lib/domain/trending';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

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
  const resolvedMentions = await resolveReviewMentionsForBodies(
    session.supabase,
    data.albums.map((item) => item.featuredReview?.body ?? null),
  );

  const sortLabels: Record<TrendingSort, string> = {
    avaliados: t('sortAvaliados'),
    nota: t('sortNota'),
  };

  return (
    <TranslationsProvider namespaces={['profile']}>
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
          <p className="max-w-[58ch] text-body text-encarte">{t('subtitle')}</p>
        </header>

        <nav
          aria-label={t('sortNavAria')}
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-control border border-linha bg-capa p-1"
        >
          {TRENDING_SORTS.map((itemSort) => {
            const active = itemSort === sort;
            return (
              <Link
                key={itemSort}
                href={buildSortHref(itemSort)}
                aria-current={active ? 'page' : undefined}
                className={[
                  'inline-flex min-h-11 items-center justify-center rounded-[8px] px-3.5 text-caption font-semibold transition-colors',
                  active
                    ? 'bg-agulha text-vinil'
                    : 'text-encarte hover:bg-vinil/60 hover:text-papel',
                ].join(' ')}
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
          <ol
            aria-label={t('rankedListAria')}
            className="divide-y divide-linha border-t border-linha"
          >
            {data.albums.map((item, index) => {
              const position = index + 1;
              return (
                <li key={item.album.id} data-testid="trending-album-row" className="py-4">
                  <div className="flex items-start gap-3">
                    <span className="display-condensed w-6 shrink-0 pt-0.5 text-right text-sub tabular-nums text-encarte">
                      {position}
                    </span>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <Link
                          href={`/album/${item.album.id}`}
                          className="group flex min-w-0 flex-1 items-start gap-3 rounded-control"
                        >
                          <Cover
                            src={item.album.coverUrl}
                            alt={t('coverAlt', { title: item.album.title })}
                            size="md"
                            seed={`${item.album.artist}-${item.album.title}`}
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
                              {item.album.title}
                            </p>
                            <p className="truncate text-caption text-encarte">
                              {item.album.artist}
                              {item.album.year ? ` · ${item.album.year}` : ''}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
                              <span className="text-caption tabular-nums text-encarte">
                                {t('albumMeta', { count: item.reviewCount })}
                              </span>
                              {item.viewerScore !== null ? (
                                <span className="inline-flex items-center rounded-pill border border-agulha/35 bg-agulha/10 px-2 py-0.5 text-[0.75rem] font-semibold tabular-nums text-agulha">
                                  {t('yourScore', { score: formatScore(item.viewerScore) })}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </Link>

                        <Score
                          value={item.averageScore}
                          size="md"
                          tone="other"
                          className="shrink-0 pt-0.5"
                        />
                      </div>

                      {item.reviewers.length > 0 ? (
                        <ul
                          aria-label={t('reviewersListAria', { title: item.album.title })}
                          className="-ml-2 flex flex-wrap items-center"
                        >
                          {item.reviewers.map((reviewer) => (
                            <li key={reviewer.id} className="-ml-3 first:ml-0">
                              <Link
                                href={`/u/${reviewer.username}`}
                                aria-label={t('profileAria', { name: reviewer.displayName })}
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill transition-transform hover:z-10 hover:scale-105 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agulha"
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
                          {item.reviewCount > item.reviewers.length ? (
                            <li className="pl-1 text-caption font-semibold tabular-nums text-encarte">
                              {t('moreReviewers', {
                                count: item.reviewCount - item.reviewers.length,
                              })}
                            </li>
                          ) : null}
                        </ul>
                      ) : null}

                      {item.featuredReview ? (
                        <blockquote className="rounded-control border border-linha bg-capa/60 px-3.5 py-2.5">
                          <p className="line-clamp-3 text-caption text-papel/90">
                            “
                            <ReviewMentionText
                              text={item.featuredReview.body}
                              resolved={resolvedMentions}
                            />
                            ”
                          </p>
                          <footer className="mt-1.5 flex flex-wrap items-center gap-1 text-caption text-encarte">
                            <span aria-hidden="true">—</span>
                            <Link
                              href={`/u/${item.featuredReview.author.username}`}
                              className="font-semibold text-papel transition-colors hover:text-agulha"
                            >
                              {item.featuredReview.author.displayName}
                            </Link>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold tabular-nums text-agulha">
                              {formatScore(item.featuredReview.score)}
                            </span>
                          </footer>
                        </blockquote>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {data.reviewers.length > 0 ? (
          <section
            aria-labelledby="trending-people-heading"
            className="space-y-3 border-t border-linha pt-6"
          >
            <h2 id="trending-people-heading" className="text-sub font-semibold text-papel">
              {t('peopleHeading')}
            </h2>

            <List aria-label={t('peopleListAria')}>
              {data.reviewers.map((person) => (
                <ListRow
                  key={person.author.id}
                  leading={
                    <Link
                      href={`/u/${person.author.username}`}
                      aria-label={t('profileAria', { name: person.author.displayName })}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill"
                    >
                      <Avatar
                        name={person.author.displayName}
                        src={person.author.avatarUrl}
                        color={person.author.avatarColor}
                        size="md"
                        decorative
                      />
                    </Link>
                  }
                  trailing={
                    <FollowButton
                      targetUserId={person.author.id}
                      targetUsername={person.author.username}
                      targetDisplayName={person.author.displayName}
                      initialFollowing={person.isFollowing}
                      labelWithName
                    />
                  }
                >
                  <Link
                    href={`/u/${person.author.username}`}
                    className="group block min-w-0 rounded-control"
                  >
                    <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
                      {person.author.displayName}
                    </p>
                    <p className="truncate text-caption text-encarte">@{person.author.username}</p>
                  </Link>
                  <p className="mt-0.5 truncate text-caption tabular-nums text-encarte/90">
                    {t('peopleAlbumsCount', { count: person.albumCount })}
                  </p>
                </ListRow>
              ))}
            </List>
          </section>
        ) : null}
      </div>
    </TranslationsProvider>
  );
}
