import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HomeDiscoverySection } from '@/components/discovery/home-discovery-section';
import { RecommendationsSection } from '@/components/retention/recommendations-section';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { getHomeDiscoveryPreview } from '@/lib/data/discovery';
import { getTabbedHomeFeed } from '@/lib/data/match';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { getMatchRecommendations } from '@/lib/data/retention';
import { getSessionIdentity } from '@/lib/supabase/server';
import {
  decodeFeedCursor,
  parseHomeFeedTab,
  type HomeFeedTab,
} from '@/lib/domain/match';
import { formatReviewDatePtBr, ONBOARDING_TARGET_REVIEWS } from '@/lib/domain/review';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Início',
};

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const HOME_TABS: readonly { key: HomeFeedTab; label: string; href: string }[] = [
  { key: 'tudo', label: 'Tudo', href: '/' },
  { key: 'grupos', label: 'Grupos', href: '/?aba=grupos' },
  { key: 'seguindo', label: 'Seguindo', href: '/?aba=seguindo' },
];

const FEED_PAGE_SIZE = 30;

export default async function HomePage({ searchParams }: HomePageProps) {
  const [identity, query] = await Promise.all([getSessionIdentity(), searchParams]);
  if (!identity) {
    redirect('/login');
  }

  const activeTab = parseHomeFeedTab(query.aba);
  const cursor = decodeFeedCursor(query.cursor);

  const [session, feed, recommendations, discoveryPreview] = await Promise.all([
    getCurrentSession(),
    getTabbedHomeFeed(
      identity.supabase,
      identity.user.id,
      activeTab,
      cursor,
      FEED_PAGE_SIZE,
    ),
    cursor ? Promise.resolve([]) : getMatchRecommendations(identity.supabase, 3),
    cursor
      ? Promise.resolve({ hasSnapshot: false, items: [] })
      : getHomeDiscoveryPreview(identity.supabase, identity.user.id),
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

  const activeTabLabel =
    HOME_TABS.find((tab) => tab.key === activeTab)?.label ?? 'Tudo';

  const baseTabHref = activeTab === 'tudo' ? '/' : `/?aba=${activeTab}`;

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
              Oi, {greetingName}
            </h1>
            <p className="mt-0.5 truncate text-caption text-encarte">@{username}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!needsOnboarding ? (
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-3.5 py-2 text-caption font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              Avaliar disco
            </Link>
          ) : null}
          <Link
            href="/buscar?tipo=pessoas"
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha"
          >
            Encontre amigos
          </Link>
        </div>
      </header>

      {needsOnboarding ? (
        <Surface as="section" aria-labelledby="onboarding-rate3-heading" className="space-y-4">
          <div className="space-y-1.5">
            <h2 id="onboarding-rate3-heading" className="text-sub font-semibold text-papel">
              Avalie 3 discos para começar
            </h2>
            <p className="max-w-[58ch] text-body text-encarte">
              Suas primeiras notas preenchem seu perfil e destravam suas comparações com os amigos.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-caption font-semibold tabular-nums text-papel">
              {feed.viewerReviewCount} de {ONBOARDING_TARGET_REVIEWS} discos avaliados
            </p>
            <div
              role="progressbar"
              aria-label="Progresso de discos avaliados"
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
              Buscar discos
            </Link>
          </div>
        </Surface>
      ) : null}

      {!needsOnboarding && !cursor && recommendations.length > 0 ? (
        <RecommendationsSection items={recommendations} variant="home" />
      ) : null}

      {!needsOnboarding && !cursor ? (
        <HomeDiscoverySection preview={discoveryPreview} />
      ) : null}

      <section aria-labelledby="home-feed-heading" className="space-y-4">
        <h2 id="home-feed-heading" className="sr-only">
          Feed de avaliações — {activeTabLabel}
        </h2>

        <nav aria-label="Filtro do início" className="flex items-center gap-2 border-b border-linha">
          {HOME_TABS.map((tab) => {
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

        {feed.items.length === 0 ? (
          <div className="space-y-4 py-6">
            <p className="max-w-[58ch] text-body text-encarte">
              {activeTab === 'grupos'
                ? 'Nenhuma avaliação nos discos dos seus grupos ainda. Adicione um disco a um grupo para começar a comparar notas.'
                : activeTab === 'seguindo'
                  ? 'Quem você segue ainda não publicou avaliações recentes. Encontre amigos para acompanhar as notas deles.'
                  : 'Nenhuma avaliação de amigos ou grupos por aqui ainda. Siga amigos ou entre em um grupo para ver notas novas.'}
            </p>
            <div className="flex flex-wrap gap-3">
              {activeTab === 'grupos' ? (
                <Link
                  href="/grupos"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Ver meus grupos
                </Link>
              ) : (
                <Link
                  href="/buscar?tipo=pessoas"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Buscar pessoas
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            <List aria-label={`Avaliações — ${activeTabLabel}`}>
              {feed.items.map((item) => (
                <li key={item.reviewId} className="space-y-2.5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <Link
                        href={`/u/${item.author.username}`}
                        className="-ml-2 -mt-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-pill"
                        aria-label={`Perfil de ${item.author.displayName}`}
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
                          <span className="text-encarte">avaliou</span>{' '}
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
                              alt={`Capa de ${item.album.title}`}
                              size="sm"
                              seed={`${item.album.artist}-${item.album.title}`}
                            />
                          </Link>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-caption text-encarte">
                              {item.album.artist}
                            </p>
                            <p className="text-caption tabular-nums text-encarte/80">
                              {formatReviewDatePtBr(item.createdAt)}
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

                    <Score value={item.score} size="md" tone="other" className="shrink-0" />
                  </div>

                  {item.tags.length > 0 ? (
                    <ul aria-label="Tags da avaliação" className="flex flex-wrap gap-1.5 pl-10">
                      {item.tags.map((tag) => (
                        <li
                          key={tag}
                          className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                        >
                          {tag}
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
              ))}
            </List>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {cursor ? (
                <Link
                  href={baseTabHref}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Mais recentes
                </Link>
              ) : null}

              {feed.hasMore && feed.nextCursor ? (
                <Link
                  href={`/?aba=${activeTab}&cursor=${encodeURIComponent(feed.nextCursor)}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Ver mais
                </Link>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
