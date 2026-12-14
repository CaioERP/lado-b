import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Surface } from '@/components/ui/surface';
import { isAdminUser } from '@/lib/admin/access';
import { getAdminDashboardData } from '@/lib/data/admin';
import {
  buildAdminPageHref,
  computePercent,
  formatAdminDatePtBr,
  formatDecimalPtBr,
  formatDiscoveryKindLabel,
  formatGroupCountPtBr,
  formatIntPtBr,
  formatLastActivityPtBr,
  formatPercentPtBr,
  formatReviewCountPtBr,
  formatStorageMbPtBr,
  formatWeekStartPtBr,
  parseAdminPageParam,
  type AdminWeeklyPoint,
} from '@/lib/domain/admin';
import { formatAverageScore } from '@/lib/domain/score';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin',
  robots: {
    index: false,
    follow: false,
  },
};

interface AdminPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}

function StatTile({ label, value, hint, accent = false }: StatTileProps) {
  return (
    <div className="rounded-control border border-linha bg-capa px-3.5 py-3">
      <p className="text-caption text-encarte">{label}</p>
      <p
        className={[
          'display-condensed mt-1 text-title tabular-nums',
          accent ? 'text-agulha' : 'text-papel',
        ].join(' ')}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[0.75rem] tabular-nums text-encarte">{hint}</p> : null}
    </div>
  );
}

interface MetricRowProps {
  label: string;
  value: string;
}

function MetricRow({ label, value }: MetricRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-body text-encarte">{label}</dt>
      <dd className="display-condensed text-sub tabular-nums text-papel">{value}</dd>
    </div>
  );
}

