import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { MatchNumber } from '@/components/match/match-number';
import { GroupAwardsSection } from '@/components/retention/group-awards-section';
import { RoundHowItWorks } from '@/components/rounds/round-how-it-works';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { PolemicaBlock } from '@/components/social/polemica-block';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { isUuid } from '@/lib/data/albums';
import { getGroupActivity, getGroupDetail, getGroupRow } from '@/lib/data/groups';
import { getGroupMatchRanking } from '@/lib/data/match';
import { getGroupSeasonAwards } from '@/lib/data/retention';
import { advanceGroupRounds, getGroupRoundsOverview } from '@/lib/data/rounds';
import { getGroupPolemica, getGroupReviewsSocial } from '@/lib/data/social';
import { canManageGroup, formatMemberCount } from '@/lib/domain/group';
import type { MatchConfidence } from '@/lib/domain/match';
import { listAvailableSeasons, parseSeasonKey } from '@/lib/domain/retention';
import { formatReviewDatePtBr, formatReviewTag } from '@/lib/domain/review';
import {
  formatPickerTurnHeadline,
  formatRoundClosesLabel,
  formatRoundProgressLabel,
} from '@/lib/domain/round';
import { REACTION_KINDS, type ReviewSocialData } from '@/lib/domain/social';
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

