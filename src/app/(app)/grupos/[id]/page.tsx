import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { MatchNumber } from '@/components/match/match-number';
import { GroupAwardsSection } from '@/components/retention/group-awards-section';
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
import { getSessionIdentity } from '@/lib/supabase/server';
import { canManageGroup, formatMemberCount } from '@/lib/domain/group';
import { formatCommonAlbumsCount, formatConfidenceLabel } from '@/lib/domain/match';
import { listAvailableSeasons, parseSeasonKey } from '@/lib/domain/retention';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import {
  formatPickerTurnHeadline,
  formatRoundClosesLabel,
  formatRoundProgressLabel,
} from '@/lib/domain/round';
import { REACTION_KINDS, type ReviewSocialData } from '@/lib/domain/social';
import { GroupAlbumsList } from './group-albums-list';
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
    normalized === 'rodadas' ||
    normalized === 'atividade' ||
    normalized === 'match' ||
    normalized === 'premios' ||
    normalized === 'membros'
  ) {
    return normalized;
  }
  return 'albuns';
}

export async function generateMetadata({ params }: GroupPageProps): Promise<Metadata> {
  const [{ id }, session] = await Promise.all([params, getSessionIdentity()]);
  if (!isUuid(id)) {
    return { title: 'Grupo não encontrado' };
  }

  if (!session) {
    return { title: 'Grupo' };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: 'Grupo não encontrado' };
  }

  return { title: group.name };
}

