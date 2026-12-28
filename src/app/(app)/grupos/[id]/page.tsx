import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FeaturedRoundCard } from '@/components/groups/featured-round-card';
import { GroupFirstSteps } from '@/components/groups/group-first-steps';
import { GroupMatchRanking } from '@/components/groups/group-match-ranking';
import { GroupPickerOrder } from '@/components/groups/group-picker-order';
import { GroupTabsNav } from '@/components/groups/group-tabs-nav';
import { GroupAwardsSection } from '@/components/retention/group-awards-section';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { isUuid } from '@/lib/data/albums';
import { getGroupDetail, getGroupRow } from '@/lib/data/groups';
import { getGroupMatchRanking } from '@/lib/data/match';
import { getGroupSeasonAwards } from '@/lib/data/retention';
import { ensureGroupRoundsAdvanced, getGroupRoundsOverview } from '@/lib/data/rounds';
import { canManageGroup, formatMemberCount } from '@/lib/domain/group';
import { buildGroupTabHref, filterIndications, resolveGroupTab } from '@/lib/domain/group-page';
import { listAvailableSeasons, parseSeasonKey } from '@/lib/domain/retention';
import { formatRoundClosesLabel } from '@/lib/domain/round';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { GroupAlbumsList } from './group-albums-list';
import { GroupManageMenu } from './group-manage-menu';
import { GroupMembersList } from './group-members-list';

export const dynamic = 'force-dynamic';

interface GroupPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const NEUTRAL_BUTTON_CLASS =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export async function generateMetadata({ params }: GroupPageProps): Promise<Metadata> {
  const [{ id }, session, t] = await Promise.all([
    params,
    getSessionIdentity(),
    getTranslations('groups'),
  ]);
  if (!isUuid(id)) {
    return { title: t('metadataNotFound') };
  }

  if (!session) {
    return { title: t('metadataGroupFallback') };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: t('metadataNotFound') };
  }

  return { title: group.name };
}