type GroupTab = 'albuns' | 'rodadas' | 'atividade' | 'match' | 'premios' | 'membros';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function parseTab(raw: string): GroupTab {
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'albuns' ||
    normalized === 'atividade' ||
    normalized === 'match' ||
    normalized === 'premios' ||
    normalized === 'membros'
  ) {
    return normalized;
  }
  return 'rodadas';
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

  const t = getTranslator(locale, 'groups');
  const activeTab = parseTab(firstParam(query.aba));
  const selectedSeason = parseSeasonKey(query.temporada);
  const justCreated = firstParam(query.criado) === '1';

  // Wave 1: lazy round advancement (only creates/updates awaiting_pick rounds) runs alongside
  // group detail (without activity), group polêmica, and tab-specific read queries.
  const [, detail, groupPolemica, matchRanking, seasonAwards] = await Promise.all([
    advanceGroupRounds(session.supabase, id),
    getGroupDetail(session.supabase, id, session.user.id, { includeActivity: false }),
    getGroupPolemica(session.supabase, id),
    activeTab === 'match' ? getGroupMatchRanking(session.supabase, id) : Promise.resolve([]),
    activeTab === 'premios'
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

  const memberIds = detail.members.map((m) => m.userId);
  const albumIds = detail.albums.map((a) => a.albumId);

  // Wave 2 + 3: rounds overview (already advanced in Wave 1) and, only on `atividade`,
  // group activity followed by its social threads run concurrently.
  const [roundsOverview, activityBundle] = await Promise.all([
    getGroupRoundsOverview(
      session.supabase,
      detail.group.id,
      session.user.id,
      detail.group.roundsEnabled,
      detail.allMemberIds,
      { skipAdvance: true },
    ),
    activeTab === 'atividade'
      ? (async () => {
          const activity = await getGroupActivity(session.supabase, albumIds, memberIds);
          const activitySocial =
            activity.length > 0
              ? await getGroupReviewsSocial(
                  session.supabase,
                  detail.group.id,
                  activity.map((item) => item.id),
                  session.user.id,
                )
              : ({} as Record<string, ReviewSocialData>);
          return { activity, activitySocial };
        })()
      : Promise.resolve({
          activity: detail.activity,
          activitySocial: {} as Record<string, ReviewSocialData>,
        }),
  ]);

  const { activity, activitySocial } = activityBundle;

  const viewerPairs = matchRanking.filter(
    (pair) => pair.userA.id === session.user.id || pair.userB.id === session.user.id,
  );

  const featuredRound = roundsOverview.featuredRound;
  const isViewerPicker = featuredRound?.picker?.id === session.user.id;
  const roundHasPrimaryCta = Boolean(
    featuredRound &&
    ((featuredRound.state === 'awaiting_pick' && isViewerPicker) ||
      (featuredRound.state === 'open' && !roundsOverview.viewerHasReviewedFeatured)),
  );
  const featuredRatedCount = roundsOverview.featuredProgress.filter((m) => m.hasReviewed).length;
  const openRoundNumber = roundsOverview.rounds.find((r) => r.state === 'open')?.number ?? null;
  const now = new Date();

  function formatConfidence(confidence: MatchConfidence): string {
    switch (confidence) {
      case 'preliminar':
        return t('confidencePreliminar');
      case 'confiavel':
        return t('confidenceConfiavel');
      case 'solido':
        return t('confidenceSolido');
    }
  }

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

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href={`/buscar?grupo=${detail.group.id}`}
                className={
                  roundHasPrimaryCta
                    ? 'inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha'
                    : 'inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80'
                }
              >
                {t('addAlbumCta')}
              </Link>

              <Link
                href={`/grupos/${detail.group.id}/retrospectiva`}
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
              >
                {t('retrospectiveCta')}
              </Link>

              {canManage ? <GroupManageMenu groupId={detail.group.id} /> : null}
            </div>
          </header>
        </div>

        {/* Featured round block at top inside Surface */}
        {featuredRound ? (
          <Surface as="section" aria-label={t('featuredRoundAria')} className="space-y-4">
            {featuredRound.state === 'awaiting_pick' ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="display-condensed text-title text-papel">
                    {t('roundNumberHeading', { number: featuredRound.number })}
                  </h2>
                  <span className="text-caption text-encarte">{t('awaitingPickStatus')}</span>
                </div>

                <p className="text-body text-papel">
                  {formatPickerTurnHeadline(
                    featuredRound.picker?.displayName ?? t('fallbackPicker'),
                    isViewerPicker,
                    featuredRound.pickerDeadline,
                    undefined,
                    locale,
                  )}
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  {isViewerPicker ? (
                    <Link
                      href={`/buscar?grupo=${detail.group.id}&rodada=${featuredRound.id}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                    >
                      {t('pickAlbumCta')}
                    </Link>
                  ) : null}
                  <Link
                    href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                  >
                    {t('viewRoundCta')}
                  </Link>
                </div>
              </>
            ) : featuredRound.state === 'open' && featuredRound.album ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="display-condensed text-title text-papel">
                    {t('roundNumberHeading', { number: featuredRound.number })}
                  </h2>
                  {featuredRound.closesAt ? (
                    <span className="text-caption tabular-nums text-encarte">
                      {formatRoundClosesLabel(featuredRound.closesAt, undefined, locale)}
                    </span>
                  ) : null}
                </div>

                <Link
                  href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                  className="group flex items-start gap-3.5 rounded-control"
                >
                  <Cover
                    src={featuredRound.album.coverUrl}
                    alt=""
                    size="md"
                    seed={`${featuredRound.album.artist}-${featuredRound.album.title}`}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {featuredRound.album.title}
                    </p>
                    <p className="truncate text-caption text-encarte">
                      {featuredRound.album.artist}
                    </p>
                    {featuredRound.picker ? (
                      <p className="pt-0.5 text-caption text-encarte/80">
                        {t('pickedBy', { name: featuredRound.picker.displayName })}
                      </p>
                    ) : null}
                  </div>
                </Link>

                <div className="space-y-2.5">
                  <p className="text-caption font-semibold tabular-nums text-papel">
                    {formatRoundProgressLabel(
                      featuredRatedCount,
                      roundsOverview.featuredProgress.length,
                      locale,
                    )}
                  </p>

                  <ul
                    aria-label={t('roundParticipationAria')}
                    className="flex flex-wrap items-center gap-2"
                  >
                    {roundsOverview.featuredProgress.map((member) => (
                      <li
                        key={member.userId}
                        className="inline-flex items-center gap-1.5 rounded-pill border border-linha bg-vinil py-1 pl-1 pr-2.5"
                      >
                        <Avatar
                          name={member.displayName}
                          src={member.avatarUrl}
                          color={member.avatarColor}
                          size="sm"
                          decorative
                          className={member.hasReviewed ? '' : 'opacity-45'}
                        />
                        <span
                          className={[
                            'text-[0.75rem]',
                            member.hasReviewed ? 'font-semibold text-papel' : 'text-encarte',
                          ].join(' ')}
                        >
                          {member.displayName}
                        </span>
                        <span
                          aria-hidden="true"
                          className={[
                            'h-2 w-2 rounded-pill',
                            member.hasReviewed ? 'bg-agulha' : 'border border-borda-controle',
                          ].join(' ')}
                        />
                        <span className="sr-only">
                          {member.hasReviewed
                            ? t('memberStatusRatedSr')
                            : t('memberStatusPendingSr')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {!roundsOverview.viewerHasReviewedFeatured ? (
                    <>
                      <Link
                        href={`/album/${featuredRound.album.id}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                      >
                        {t('rateCta')}
                      </Link>
                      <Link
                        href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                      >
                        {t('viewRoundCta')}
                      </Link>
                    </>
                  ) : (
                    <Link
                      href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                    >
                      {t('viewRoundScoresCta')}
                    </Link>
                  )}
                </div>
              </>
            ) : featuredRound.album ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="display-condensed text-title text-papel">
                    {t('roundNumberHeading', { number: featuredRound.number })}
                  </h2>
                  <span className="text-caption text-encarte">{t('closedStatus')}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Cover
                      src={featuredRound.album.coverUrl}
                      alt={t('coverAlt', { title: featuredRound.album.title })}
                      size="sm"
                      seed={`${featuredRound.album.artist}-${featuredRound.album.title}`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-body font-semibold text-papel">
                        {featuredRound.album.title}
                      </p>
                      <p className="truncate text-caption text-encarte">
                        {featuredRound.album.artist}
                      </p>
                    </div>
                  </div>

                  {featuredRound.groupScore ? (
                    <GroupScoreBadge groupScore={featuredRound.groupScore} variant="compact" />
                  ) : null}
                </div>

                <div>
                  <Link
                    href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                  >
                    {t('viewRevealCta')}
                  </Link>
                </div>
              </>
            ) : null}

            <RoundHowItWorks />
          </Surface>
        ) : null}

        {groupPolemica ? (
          <PolemicaBlock polemica={groupPolemica} groupId={detail.group.id} variant="group" />
        ) : null}

        <nav
          aria-label={t('tabsAria')}
          className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-linha [scrollbar-width:none] sm:gap-2 [&>a]:shrink-0"
        >
          <Link
            href={`/grupos/${detail.group.id}`}
            aria-current={activeTab === 'rodadas' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
              activeTab === 'rodadas'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('tabRounds')}
          </Link>
          <Link
            href={`/grupos/${detail.group.id}?aba=albuns`}
            aria-current={activeTab === 'albuns' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
              activeTab === 'albuns'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('tabAlbums')}
          </Link>
          <Link
            href={`/grupos/${detail.group.id}?aba=atividade`}
            aria-current={activeTab === 'atividade' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
              activeTab === 'atividade'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('tabActivity')}
          </Link>
          <Link
            href={`/grupos/${detail.group.id}?aba=match`}
            aria-current={activeTab === 'match' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
              activeTab === 'match'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('tabMatch')}
          </Link>
          <Link
            href={`/grupos/${detail.group.id}?aba=premios`}
            aria-current={activeTab === 'premios' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
              activeTab === 'premios'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('tabAwards')}
          </Link>
          <Link
            href={`/grupos/${detail.group.id}?aba=membros`}
            aria-current={activeTab === 'membros' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
              activeTab === 'membros'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('tabMembers')}
          </Link>
        </nav>

        {activeTab === 'albuns' ? (
          <GroupAlbumsList
            groupId={detail.group.id}
            viewerId={session.user.id}
            viewerRole={detail.viewerRole}
            initialAlbums={detail.albums}
            openRoundAlbumId={roundsOverview.openRoundAlbumId}
            openRoundNumber={openRoundNumber}
          />
        ) : activeTab === 'rodadas' ? (
          <section aria-label={t('roundsSectionAria')} className="space-y-4">
            {roundsOverview.rounds.length === 0 ? (
              <div className="space-y-4 py-6">
                <p className="max-w-[54ch] text-body text-encarte">
                  {t('roundsEmptyBase')}
                  {canManage ? t('roundsEmptyManagerHint') : t('roundsEmptyMemberHint')}
                </p>
                {canManage ? (
                  <Link
                    href={`/grupos/${detail.group.id}/configuracoes#rodadas`}
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                  >
                    {t('configureRoundsCta')}
                  </Link>
                ) : null}
              </div>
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
        ) : activeTab === 'atividade' ? (
          <section aria-label={t('activitySectionAria')} className="space-y-3">
            {activity.length === 0 ? (
              <p className="max-w-[54ch] py-6 text-body text-encarte">{t('activityEmpty')}</p>
            ) : (
              <List aria-label={t('activityListAria')}>
                {activity.map((item) => {
                  const isOwn = item.author.id === session.user.id;
                  return (
                    <li key={item.id} className="space-y-2.5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Link href={`/album/${item.album.id}`} className="shrink-0">
                            <Cover
                              src={item.album.coverUrl}
                              alt={t('coverAlt', { title: item.album.title })}
                              size="sm"
                              seed={`${item.album.artist}-${item.album.title}`}
                            />
                          </Link>

                          <div className="min-w-0 flex-1 space-y-0.5">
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
                            <p className="truncate text-caption text-encarte">
                              {item.album.artist}
                            </p>
                            <p className="text-caption text-encarte/80">
                              {formatReviewDatePtBr(item.createdAt, now, locale)}
                            </p>
                          </div>
                        </div>

                        <Score
                          value={item.score}
                          size="md"
                          tone={isOwn ? 'mine' : 'other'}
                          className="shrink-0"
                        />
                      </div>

                      {item.favoriteTrackTitle ? (
                        <p className="pl-[3.75rem] text-caption text-encarte">
                          {t('favoriteTrackLabel')}{' '}
                          <span className="text-papel">{item.favoriteTrackTitle}</span>
                        </p>
                      ) : null}

                      {item.tags.length > 0 ? (
                        <ul
                          aria-label={t('reviewTagsAria')}
                          className="flex flex-wrap gap-1.5 pl-[3.75rem]"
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
                        <p className="max-w-[65ch] whitespace-pre-line pl-[3.75rem] text-body text-papel/90">
                          {item.body}
                        </p>
                      ) : null}

                      <ReviewSocialBar
                        key={`${detail.group.id}-${item.id}`}
                        groupId={detail.group.id}
                        reviewId={item.id}
                        viewerId={session.user.id}
                        canModerate={canManage}
                        albumId={item.album.id}
                        initialSocial={
                          activitySocial[item.id] ?? {
                            reactions: REACTION_KINDS.map((kind) => ({
                              kind,
                              count: 0,
                              reactedByViewer: false,
                            })),
                            comments: [],
                          }
                        }
                        className="pl-[3.75rem]"
                      />
                    </li>
                  );
                })}
              </List>
            )}
          </section>
        ) : activeTab === 'match' ? (
          <section aria-label={t('matchRankingAria')} className="space-y-6">
            {matchRanking.length === 0 ? (
              <p className="max-w-[56ch] py-6 text-body text-encarte">{t('matchEmpty')}</p>
            ) : (
              <>
                {viewerPairs.length > 0 ? (
                  <div className="space-y-2.5">
                    <h2 className="text-caption font-semibold text-papel">
                      {t('yourMatchesHeading')}
                    </h2>
                    <ul aria-label={t('yourMatchesHeading')} className="flex flex-wrap gap-2">
                      {viewerPairs.map((pair) => {
                        const other = pair.userA.id === session.user.id ? pair.userB : pair.userA;
                        return (
                          <li key={`${pair.userA.id}-${pair.userB.id}`}>
                            <Link
                              href={`/match/${other.username}`}
                              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-linha bg-capa px-3 py-1.5 transition-colors hover:border-agulha"
                            >
                              <Avatar
                                name={other.displayName}
                                src={other.avatarUrl}
                                color={other.avatarColor}
                                size="sm"
                                decorative
                              />
                              <span className="text-caption font-semibold text-papel">
                                {other.displayName}
                              </span>
                              <MatchNumber value={pair.finalMatch} size="sm" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}

                <div className="space-y-2">
                  <h2 className="text-caption font-semibold text-encarte">
                    {t('allPairsHeading')}
                  </h2>

                  <ol aria-label={t('matchRankingAria')} className="divide-y divide-linha">
                    {matchRanking.map((pair, index) => {
                      const includesViewer =
                        pair.userA.id === session.user.id || pair.userB.id === session.user.id;
                      const firstPerson =
                        pair.userB.id === session.user.id ? pair.userB : pair.userA;
                      const secondPerson =
                        pair.userB.id === session.user.id ? pair.userA : pair.userB;

                      const rowInner = (
                        <>
                          <span className="w-6 shrink-0 text-right text-caption font-semibold tabular-nums text-encarte">
                            {index + 1}
                          </span>

                          <div className="flex shrink-0 items-center -space-x-2" aria-hidden="true">
                            <Avatar
                              name={firstPerson.displayName}
                              src={firstPerson.avatarUrl}
                              color={firstPerson.avatarColor}
                              size="sm"
                              decorative
                              className="ring-2 ring-vinil"
                            />
                            <Avatar
                              name={secondPerson.displayName}
                              src={secondPerson.avatarUrl}
                              color={secondPerson.avatarColor}
                              size="sm"
                              decorative
                              className="ring-2 ring-vinil"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-body font-semibold text-papel">
                              {t('pairNames', {
                                first: firstPerson.displayName,
                                second: secondPerson.displayName,
                              })}
                              {includesViewer ? (
                                <span className="ml-2 inline-flex rounded-pill border border-agulha/40 px-2 py-0.5 align-middle text-[0.6875rem] font-semibold text-agulha">
                                  {t('youBadge')}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-caption tabular-nums text-encarte">
                              {formatConfidence(pair.confidence)} —{' '}
                              {t('commonAlbumsCount', { count: pair.commonCount })}
                            </p>
                          </div>

                          <MatchNumber value={pair.finalMatch} size="md" className="shrink-0" />
                        </>
                      );

                      return (
                        <li
                          key={`${pair.userA.id}-${pair.userB.id}`}
                          className={includesViewer ? 'border-l-2 border-agulha pl-2.5' : undefined}
                        >
                          {includesViewer ? (
                            <Link
                              href={`/match/${secondPerson.username}`}
                              className="group -mx-2 flex min-h-14 items-center gap-3 rounded-control px-2 py-3 transition-colors hover:bg-capa/70 active:bg-capa"
                            >
                              {rowInner}
                            </Link>
                          ) : (
                            <div className="flex min-h-14 items-center gap-3 py-3">{rowInner}</div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </>
            )}
          </section>
        ) : activeTab === 'premios' ? (
          <GroupAwardsSection
            groupId={detail.group.id}
            viewerId={session.user.id}
            selectedSeason={selectedSeason}
            availableSeasons={availableSeasons}
            awards={seasonAwards}
          />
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