export default async function GroupPage({ params, searchParams }: GroupPageProps) {
  const [session, { id }, query] = await Promise.all([getSessionIdentity(), params, searchParams]);
  if (!session) {
    redirect('/login');
  }

  if (!isUuid(id)) {
    notFound();
  }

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

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Link
          href="/grupos"
          className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
        >
          Voltar para grupos
        </Link>

        {justCreated ? (
          <p role="status" className="text-caption font-semibold text-agulha">
            Grupo criado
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
                {formatMemberCount(detail.members.length)}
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
              Adicionar disco
            </Link>

            <Link
              href={`/grupos/${detail.group.id}/retrospectiva`}
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
            >
              Retrospectiva
            </Link>

            {canManage ? (
              <>
                <Link
                  href={`/grupos/${detail.group.id}/configuracoes#convites`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
                >
                  Convidar
                </Link>
                <Link
                  href={`/grupos/${detail.group.id}/configuracoes`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
                >
                  Configurações
                </Link>
              </>
            ) : null}
          </div>
        </header>
      </div>

      {/* Featured round block at top inside Surface */}
      {featuredRound ? (
        <Surface as="section" aria-label="Rodada do grupo" className="space-y-4">
          {featuredRound.state === 'awaiting_pick' ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="display-condensed text-title text-papel">
                  Rodada {featuredRound.number}
                </h2>
                <span className="text-caption text-encarte">Aguardando escolha</span>
              </div>

              <p className="text-body text-papel">
                {formatPickerTurnHeadline(
                  featuredRound.picker?.displayName ?? 'um membro',
                  isViewerPicker,
                  featuredRound.pickerDeadline,
                )}
              </p>

              <div className="flex flex-wrap items-center gap-2.5">
                {isViewerPicker ? (
                  <Link
                    href={`/buscar?grupo=${detail.group.id}&rodada=${featuredRound.id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                  >
                    Escolher disco
                  </Link>
                ) : null}
                <Link
                  href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Ver rodada
                </Link>
              </div>
            </>
          ) : featuredRound.state === 'open' && featuredRound.album ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="display-condensed text-title text-papel">
                  Rodada {featuredRound.number}
                </h2>
                {featuredRound.closesAt ? (
                  <span className="text-caption tabular-nums text-encarte">
                    {formatRoundClosesLabel(featuredRound.closesAt)}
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
                  <p className="truncate text-caption text-encarte">{featuredRound.album.artist}</p>
                  {featuredRound.picker ? (
                    <p className="pt-0.5 text-caption text-encarte/80">
                      Escolhido por {featuredRound.picker.displayName}
                    </p>
                  ) : null}
                </div>
              </Link>

              <div className="space-y-2.5">
                <p className="text-caption font-semibold tabular-nums text-papel">
                  {formatRoundProgressLabel(
                    featuredRatedCount,
                    roundsOverview.featuredProgress.length,
                  )}
                </p>

                <ul
                  aria-label="Participação na rodada"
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
                        {member.hasReviewed ? 'já avaliou' : 'pendente'}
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
                      Avaliar
                    </Link>
                    <Link
                      href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                    >
                      Ver rodada
                    </Link>
                  </>
                ) : (
                  <Link
                    href={`/grupos/${detail.group.id}/rodadas/${featuredRound.number}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-vinil px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                  >
                    Ver as notas da rodada
                  </Link>
                )}
              </div>
            </>
          ) : featuredRound.album ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="display-condensed text-title text-papel">
                  Rodada {featuredRound.number}
                </h2>
                <span className="text-caption text-encarte">Encerrada</span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Cover
                    src={featuredRound.album.coverUrl}
                    alt={`Capa de ${featuredRound.album.title}`}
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
                  Ver revelação
                </Link>
              </div>
            </>
          ) : null}
        </Surface>
      ) : null}

      {groupPolemica ? (
        <PolemicaBlock polemica={groupPolemica} groupId={detail.group.id} variant="group" />
      ) : null}

      <nav
        aria-label="Seções do grupo"
        className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-linha [scrollbar-width:none] sm:gap-2 [&>a]:shrink-0"
      >
        <Link
          href={`/grupos/${detail.group.id}`}
          aria-current={activeTab === 'albuns' ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
            activeTab === 'albuns'
              ? 'border-agulha text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          Álbuns
        </Link>
        <Link
          href={`/grupos/${detail.group.id}?aba=rodadas`}
          aria-current={activeTab === 'rodadas' ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center border-b-2 px-2.5 text-body font-semibold transition-colors sm:px-3',
            activeTab === 'rodadas'
              ? 'border-agulha text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          Rodadas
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
          Atividade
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
          Match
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
          Prêmios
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
          Membros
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
        <section aria-label="Rodadas do grupo" className="space-y-4">
          {roundsOverview.rounds.length === 0 ? (
            <div className="space-y-4 py-6">
              <p className="max-w-[54ch] text-body text-encarte">
                Nenhuma rodada ainda neste grupo.
                {canManage
                  ? ' Inicie as rodadas nas configurações para começar o rodízio às cegas.'
                  : ' Quem administra o grupo pode iniciar as rodadas a qualquer momento.'}
              </p>
              {canManage ? (
                <Link
                  href={`/grupos/${detail.group.id}/configuracoes#rodadas`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                >
                  Configurar rodadas
                </Link>
              ) : null}
            </div>
          ) : (
            <List aria-label="Histórico de rodadas">
              {roundsOverview.rounds.map((round) => {
                const statusText =
                  round.state === 'awaiting_pick'
                    ? 'Aguardando escolha'
                    : round.state === 'open' && round.closesAt
                      ? formatRoundClosesLabel(round.closesAt)
                      : 'Encerrada';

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
                          Aberta
                        </span>
                      ) : null
                    }
                  >
                    <p className="text-caption font-semibold tabular-nums text-encarte">
                      Rodada {round.number}
                    </p>
                    <p className="truncate text-body font-semibold text-papel">
                      {round.album ? round.album.title : 'Disco ainda não escolhido'}
                    </p>
                    <p className="truncate text-caption text-encarte">
                      {round.album
                        ? round.album.artist
                        : round.picker
                          ? `Vez de ${round.picker.displayName}`
                          : 'Aguardando escolha'}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-caption tabular-nums text-encarte/80">{statusText}</p>
                      {round.state === 'closed' && round.groupScore?.isControversial ? (
                        <span
                          data-testid="group-score-polemica"
                          className="inline-flex items-center rounded-pill border border-atrito/40 bg-capa px-2 py-0.5 text-[0.75rem] font-semibold leading-none text-atrito"
                        >
                          Polêmica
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
        <section aria-label="Atividade do grupo" className="space-y-3">
          {activity.length === 0 ? (
            <p className="max-w-[54ch] py-6 text-body text-encarte">
              Nenhuma avaliação nos discos do grupo ainda. Quando os membros avaliarem os discos da
              lista, as notas aparecem aqui.
            </p>
          ) : (
            <List aria-label="Avaliações recentes do grupo">
              {activity.map((item) => {
                const isOwn = item.author.id === session.user.id;
                return (
                  <li key={item.id} className="space-y-2.5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <Link href={`/album/${item.album.id}`} className="shrink-0">
                          <Cover
                            src={item.album.coverUrl}
                            alt={`Capa de ${item.album.title}`}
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
                            <span className="text-encarte">avaliou</span>{' '}
                            <Link
                              href={`/album/${item.album.id}`}
                              className="font-semibold hover:text-agulha"
                            >
                              {item.album.title}
                            </Link>
                          </p>
                          <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                          <p className="text-caption text-encarte/80">
                            {formatReviewDatePtBr(item.createdAt)}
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
                        Faixa favorita:{' '}
                        <span className="text-papel">{item.favoriteTrackTitle}</span>
                      </p>
                    ) : null}

                    {item.tags.length > 0 ? (
                      <ul
                        aria-label="Tags da avaliação"
                        className="flex flex-wrap gap-1.5 pl-[3.75rem]"
                      >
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
        <section aria-label="Ranking de matches do grupo" className="space-y-6">
          {matchRanking.length === 0 ? (
            <p className="max-w-[56ch] py-6 text-body text-encarte">
              Nenhuma dupla do grupo tem 3 discos avaliados em comum ainda. Avaliem os discos da
              lista para destravar o ranking de matches.
            </p>
          ) : (
            <>
              {viewerPairs.length > 0 ? (
                <div className="space-y-2.5">
                  <h2 className="text-caption font-semibold text-papel">Seus matches no grupo</h2>
                  <ul aria-label="Seus matches no grupo" className="flex flex-wrap gap-2">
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
                  Ranking de todas as duplas
                </h2>

                <ol aria-label="Ranking de matches do grupo" className="divide-y divide-linha">
                  {matchRanking.map((pair, index) => {
                    const includesViewer =
                      pair.userA.id === session.user.id || pair.userB.id === session.user.id;
                    const firstPerson = pair.userB.id === session.user.id ? pair.userB : pair.userA;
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
                            {firstPerson.displayName} e {secondPerson.displayName}
                            {includesViewer ? (
                              <span className="ml-2 inline-flex rounded-pill border border-agulha/40 px-2 py-0.5 align-middle text-[0.6875rem] font-semibold text-agulha">
                                Você
                              </span>
                            ) : null}
                          </p>
                          <p className="text-caption tabular-nums text-encarte">
                            {formatConfidenceLabel(pair.confidence)} —{' '}
                            {formatCommonAlbumsCount(pair.commonCount)}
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
  );
}