export default async function GroupPage({ params, searchParams }: GroupPageProps) {
  const [session, { id }, query, locale] = await Promise.all([
    getSessionIdentity(),
    params,
    searchParams,
    getLocale(),
  ]);
  if (!session) {
    redirect('/login');
  }

  if (!isUuid(id)) {
    notFound();
  }

  const resolvedTab = resolveGroupTab(query.aba);
  const rawSeason = firstParam(query.temporada).trim();
  if (resolvedTab.legacy) {
    // Links from before the rework (?aba=albuns|match|premios|atividade) keep working.
    redirect(
      buildGroupTabHref(id, resolvedTab.tab, {
        temporada: resolvedTab.tab === 'ranking' ? rawSeason || null : null,
        anchor: resolvedTab.anchor,
      }),
    );
  }

  const t = getTranslator(locale, 'groups');
  const activeTab = resolvedTab.tab;
  const selectedSeason = parseSeasonKey(query.temporada);
  const justCreated = firstParam(query.criado) === '1';

  // Wave 1: lazy round advancement (only creates/updates awaiting_pick rounds) runs alongside
  // group detail (without activity) and the Ranking tab's read queries.
  const [, detail, matchRanking, seasonAwards] = await Promise.all([
    ensureGroupRoundsAdvanced(session.supabase, id),
    getGroupDetail(session.supabase, id, session.user.id, { includeActivity: false }),
    activeTab === 'ranking' ? getGroupMatchRanking(session.supabase, id) : Promise.resolve([]),
    activeTab === 'ranking'
      ? getGroupSeasonAwards(session.supabase, id, selectedSeason)
      : Promise.resolve([]),
  ]);

  if (!detail) {
    notFound();
  }

  const availableSeasons = listAvailableSeasons(detail.group.createdAt);
  const canManage = canManageGroup(detail.viewerRole);
  const visibleAvatars = detail.members.slice(0, 5);
  const overflowCount = Math.max(0, detail.members.length - visibleAvatars.length);

  // Wave 2: rounds overview (reuses the request-memoized advancement from Wave 1).
  const roundsOverview = await getGroupRoundsOverview(
    session.supabase,
    detail.group.id,
    session.user.id,
    detail.group.roundsEnabled,
    detail.allMemberIds,
  );

  const featuredRound = roundsOverview.featuredRound;
  const indications = filterIndications(
    detail.albums,
    roundsOverview.rounds.map((round) => round.album?.id),
  );

  return (
    <TranslationsProvider namespaces={['groups', 'social']}>
      <div className="space-y-6">
        <div className="space-y-4">
          <Link
            href="/grupos"
            className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
          >
            {t('backToGroups')}
          </Link>

          {justCreated ? (
            <p role="status" className="text-caption font-semibold text-agulha">
              {t('justCreatedStatus')}
            </p>
          ) : null}

          <header className="space-y-4">
            <div className="space-y-2">
              <h1 className="display-condensed text-headline text-papel">{detail.group.name}</h1>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center -space-x-2" aria-hidden="true">
                  {visibleAvatars.map((member) => (
                    <Avatar
                      key={member.userId}
                      name={member.displayName}
                      src={member.avatarUrl}
                      color={member.avatarColor}
                      size="sm"
                      decorative
                      className="ring-2 ring-vinil"
                    />
                  ))}
                  {overflowCount > 0 ? (
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-capa text-[0.75rem] font-semibold tabular-nums text-encarte ring-2 ring-vinil">
                      +{overflowCount}
                    </span>
                  ) : null}
                </div>

                <p className="text-caption tabular-nums text-encarte">
                  {formatMemberCount(detail.members.length, locale)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Always neutral: on the Rounds tab, the round card or the first steps hold the only lime action. */}
              <Link href={`/buscar?grupo=${detail.group.id}`} className={NEUTRAL_BUTTON_CLASS}>
                {t('addAlbumCta')}
              </Link>

              {canManage ? <GroupManageMenu groupId={detail.group.id} /> : null}
            </div>
          </header>
        </div>

        <GroupTabsNav groupId={detail.group.id} active={activeTab} locale={locale} />

        {activeTab === 'indicacoes' ? (
          <GroupAlbumsList
            groupId={detail.group.id}
            viewerId={session.user.id}
            viewerRole={detail.viewerRole}
            initialAlbums={indications}
          />
        ) : activeTab === 'rodadas' ? (
          <section aria-label={t('roundsSectionAria')} className="space-y-4">
            {featuredRound && roundsOverview.featuredStatus ? (
              <FeaturedRoundCard
                groupId={detail.group.id}
                round={featuredRound}
                progress={roundsOverview.featuredProgress}
                viewerId={session.user.id}
                action={roundsOverview.featuredStatus.action}
                locale={locale}
              />
            ) : null}
            {roundsOverview.roundsEnabled && detail.members.length >= 2 ? (
              <GroupPickerOrder
                members={detail.members}
                currentRound={featuredRound}
                viewerId={session.user.id}
                locale={locale}
              />
            ) : null}
            {roundsOverview.rounds.length === 0 ? (
              canManage ? (
                <GroupFirstSteps
                  groupId={detail.group.id}
                  memberCount={detail.members.length}
                  roundsEnabled={roundsOverview.roundsEnabled}
                  locale={locale}
                />
              ) : (
                <p className="max-w-[54ch] py-6 text-body text-encarte">
                  {t('roundsEmptyBase')}
                  {t('roundsEmptyMemberHint')}
                </p>
              )
            ) : (
              <List aria-label={t('roundsHistoryAria')}>
                {roundsOverview.rounds.map((round) => {
                  const statusText =
                    round.state === 'awaiting_pick'
                      ? t('awaitingPickStatus')
                      : round.state === 'open' && round.closesAt
                        ? formatRoundClosesLabel(round.closesAt, undefined, locale)
                        : t('closedStatus');

                  return (
                    <ListRow
                      key={round.id}
                      href={`/grupos/${detail.group.id}/rodadas/${round.number}`}
                      leading={
                        round.album ? (
                          <Cover
                            src={round.album.coverUrl}
                            alt=""
                            size="sm"
                            seed={`${round.album.artist}-${round.album.title}`}
                          />
                        ) : (
                          <div
                            aria-hidden="true"
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-cover border border-linha bg-capa text-caption font-semibold tabular-nums text-encarte"
                          >
                            {round.number}
                          </div>
                        )
                      }
                      trailing={
                        round.state === 'closed' && round.groupScore ? (
                          <GroupScoreBadge groupScore={round.groupScore} variant="compact" />
                        ) : round.state === 'open' ? (
                          <span className="rounded-pill border border-agulha/40 px-2.5 py-0.5 text-[0.75rem] font-semibold text-agulha">
                            {t('openBadge')}
                          </span>
                        ) : null
                      }
                    >
                      <p className="text-caption font-semibold tabular-nums text-encarte">
                        {t('roundNumberHeading', { number: round.number })}
                      </p>
                      <p className="truncate text-body font-semibold text-papel">
                        {round.album ? round.album.title : t('albumNotPickedYet')}
                      </p>
                      <p className="truncate text-caption text-encarte">
                        {round.album
                          ? round.album.artist
                          : round.picker
                            ? t('pickerTurnShort', { name: round.picker.displayName })
                            : t('awaitingPickStatus')}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-caption tabular-nums text-encarte/80">{statusText}</p>
                        {round.state === 'closed' && round.groupScore?.isControversial ? (
                          <span
                            data-testid="group-score-polemica"
                            className="inline-flex items-center rounded-pill border border-atrito/40 bg-capa px-2 py-0.5 text-[0.75rem] font-semibold leading-none text-atrito"
                          >
                            {t('polemicaPill')}
                          </span>
                        ) : null}
                      </div>
                    </ListRow>
                  );
                })}
              </List>
            )}
          </section>
        ) : activeTab === 'ranking' ? (
          <div className="space-y-10">
            <section aria-labelledby="group-ranking-match" className="space-y-4">
              <h2 id="group-ranking-match" className="display-condensed text-title text-papel">
                {t('matchHeading')}
              </h2>
              <GroupMatchRanking
                ranking={matchRanking}
                viewerId={session.user.id}
                locale={locale}
              />
            </section>

            <section
              id="premios"
              aria-labelledby="group-ranking-awards"
              className="scroll-mt-24 space-y-4 border-t border-linha pt-8"
            >
              <h2 id="group-ranking-awards" className="display-condensed text-title text-papel">
                {t('awardsHeading')}
              </h2>
              <GroupAwardsSection
                groupId={detail.group.id}
                viewerId={session.user.id}
                selectedSeason={selectedSeason}
                availableSeasons={availableSeasons}
                awards={seasonAwards}
              />
            </section>

            <div className="border-t border-linha pt-6">
              <Link
                href={`/grupos/${detail.group.id}/retrospectiva`}
                className={NEUTRAL_BUTTON_CLASS}
              >
                {t('retrospectiveCta')}
              </Link>
            </div>
          </div>
        ) : (
          <GroupMembersList
            groupId={detail.group.id}
            groupName={detail.group.name}
            viewerId={session.user.id}
            viewerRole={detail.viewerRole}
            members={detail.members}
          />
        )}
      </div>
    </TranslationsProvider>
  );
}