function WeeklyActivityChart({ weeks }: { weeks: readonly AdminWeeklyPoint[] }) {
  const maxVal = Math.max(1, ...weeks.map((week) => Math.max(week.newUsers, week.reviews)));
  const totalNewUsers = weeks.reduce((sum, w) => sum + w.newUsers, 0);
  const totalReviews = weeks.reduce((sum, w) => sum + w.reviews, 0);

  const chartWidth = 600;
  const chartHeight = 168;
  const plotTop = 14;
  const plotBottom = 136;
  const plotHeight = plotBottom - plotTop;
  const slotWidth = weeks.length > 0 ? chartWidth / weeks.length : chartWidth;
  const barWidth = Math.min(16, Math.max(8, Math.floor((slotWidth - 14) / 2)));
  const barGap = 4;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-caption text-encarte">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-cover bg-agulha" />
          <span>
            Novos usuários{' '}
            <span className="font-semibold tabular-nums text-papel">
              ({formatIntPtBr(totalNewUsers)})
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-cover bg-contraponto" />
          <span>
            Avaliações{' '}
            <span className="font-semibold tabular-nums text-papel">
              ({formatIntPtBr(totalReviews)})
            </span>
          </span>
        </span>
      </div>

      <Surface padding="sm">
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="block h-auto w-full"
        >
          {/* Baseline and midpoint guide lines */}
          <line
            x1="0"
            y1={plotTop}
            x2={chartWidth}
            y2={plotTop}
            stroke="var(--linha)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1="0"
            y1={plotTop + plotHeight / 2}
            x2={chartWidth}
            y2={plotTop + plotHeight / 2}
            stroke="var(--linha)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1="0"
            y1={plotBottom}
            x2={chartWidth}
            y2={plotBottom}
            stroke="var(--linha)"
            strokeWidth="1"
          />

          {weeks.map((week, index) => {
            const centerX = index * slotWidth + slotWidth / 2;
            const userBarH =
              week.newUsers > 0
                ? Math.max(4, Math.round((week.newUsers / maxVal) * plotHeight))
                : 0;
            const reviewBarH =
              week.reviews > 0 ? Math.max(4, Math.round((week.reviews / maxVal) * plotHeight)) : 0;
            const userX = centerX - barWidth - barGap / 2;
            const reviewX = centerX + barGap / 2;
            const showLabel = index % 2 === 0 || index === weeks.length - 1;
            const weekLabel = formatWeekStartPtBr(week.weekStart);

            return (
              <g key={week.weekStart}>
                {userBarH > 0 ? (
                  <rect
                    x={userX}
                    y={plotBottom - userBarH}
                    width={barWidth}
                    height={userBarH}
                    rx="2"
                    fill="var(--agulha)"
                  >
                    <title>{`Semana de ${weekLabel}: ${week.newUsers} novos usuários`}</title>
                  </rect>
                ) : (
                  <rect
                    x={userX}
                    y={plotBottom - 1}
                    width={barWidth}
                    height={1}
                    fill="var(--linha)"
                  />
                )}

                {reviewBarH > 0 ? (
                  <rect
                    x={reviewX}
                    y={plotBottom - reviewBarH}
                    width={barWidth}
                    height={reviewBarH}
                    rx="2"
                    fill="var(--contraponto)"
                  >
                    <title>{`Semana de ${weekLabel}: ${week.reviews} avaliações`}</title>
                  </rect>
                ) : (
                  <rect
                    x={reviewX}
                    y={plotBottom - 1}
                    width={barWidth}
                    height={1}
                    fill="var(--linha)"
                  />
                )}

                {showLabel ? (
                  <text
                    x={centerX}
                    y={chartHeight - 8}
                    textAnchor="middle"
                    fill="var(--encarte)"
                    fontSize="11"
                  >
                    {weekLabel}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        <table className="sr-only">
          <caption>Novos usuários e avaliações nas últimas 12 semanas</caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col">Novos usuários</th>
              <th scope="col">Avaliações</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.weekStart}>
                <th scope="row">{formatWeekStartPtBr(week.weekStart)}</th>
                <td>{formatIntPtBr(week.newUsers)}</td>
                <td>{formatIntPtBr(week.reviews)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Surface>
    </div>
  );
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const [session, params] = await Promise.all([getSessionIdentity(), searchParams]);

  if (!session || !isAdminUser(session.user.id)) {
    notFound();
  }

  const requestedPage = parseAdminPageParam(params.pagina);
  const data = await getAdminDashboardData(requestedPage);

  if (!data) {
    return (
      <div className="space-y-6">
        <header className="space-y-1.5">
          <h1 className="display-condensed text-headline text-papel">Painel</h1>
          <p role="alert" className="text-body text-atrito">
            Não foi possível carregar as métricas agora. Verifique a configuração do servidor e
            tente novamente.
          </p>
        </header>
      </div>
    );
  }

  const { stats, users, pagination } = data;
  const now = new Date();

  const funnelSteps = [
    { key: 'signed_up', label: 'Cadastrados', count: stats.funnel.signedUp },
    { key: 'with_username', label: 'Com @username', count: stats.funnel.withUsername },
    { key: 'in_a_group', label: 'Em um grupo', count: stats.funnel.inAGroup },
    { key: 'rated_1_plus', label: '1+ avaliação', count: stats.funnel.rated1Plus },
    { key: 'rated_5_plus', label: '5+ avaliações', count: stats.funnel.rated5Plus },
  ];

  const discoveryEntries = Object.entries(stats.discovery).sort(([a], [b]) => a.localeCompare(b));
  const maxGenreReviews = Math.max(1, ...stats.topGenres.map((genre) => genre.reviewCount));
  const storagePct = computePercent(stats.storage.dbSizeBytes, stats.storage.limitBytes, 1);
  const storageHigh = storagePct >= 80;

  return (
    <div className="space-y-10">
      <header className="space-y-1.5">
        <h1 className="display-condensed text-headline text-papel">Painel</h1>
        <p className="text-body text-encarte">
          Métricas agregadas de uso e atividade recente no Lado B.
        </p>
      </header>

      {/* 1. Visão geral */}
      <section aria-labelledby="admin-overview-heading" className="space-y-3">
        <h2 id="admin-overview-heading" className="display-condensed text-title text-papel">
          Visão geral
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <StatTile label="Usuários" value={formatIntPtBr(stats.overview.totalUsers)} accent />
          <StatTile label="Ativos (7d)" value={formatIntPtBr(stats.overview.activeUsers7d)} />
          <StatTile label="Ativos (30d)" value={formatIntPtBr(stats.overview.activeUsers30d)} />
          <StatTile label="Novos (7d)" value={formatIntPtBr(stats.overview.newUsers7d)} />
          <StatTile label="Novos (30d)" value={formatIntPtBr(stats.overview.newUsers30d)} />
        </div>
      </section>

      {/* 2. Funil de ativação */}
      <section
        aria-labelledby="admin-funnel-heading"
        className="space-y-3 border-t border-linha pt-8"
      >
        <h2 id="admin-funnel-heading" className="display-condensed text-title text-papel">
          Funil de ativação
        </h2>
        <ul className="space-y-3" aria-label="Etapas do funil de ativação">
          {funnelSteps.map((step) => {
            const pct = computePercent(step.count, stats.funnel.signedUp, 1);
            return (
              <li key={step.key} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-body text-papel">{step.label}</span>
                  <span className="text-caption tabular-nums text-encarte">
                    <strong className="font-semibold text-papel">
                      {formatIntPtBr(step.count)}
                    </strong>{' '}
                    · {formatPercentPtBr(pct)}
                  </span>
                </div>
                <div aria-hidden="true" className="h-2 w-full overflow-hidden rounded-pill bg-capa">
                  <div
                    className="h-full rounded-pill bg-contraponto"
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* 3. Grupos */}
      <section
        aria-labelledby="admin-groups-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-groups-heading" className="display-condensed text-title text-papel">
          Grupos
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow label="Total de grupos" value={formatIntPtBr(stats.groups.total)} />
          <MetricRow
            label="Média de membros por grupo"
            value={formatDecimalPtBr(stats.groups.avgMembers)}
          />
          <MetricRow label="Grupos ativos (30d)" value={formatIntPtBr(stats.groups.active30d)} />
          <MetricRow
            label="Com rodadas ativas"
            value={formatIntPtBr(stats.groups.withRoundsEnabled)}
          />
          <MetricRow label="Convites criados" value={formatIntPtBr(stats.groups.invitesCreated)} />
          <MetricRow label="Convites aceitos" value={formatIntPtBr(stats.groups.invitesAccepted)} />
        </dl>
      </section>

      {/* 4. Rodadas */}
      <section
        aria-labelledby="admin-rounds-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-rounds-heading" className="display-condensed text-title text-papel">
          Rodadas
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow label="Abertas agora" value={formatIntPtBr(stats.rounds.openNow)} />
          <MetricRow label="Encerradas" value={formatIntPtBr(stats.rounds.closed)} />
          <MetricRow label="Aguardando escolha" value={formatIntPtBr(stats.rounds.awaitingPick)} />
          <MetricRow
            label="Participação média (encerradas)"
            value={formatPercentPtBr(stats.rounds.avgParticipationPct)}
          />
        </dl>
      </section>

      {/* 5. Avaliações */}
      <section
        aria-labelledby="admin-reviews-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-reviews-heading" className="display-condensed text-title text-papel">
          Avaliações
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow label="Total de avaliações" value={formatIntPtBr(stats.reviews.total)} />
          <MetricRow label="Últimos 7 dias" value={formatIntPtBr(stats.reviews.last7d)} />
          <MetricRow
            label="Média por usuário ativo (30d)"
            value={formatDecimalPtBr(stats.reviews.avgPerActiveUser30d)}
          />
          <MetricRow
            label="Avaliações com texto"
            value={formatPercentPtBr(stats.reviews.pctWithText)}
          />
          <MetricRow
            label="Notas por faixa"
            value={formatIntPtBr(stats.reviews.trackRatingsTotal)}
          />
          <MetricRow label="Nota média geral" value={formatAverageScore(stats.reviews.avgScore)} />
        </dl>
      </section>

      {/* 6. Social */}
      <section
        aria-labelledby="admin-social-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-social-heading" className="display-condensed text-title text-papel">
          Social
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow label="Seguidores (conexões)" value={formatIntPtBr(stats.social.follows)} />
          <MetricRow label="Comentários" value={formatIntPtBr(stats.social.comments)} />
          <MetricRow label="Reações" value={formatIntPtBr(stats.social.reactions)} />
          <MetricRow
            label="Discos na fila para ouvir"
            value={formatIntPtBr(stats.social.listenQueueItems)}
          />
        </dl>
      </section>

      {/* 7. Descobrir */}
      <section
        aria-labelledby="admin-discovery-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-discovery-heading" className="display-condensed text-title text-papel">
          Descobrir
        </h2>
        {discoveryEntries.length === 0 ? (
          <p className="text-body text-encarte">Nenhum feedback registrado ainda.</p>
        ) : (
          <dl className="divide-y divide-linha">
            {discoveryEntries.map(([kind, count]) => (
              <MetricRow
                key={kind}
                label={formatDiscoveryKindLabel(kind)}
                value={formatIntPtBr(count)}
              />
            ))}
          </dl>
        )}
      </section>

      {/* 8. Últimas 12 semanas */}
      <section
        aria-labelledby="admin-weekly-heading"
        className="space-y-3 border-t border-linha pt-8"
      >
        <h2 id="admin-weekly-heading" className="display-condensed text-title text-papel">
          Últimas 12 semanas
        </h2>
        <WeeklyActivityChart weeks={stats.weekly} />
      </section>

      {/* 9. Mais avaliados */}
      <section aria-labelledby="admin-top-heading" className="space-y-6 border-t border-linha pt-8">
        <h2 id="admin-top-heading" className="display-condensed text-title text-papel">
          Mais avaliados
        </h2>

        <div className="space-y-2">
          <h3 className="text-caption font-semibold text-encarte">Top 5 discos</h3>
          {stats.topAlbums.length === 0 ? (
            <p className="text-body text-encarte">Nenhuma avaliação registrada ainda.</p>
          ) : (
            <List aria-label="Top 5 discos mais avaliados">
              {stats.topAlbums.map((album) => (
                <ListRow
                  key={album.albumId ?? `${album.artist}-${album.title}`}
                  href={album.albumId ? `/album/${album.albumId}` : undefined}
                  leading={
                    <Cover
                      src={album.coverUrl}
                      alt=""
                      size="sm"
                      seed={`${album.artist}-${album.title}`}
                    />
                  }
                  trailing={
                    <div className="text-right tabular-nums">
                      <p className="display-condensed text-sub text-papel">
                        {formatAverageScore(album.avgScore)}
                      </p>
                      <p className="text-[0.75rem] text-encarte">
                        {formatReviewCountPtBr(album.reviewCount)}
                      </p>
                    </div>
                  }
                >
                  <p className="truncate text-body font-semibold text-papel">{album.title}</p>
                  <p className="truncate text-caption text-encarte">{album.artist}</p>
                </ListRow>
              ))}
            </List>
          )}
        </div>

        <div className="space-y-2.5">
          <h3 className="text-caption font-semibold text-encarte">Top 5 gêneros</h3>
          {stats.topGenres.length === 0 ? (
            <p className="text-body text-encarte">Nenhum gênero avaliado ainda.</p>
          ) : (
            <ul className="space-y-2.5" aria-label="Top 5 gêneros mais avaliados">
              {stats.topGenres.map((genre) => {
                const widthPct = computePercent(genre.reviewCount, maxGenreReviews, 1);
                return (
                  <li key={genre.name} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-body text-papel">{genre.name}</span>
                      <span className="shrink-0 text-caption tabular-nums text-encarte">
                        {formatReviewCountPtBr(genre.reviewCount)}
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="h-1.5 w-full overflow-hidden rounded-pill bg-capa"
                    >
                      <div
                        className="h-full rounded-pill bg-contraponto"
                        style={{ width: `${Math.min(100, Math.max(0, widthPct))}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* 10. Banco de dados */}
      <section
        aria-labelledby="admin-storage-heading"
        className="space-y-3 border-t border-linha pt-8"
      >
        <h2 id="admin-storage-heading" className="display-condensed text-title text-papel">
          Banco de dados
        </h2>
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-body tabular-nums text-papel">
              <strong className="font-semibold">
                {formatStorageMbPtBr(stats.storage.dbSizeBytes)}
              </strong>{' '}
              <span className="text-encarte">
                de {formatStorageMbPtBr(stats.storage.limitBytes)}
              </span>
            </p>
            <p
              className={[
                'text-caption font-semibold tabular-nums',
                storageHigh ? 'text-atrito' : 'text-encarte',
              ].join(' ')}
            >
              {formatPercentPtBr(storagePct)}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Uso do banco de dados"
            aria-valuenow={Math.round(storagePct)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-pill bg-capa"
          >
            <div
              className={['h-full rounded-pill', storageHigh ? 'bg-atrito' : 'bg-contraponto'].join(
                ' ',
              )}
              style={{ width: `${Math.min(100, Math.max(storagePct > 0 ? 2 : 0, storagePct))}%` }}
            />
          </div>
        </div>
      </section>

      {/* 11. Usuários */}
      <section
        aria-labelledby="admin-users-heading"
        className="space-y-4 border-t border-linha pt-8"
      >
        <div className="space-y-1">
          <h2 id="admin-users-heading" className="display-condensed text-title text-papel">
            Usuários · {formatIntPtBr(pagination.totalCount)} no total
          </h2>
          {pagination.totalCount > 0 ? (
            <p className="text-caption tabular-nums text-encarte">
              Página {formatIntPtBr(pagination.page)} de {formatIntPtBr(pagination.totalPages)} ·{' '}
              {formatIntPtBr(pagination.rangeStart)}–{formatIntPtBr(pagination.rangeEnd)} de{' '}
              {formatIntPtBr(pagination.totalCount)}
            </p>
          ) : null}
        </div>

        {users.length === 0 ? (
          <p className="text-body text-encarte">Nenhum usuário cadastrado ainda.</p>
        ) : (
          <List aria-label="Lista de usuários">
            {users.map((user) => {
              const displayName = user.displayName.trim() || user.username || 'Sem nome';
              return (
                <li key={user.userId} className="flex items-start gap-3 py-3.5">
                  <Avatar
                    name={displayName}
                    src={user.avatarUrl}
                    color={user.avatarColor}
                    size="md"
                    decorative
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p className="truncate text-body font-semibold text-papel">{displayName}</p>
                      {user.username ? (
                        <Link
                          href={`/u/${user.username}`}
                          className="truncate text-caption text-encarte underline-offset-4 transition-colors hover:text-agulha hover:underline"
                        >
                          @{user.username}
                        </Link>
                      ) : (
                        <span className="text-caption text-encarte">sem @username</span>
                      )}
                    </div>

                    <p className="text-caption text-encarte">
                      entrou em {formatAdminDatePtBr(user.createdAt)} ·{' '}
                      {formatLastActivityPtBr(user.lastActivityAt, now)}
                    </p>

                    <p className="text-caption tabular-nums text-encarte">
                      {formatReviewCountPtBr(user.reviewCount)} ·{' '}
                      {formatGroupCountPtBr(user.groupCount)}
                    </p>
                  </div>
                </li>
              );
            })}
          </List>
        )}

        {pagination.totalCount > 0 ? (
          <nav
            aria-label="Paginação de usuários"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4"
          >
            <p className="text-caption tabular-nums text-encarte">
              Página {formatIntPtBr(pagination.page)} de {formatIntPtBr(pagination.totalPages)} ·{' '}
              {formatIntPtBr(pagination.rangeStart)}–{formatIntPtBr(pagination.rangeEnd)} de{' '}
              {formatIntPtBr(pagination.totalCount)}
            </p>

            <div className="flex items-center gap-2">
              {pagination.hasPrev ? (
                <Link
                  href={buildAdminPageHref(pagination.page - 1)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Anterior
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2 text-caption font-semibold text-encarte/50 select-none"
                >
                  Anterior
                </span>
              )}

              {pagination.hasNext ? (
                <Link
                  href={buildAdminPageHref(pagination.page + 1)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Próxima
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2 text-caption font-semibold text-encarte/50 select-none"
                >
                  Próxima
                </span>
              )}
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
