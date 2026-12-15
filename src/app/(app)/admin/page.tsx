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
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin');
  return {
    title: t('metadataTitle'),
    robots: {
      index: false,
      follow: false,
    },
  };
}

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

function WeeklyActivityChart({
  weeks,
  locale,
}: {
  weeks: readonly AdminWeeklyPoint[];
  locale: Locale;
}) {
  const t = getTranslator(locale, 'admin');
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
            {t('weeklyLegendNewUsers')}{' '}
            <span className="font-semibold tabular-nums text-papel">
              ({formatIntPtBr(totalNewUsers, locale)})
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-cover bg-contraponto" />
          <span>
            {t('weeklyLegendReviews')}{' '}
            <span className="font-semibold tabular-nums text-papel">
              ({formatIntPtBr(totalReviews, locale)})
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
            const weekLabel = formatWeekStartPtBr(week.weekStart, locale);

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
                    <title>
                      {t('weeklyBarNewUsersTitle', { week: weekLabel, count: week.newUsers })}
                    </title>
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
                    <title>
                      {t('weeklyBarReviewsTitle', { week: weekLabel, count: week.reviews })}
                    </title>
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
          <caption>{t('weeklyTableCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('weeklyColWeek')}</th>
              <th scope="col">{t('weeklyColNewUsers')}</th>
              <th scope="col">{t('weeklyColReviews')}</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.weekStart}>
                <th scope="row">{formatWeekStartPtBr(week.weekStart, locale)}</th>
                <td>{formatIntPtBr(week.newUsers, locale)}</td>
                <td>{formatIntPtBr(week.reviews, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Surface>
    </div>
  );
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const [session, params, locale] = await Promise.all([
    getSessionIdentity(),
    searchParams,
    getLocale(),
  ]);

  if (!session || !isAdminUser(session.user.id)) {
    notFound();
  }

  const t = getTranslator(locale, 'admin');
  const requestedPage = parseAdminPageParam(params.pagina);
  const data = await getAdminDashboardData(requestedPage);

  if (!data) {
    return (
      <div className="space-y-6">
        <header className="space-y-1.5">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
          <p role="alert" className="text-body text-atrito">
            {t('loadError')}
          </p>
        </header>
      </div>
    );
  }

  const { stats, users, pagination } = data;
  const now = new Date();

  const funnelSteps = [
    { key: 'signed_up', label: t('funnelSignedUp'), count: stats.funnel.signedUp },
    { key: 'with_username', label: t('funnelWithUsername'), count: stats.funnel.withUsername },
    { key: 'in_a_group', label: t('funnelInGroup'), count: stats.funnel.inAGroup },
    { key: 'rated_1_plus', label: t('funnelRated1Plus'), count: stats.funnel.rated1Plus },
    { key: 'rated_5_plus', label: t('funnelRated5Plus'), count: stats.funnel.rated5Plus },
  ];

  const discoveryEntries = Object.entries(stats.discovery).sort(([a], [b]) => a.localeCompare(b));
  const maxGenreReviews = Math.max(1, ...stats.topGenres.map((genre) => genre.reviewCount));
  const storagePct = computePercent(stats.storage.dbSizeBytes, stats.storage.limitBytes, 1);
  const storageHigh = storagePct >= 80;
  const paginationSummary = t('usersPaginationSummary', {
    page: formatIntPtBr(pagination.page, locale),
    totalPages: formatIntPtBr(pagination.totalPages, locale),
    start: formatIntPtBr(pagination.rangeStart, locale),
    end: formatIntPtBr(pagination.rangeEnd, locale),
    total: formatIntPtBr(pagination.totalCount, locale),
  });

  return (
    <div className="space-y-10">
      <header className="space-y-1.5">
        <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
        <p className="text-body text-encarte">{t('subtitle')}</p>
      </header>

      {/* 1. Overview */}
      <section aria-labelledby="admin-overview-heading" className="space-y-3">
        <h2 id="admin-overview-heading" className="display-condensed text-title text-papel">
          {t('overviewHeading')}
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <StatTile
            label={t('statUsers')}
            value={formatIntPtBr(stats.overview.totalUsers, locale)}
            accent
          />
          <StatTile
            label={t('statActive7d')}
            value={formatIntPtBr(stats.overview.activeUsers7d, locale)}
          />
          <StatTile
            label={t('statActive30d')}
            value={formatIntPtBr(stats.overview.activeUsers30d, locale)}
          />
          <StatTile
            label={t('statNew7d')}
            value={formatIntPtBr(stats.overview.newUsers7d, locale)}
          />
          <StatTile
            label={t('statNew30d')}
            value={formatIntPtBr(stats.overview.newUsers30d, locale)}
          />
        </div>
      </section>

      {/* 2. Activation funnel */}
      <section
        aria-labelledby="admin-funnel-heading"
        className="space-y-3 border-t border-linha pt-8"
      >
        <h2 id="admin-funnel-heading" className="display-condensed text-title text-papel">
          {t('funnelHeading')}
        </h2>
        <ul className="space-y-3" aria-label={t('funnelListAria')}>
          {funnelSteps.map((step) => {
            const pct = computePercent(step.count, stats.funnel.signedUp, 1);
            return (
              <li key={step.key} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-body text-papel">{step.label}</span>
                  <span className="text-caption tabular-nums text-encarte">
                    <strong className="font-semibold text-papel">
                      {formatIntPtBr(step.count, locale)}
                    </strong>{' '}
                    · {formatPercentPtBr(pct, 1, locale)}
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

      {/* 3. Groups */}
      <section
        aria-labelledby="admin-groups-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-groups-heading" className="display-condensed text-title text-papel">
          {t('groupsHeading')}
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow label={t('groupsTotal')} value={formatIntPtBr(stats.groups.total, locale)} />
          <MetricRow
            label={t('groupsAvgMembers')}
            value={formatDecimalPtBr(stats.groups.avgMembers, 1, locale)}
          />
          <MetricRow
            label={t('groupsActive30d')}
            value={formatIntPtBr(stats.groups.active30d, locale)}
          />
          <MetricRow
            label={t('groupsWithRounds')}
            value={formatIntPtBr(stats.groups.withRoundsEnabled, locale)}
          />
          <MetricRow
            label={t('groupsInvitesCreated')}
            value={formatIntPtBr(stats.groups.invitesCreated, locale)}
          />
          <MetricRow
            label={t('groupsInvitesAccepted')}
            value={formatIntPtBr(stats.groups.invitesAccepted, locale)}
          />
        </dl>
      </section>

      {/* 4. Rounds */}
      <section
        aria-labelledby="admin-rounds-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-rounds-heading" className="display-condensed text-title text-papel">
          {t('roundsHeading')}
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow
            label={t('roundsOpenNow')}
            value={formatIntPtBr(stats.rounds.openNow, locale)}
          />
          <MetricRow label={t('roundsClosed')} value={formatIntPtBr(stats.rounds.closed, locale)} />
          <MetricRow
            label={t('roundsAwaitingPick')}
            value={formatIntPtBr(stats.rounds.awaitingPick, locale)}
          />
          <MetricRow
            label={t('roundsAvgParticipation')}
            value={formatPercentPtBr(stats.rounds.avgParticipationPct, 1, locale)}
          />
        </dl>
      </section>

      {/* 5. Reviews */}
      <section
        aria-labelledby="admin-reviews-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-reviews-heading" className="display-condensed text-title text-papel">
          {t('reviewsHeading')}
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow label={t('reviewsTotal')} value={formatIntPtBr(stats.reviews.total, locale)} />
          <MetricRow
            label={t('reviewsLast7d')}
            value={formatIntPtBr(stats.reviews.last7d, locale)}
          />
          <MetricRow
            label={t('reviewsAvgPerActive30d')}
            value={formatDecimalPtBr(stats.reviews.avgPerActiveUser30d, 1, locale)}
          />
          <MetricRow
            label={t('reviewsPctWithText')}
            value={formatPercentPtBr(stats.reviews.pctWithText, 1, locale)}
          />
          <MetricRow
            label={t('reviewsTrackRatings')}
            value={formatIntPtBr(stats.reviews.trackRatingsTotal, locale)}
          />
          <MetricRow
            label={t('reviewsAvgScore')}
            value={formatAverageScore(stats.reviews.avgScore)}
          />
        </dl>
      </section>

      {/* 6. Social */}
      <section
        aria-labelledby="admin-social-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-social-heading" className="display-condensed text-title text-papel">
          {t('socialHeading')}
        </h2>
        <dl className="divide-y divide-linha">
          <MetricRow
            label={t('socialFollows')}
            value={formatIntPtBr(stats.social.follows, locale)}
          />
          <MetricRow
            label={t('socialComments')}
            value={formatIntPtBr(stats.social.comments, locale)}
          />
          <MetricRow
            label={t('socialReactions')}
            value={formatIntPtBr(stats.social.reactions, locale)}
          />
          <MetricRow
            label={t('socialListenQueue')}
            value={formatIntPtBr(stats.social.listenQueueItems, locale)}
          />
        </dl>
      </section>

      {/* 7. Discover */}
      <section
        aria-labelledby="admin-discovery-heading"
        className="space-y-2 border-t border-linha pt-8"
      >
        <h2 id="admin-discovery-heading" className="display-condensed text-title text-papel">
          {t('discoveryHeading')}
        </h2>
        {discoveryEntries.length === 0 ? (
          <p className="text-body text-encarte">{t('discoveryEmpty')}</p>
        ) : (
          <dl className="divide-y divide-linha">
            {discoveryEntries.map(([kind, count]) => (
              <MetricRow
                key={kind}
                label={formatDiscoveryKindLabel(kind, locale)}
                value={formatIntPtBr(count, locale)}
              />
            ))}
          </dl>
        )}
      </section>

      {/* 8. Last 12 weeks */}
      <section
        aria-labelledby="admin-weekly-heading"
        className="space-y-3 border-t border-linha pt-8"
      >
        <h2 id="admin-weekly-heading" className="display-condensed text-title text-papel">
          {t('weeklyHeading')}
        </h2>
        <WeeklyActivityChart weeks={stats.weekly} locale={locale} />
      </section>

      {/* 9. Most rated */}
      <section aria-labelledby="admin-top-heading" className="space-y-6 border-t border-linha pt-8">
        <h2 id="admin-top-heading" className="display-condensed text-title text-papel">
          {t('topRatedHeading')}
        </h2>

        <div className="space-y-2">
          <h3 className="text-caption font-semibold text-encarte">{t('top5AlbumsHeading')}</h3>
          {stats.topAlbums.length === 0 ? (
            <p className="text-body text-encarte">{t('top5AlbumsEmpty')}</p>
          ) : (
            <List aria-label={t('top5AlbumsListAria')}>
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
                        {formatReviewCountPtBr(album.reviewCount, locale)}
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
          <h3 className="text-caption font-semibold text-encarte">{t('top5GenresHeading')}</h3>
          {stats.topGenres.length === 0 ? (
            <p className="text-body text-encarte">{t('top5GenresEmpty')}</p>
          ) : (
            <ul className="space-y-2.5" aria-label={t('top5GenresListAria')}>
              {stats.topGenres.map((genre) => {
                const widthPct = computePercent(genre.reviewCount, maxGenreReviews, 1);
                return (
                  <li key={genre.name} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-body text-papel">{genre.name}</span>
                      <span className="shrink-0 text-caption tabular-nums text-encarte">
                        {formatReviewCountPtBr(genre.reviewCount, locale)}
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

      {/* 10. Database */}
      <section
        aria-labelledby="admin-storage-heading"
        className="space-y-3 border-t border-linha pt-8"
      >
        <h2 id="admin-storage-heading" className="display-condensed text-title text-papel">
          {t('storageHeading')}
        </h2>
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-body tabular-nums text-papel">
              <strong className="font-semibold">
                {formatStorageMbPtBr(stats.storage.dbSizeBytes, locale)}
              </strong>{' '}
              <span className="text-encarte">
                {t('storageOfLimit', {
                  limit: formatStorageMbPtBr(stats.storage.limitBytes, locale),
                })}
              </span>
            </p>
            <p
              className={[
                'text-caption font-semibold tabular-nums',
                storageHigh ? 'text-atrito' : 'text-encarte',
              ].join(' ')}
            >
              {formatPercentPtBr(storagePct, 1, locale)}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label={t('storageProgressAria')}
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

      {/* 11. Users */}
      <section
        aria-labelledby="admin-users-heading"
        className="space-y-4 border-t border-linha pt-8"
      >
        <div className="space-y-1">
          <h2 id="admin-users-heading" className="display-condensed text-title text-papel">
            {t('usersHeading', { total: formatIntPtBr(pagination.totalCount, locale) })}
          </h2>
          {pagination.totalCount > 0 ? (
            <p className="text-caption tabular-nums text-encarte">{paginationSummary}</p>
          ) : null}
        </div>

        {users.length === 0 ? (
          <p className="text-body text-encarte">{t('usersEmpty')}</p>
        ) : (
          <List aria-label={t('usersListAria')}>
            {users.map((user) => {
              const displayName = user.displayName.trim() || user.username || t('usersUnnamed');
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
                        <span className="text-caption text-encarte">{t('usersNoUsername')}</span>
                      )}
                    </div>

                    <p className="text-caption text-encarte">
                      {t('usersJoinedOn', { date: formatAdminDatePtBr(user.createdAt, locale) })} ·{' '}
                      {formatLastActivityPtBr(user.lastActivityAt, now, locale)}
                    </p>

                    <p className="text-caption tabular-nums text-encarte">
                      {formatReviewCountPtBr(user.reviewCount, locale)} ·{' '}
                      {formatGroupCountPtBr(user.groupCount, locale)}
                    </p>
                  </div>
                </li>
              );
            })}
          </List>
        )}

        {pagination.totalCount > 0 ? (
          <nav
            aria-label={t('paginationNavAria')}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4"
          >
            <p className="text-caption tabular-nums text-encarte">{paginationSummary}</p>

            <div className="flex items-center gap-2">
              {pagination.hasPrev ? (
                <Link
                  href={buildAdminPageHref(pagination.page - 1)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('paginationPrev')}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2 text-caption font-semibold text-encarte/50 select-none"
                >
                  {t('paginationPrev')}
                </span>
              )}

              {pagination.hasNext ? (
                <Link
                  href={buildAdminPageHref(pagination.page + 1)}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('paginationNext')}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2 text-caption font-semibold text-encarte/50 select-none"
                >
                  {t('paginationNext')}
                </span>
              )}
            </div>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
