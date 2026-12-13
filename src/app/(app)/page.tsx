import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { getHomeFeedData } from '@/lib/data/reviews';
import { formatReviewDatePtBr, ONBOARDING_TARGET_REVIEWS } from '@/lib/domain/review';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getCurrentSession();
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

  const feed = await getHomeFeedData(session.supabase, session.user.id);
  const needsOnboarding = feed.viewerReviewCount < ONBOARDING_TARGET_REVIEWS;
  const progressPercent = Math.min(
    100,
    Math.round((feed.viewerReviewCount / ONBOARDING_TARGET_REVIEWS) * 100),
  );

  return (
    <div className="space-y-8">
      <section className="flex items-center gap-3.5">
        <Link href={`/u/${username}`} className="shrink-0 rounded-pill">
          <Avatar name={greetingName} src={avatarUrl} color={avatarColor} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="display-condensed text-headline text-papel">Oi, {greetingName}</h1>
          <p className="mt-0.5 truncate text-caption text-encarte">@{username}</p>
        </div>
      </section>

      {needsOnboarding ? (
        <Surface as="section" aria-labelledby="onboarding-rate3-heading" className="space-y-4">
          <div className="space-y-1.5">
            <h2 id="onboarding-rate3-heading" className="text-sub font-semibold text-papel">
              Avalie 3 discos para começar
            </h2>
            <p className="max-w-[58ch] text-body text-encarte">
              Suas primeiras notas preenchem seu perfil e preparam suas comparações com os amigos.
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
            <Link
              href="/buscar?tipo=pessoas"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
            >
              Encontre amigos
            </Link>
          </div>
        </Surface>
      ) : (
        <section
          aria-labelledby="home-activity-heading"
          className="space-y-4 border-t border-linha pt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="home-activity-heading" className="text-sub font-semibold text-papel">
              Atividade de quem você segue
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/buscar"
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-3.5 py-2 text-caption font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
              >
                Avaliar disco
              </Link>
              <Link
                href="/buscar?tipo=pessoas"
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-3.5 py-2 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha"
              >
                Encontre amigos
              </Link>
            </div>
          </div>

          {feed.followingActivity.length > 0 ? (
            <List aria-label="Atividade de quem você segue">
              {feed.followingActivity.map((item) => (
                <ListRow
                  key={item.id}
                  href={`/album/${item.album.id}`}
                  leading={
                    <Cover
                      src={item.album.coverUrl}
                      alt={`Capa de ${item.album.title}`}
                      size="sm"
                      seed={`${item.album.artist}-${item.album.title}`}
                    />
                  }
                  trailing={<Score value={item.score} size="md" tone="other" />}
                >
                  <p className="truncate text-caption text-encarte">
                    <span className="font-semibold text-papel">{item.author.displayName}</span>{' '}
                    avaliou
                  </p>
                  <p className="truncate text-body font-semibold text-papel">{item.album.title}</p>
                  <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                  <p className="text-caption text-encarte/80">
                    {formatReviewDatePtBr(item.createdAt)}
                  </p>
                  {item.body ? (
                    <p className="mt-1 line-clamp-2 max-w-[58ch] text-caption text-papel/85">
                      {item.body}
                    </p>
                  ) : null}
                </ListRow>
              ))}
            </List>
          ) : (
            <div className="space-y-6">
              <p className="max-w-[60ch] text-body text-encarte">
                {feed.followingCount > 0
                  ? 'Quem você segue ainda não publicou avaliações recentes.'
                  : 'Siga seus amigos para ver as avaliações deles aparecerem aqui.'}
              </p>

              {feed.ownRecentReviews.length > 0 ? (
                <div className="space-y-3 border-t border-linha pt-5">
                  <h3 className="text-body font-semibold text-papel">Suas últimas avaliações</h3>
                  <List aria-label="Suas últimas avaliações">
                    {feed.ownRecentReviews.map((item) => (
                      <ListRow
                        key={item.id}
                        href={`/album/${item.album.id}`}
                        leading={
                          <Cover
                            src={item.album.coverUrl}
                            alt={`Capa de ${item.album.title}`}
                            size="sm"
                            seed={`${item.album.artist}-${item.album.title}`}
                          />
                        }
                        trailing={<Score value={item.score} size="md" tone="mine" />}
                      >
                        <p className="truncate text-body font-semibold text-papel">
                          {item.album.title}
                        </p>
                        <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                        <p className="text-caption text-encarte/80">
                          {formatReviewDatePtBr(item.createdAt)}
                        </p>
                      </ListRow>
                    ))}
                  </List>
                </div>
              ) : null}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
