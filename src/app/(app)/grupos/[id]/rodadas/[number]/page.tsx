import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { DotPlot } from '@/components/match/dot-plot';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { PolemicaBlock } from '@/components/social/polemica-block';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { isUuid } from '@/lib/data/albums';
import { getGroupRow } from '@/lib/data/groups';
import { getRoundPageData } from '@/lib/data/rounds';
import { getGroupReviewsSocial, getRoundPolemica } from '@/lib/data/social';
import { getSessionIdentity } from '@/lib/supabase/server';
import { canManageGroup } from '@/lib/domain/group';
import { formatMissingForGroupScore, toGroupScoreSummary } from '@/lib/domain/group-score';
import { formatStdDev } from '@/lib/domain/match';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import {
  formatPickerTurnHeadline,
  formatRoundClosesLabel,
  formatRoundProgressLabel,
  isRoundControversial,
} from '@/lib/domain/round';
import { REACTION_KINDS, type ReviewSocialData } from '@/lib/domain/social';
import { RoundReveal } from './round-reveal';

export const dynamic = 'force-dynamic';

interface RoundPageProps {
  params: Promise<{ id: string; number: string }>;
}

function parseRoundNumber(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return null;
  }
  return parsed;
}

export async function generateMetadata({ params }: RoundPageProps): Promise<Metadata> {
  const [{ id, number }, session] = await Promise.all([params, getSessionIdentity()]);
  const roundNumber = parseRoundNumber(number);
  if (!isUuid(id) || roundNumber === null) {
    return { title: 'Rodada não encontrada' };
  }

  if (!session) {
    return { title: `Rodada ${roundNumber}` };
  }

  const group = await getGroupRow(session.supabase, id);
  if (!group) {
    return { title: 'Rodada não encontrada' };
  }

  return {
    title: `Rodada ${roundNumber} — ${group.name}`,
  };
}

export default async function RoundPage({ params }: RoundPageProps) {
  const [session, { id, number }] = await Promise.all([getSessionIdentity(), params]);
  if (!session) {
    redirect('/login');
  }

  const roundNumber = parseRoundNumber(number);
  if (roundNumber === null) {
    notFound();
  }

  const data = await getRoundPageData(session.supabase, id, roundNumber, session.user.id);
  if (!data) {
    notFound();
  }

  const {
    group,
    viewerRole,
    round,
    progress,
    viewerHasReviewed,
    canSeeScores,
    comparison,
    groupScore,
    favoriteTrack,
  } = data;
  const canModerate = canManageGroup(viewerRole);
  const ratedMembers = progress.filter((member) => member.hasReviewed);
  const pendingMembers = progress.filter((member) => !member.hasReviewed);
  const isViewerPicker = round.picker?.id === session.user.id;
  const groupScoreSummary = groupScore ? toGroupScoreSummary(groupScore) : null;
  const missingGroupScoreHint =
    groupScore && !groupScore.isComplete
      ? formatMissingForGroupScore(groupScore.missingCount, groupScore.memberCount)
      : null;

  const stateLabel =
    round.state === 'awaiting_pick'
      ? 'Aguardando escolha'
      : round.state === 'open' && round.closesAt
        ? formatRoundClosesLabel(round.closesAt)
        : 'Encerrada';

  const stdDevText =
    comparison && comparison.ratingCount >= 2 ? formatStdDev(comparison.stdDev) : null;

  // Defense-in-depth: only load social threads and polêmica when the viewer can see scores.
  const [socialByReviewId, roundPolemica] =
    canSeeScores && comparison && comparison.ratings.length > 0
      ? await Promise.all([
          getGroupReviewsSocial(
            session.supabase,
            group.id,
            comparison.ratings.map((item) => item.reviewId),
            session.user.id,
          ),
          round.state === 'closed'
            ? getRoundPolemica(session.supabase, round.id)
            : Promise.resolve(null),
        ])
      : [{} as Record<string, ReviewSocialData>, null];

  const showRoundPolemica =
    round.state === 'closed' &&
    roundPolemica !== null &&
    isRoundControversial(roundPolemica.ratingCount, roundPolemica.stdDev);

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link
          href={`/grupos/${group.id}`}
          className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
        >
          Voltar para {group.name}
        </Link>

        <header className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="display-condensed text-headline text-papel">Rodada {round.number}</h1>
            <span className="text-caption tabular-nums text-encarte">{stateLabel}</span>
          </div>

          <p className="text-body text-encarte">{group.name}</p>

          {round.picker ? (
            <p className="text-caption text-encarte">
              {round.state === 'awaiting_pick'
                ? `Escolha com ${round.picker.displayName}`
                : `Escolhido por ${round.picker.displayName}`}
            </p>
          ) : null}
        </header>
      </div>

      {/* State 1: Awaiting pick */}
      {round.state === 'awaiting_pick' || !round.album ? (
        <Surface as="section" aria-label="Escolha do disco" className="space-y-4">
          <p className="text-body font-semibold text-papel">
            {formatPickerTurnHeadline(
              round.picker?.displayName ?? 'um membro',
              isViewerPicker,
              round.pickerDeadline,
            )}
          </p>
          <p className="max-w-[58ch] text-caption text-encarte">
            Assim que o disco for escolhido, a rodada abre por {group.roundDurationDays}{' '}
            {group.roundDurationDays === 1 ? 'dia' : 'dias'} com as notas às cegas.
          </p>
          {isViewerPicker ? (
            <div>
              <Link
                href={`/buscar?grupo=${group.id}&rodada=${round.id}`}
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
              >
                Escolher disco
              </Link>
            </div>
          ) : null}
        </Surface>
      ) : (
        <>
          {/* Album header */}
          <section
            aria-label="Disco da rodada"
            className="flex flex-col gap-4 sm:flex-row sm:items-start"
          >
            <Link href={`/album/${round.album.id}`} className="shrink-0">
              <Cover
                src={round.album.coverUrl}
                alt={`Capa de ${round.album.title}`}
                size="lg"
                seed={`${round.album.artist}-${round.album.title}`}
                className="h-32 w-32 sm:h-36 sm:w-36"
              />
            </Link>

            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="display-condensed text-title text-papel">
                <Link href={`/album/${round.album.id}`} className="hover:text-agulha">
                  {round.album.title}
                </Link>
              </h2>
              <p className="text-body text-papel/90">{round.album.artist}</p>
              {round.album.year ? (
                <p className="text-caption tabular-nums text-encarte">{round.album.year}</p>
              ) : null}

              <div className="pt-2">
                <Link
                  href={`/album/${round.album.id}`}
                  className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto hover:text-contraponto/80"
                >
                  Abrir página do disco
                </Link>
              </div>
            </div>
          </section>

          {/* State 2: Open and viewer has NOT rated -> BLIND (zero hidden scores in HTML) */}
          {!canSeeScores ? (
            <div className="space-y-6">
              <Surface as="section" aria-label="Rodada às cegas" className="space-y-4">
                <div className="space-y-1">
                  <p className="text-sub font-semibold tabular-nums text-papel">
                    {formatRoundProgressLabel(ratedMembers.length, progress.length)}
                  </p>
                  <p className="max-w-[58ch] text-body text-encarte">
                    As notas ficam viradas até você publicar a sua ou a rodada fechar.
                  </p>
                </div>

                <div>
                  <Link
                    href={`/album/${round.album.id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-5 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
                  >
                    Avaliar
                  </Link>
                </div>
              </Surface>

              <section aria-labelledby="blind-discs-heading" className="space-y-4">
                <h2 id="blind-discs-heading" className="text-sub font-semibold text-papel">
                  Notas ocultas
                </h2>

                <ul
                  aria-label="Notas ocultas da rodada"
                  data-testid="blind-round-cards"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  {progress.map((member) => {
                    const isViewer = member.userId === session.user.id;
                    return (
                      <li
                        key={member.userId}
                        data-blind-card={member.hasReviewed ? 'hidden-score' : 'pending'}
                        className="flex min-h-[11.5rem] flex-col justify-between rounded-control border border-linha bg-capa p-4"
                      >
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={member.displayName}
                            src={member.avatarUrl}
                            color={member.avatarColor}
                            size="sm"
                            decorative
                          />
                          <div className="min-w-0">
                            <p className="truncate text-body font-semibold text-papel">
                              {member.displayName}
                              {isViewer ? (
                                <span className="ml-1.5 text-caption font-normal text-agulha">
                                  (você)
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-caption text-encarte">@{member.username}</p>
                          </div>
                        </div>

                        {member.hasReviewed ? (
                          <div className="flex items-center justify-between gap-3 pt-3">
                            <span className="text-caption font-semibold text-papel">
                              <span className="sr-only">{member.displayName} já avaliou — </span>
                              Nota oculta
                            </span>
                            <span
                              aria-hidden="true"
                              className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-pill border border-linha bg-vinil"
                            >
                              <span className="h-11 w-11 rounded-pill border border-linha/70" />
                              <span className="absolute h-4 w-4 rounded-pill border border-agulha/50 bg-capa" />
                            </span>
                          </div>
                        ) : (
                          <p className="pt-3 text-caption text-encarte">
                            {isViewer ? 'Falta a sua nota' : 'Ainda não avaliou'}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          ) : (
            /* State 3: Revealed (open + viewer rated, OR closed) */
            <div className="space-y-8">
              {groupScoreSummary ? (
                <GroupScoreBadge groupScore={groupScoreSummary} variant="prominent" />
              ) : null}

              {showRoundPolemica && roundPolemica ? (
                <PolemicaBlock polemica={roundPolemica} groupId={group.id} variant="round" />
              ) : null}

              {comparison && comparison.ratings.length > 0 ? (
                <>
                  <RoundReveal
                    roundId={round.id}
                    viewerId={session.user.id}
                    entries={comparison.ratings.map((item) => ({
                      reviewId: item.reviewId,
                      userId: item.userId,
                      username: item.username,
                      displayName: item.displayName,
                      avatarUrl: item.avatarUrl,
                      avatarColor: item.avatarColor,
                      score: item.score,
                    }))}
                  />

                  {/* Round summary stats + M4 DotPlot */}
                  <section
                    aria-labelledby="round-stats-heading"
                    className="space-y-5 border-t border-linha pt-6"
                  >
                    <h2 id="round-stats-heading" className="text-sub font-semibold text-papel">
                      Resumo da rodada
                    </h2>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                        <p className="text-caption tabular-nums text-encarte">
                          {comparison.ratingCount} de {groupScore?.memberCount ?? progress.length}{' '}
                          avaliaram
                        </p>

                        {stdDevText ? (
                          <p className="text-caption tabular-nums text-papel/90">{stdDevText}</p>
                        ) : (
                          <p className="text-caption text-encarte">Só 1 nota até agora</p>
                        )}
                      </div>

                      {missingGroupScoreHint ? (
                        <p className="text-caption text-encarte">{missingGroupScoreHint}</p>
                      ) : null}
                    </div>

                    <DotPlot
                      points={comparison.ratings.map((item) => ({
                        id: item.reviewId,
                        userId: item.userId,
                        username: item.username,
                        displayName: item.displayName,
                        avatarUrl: item.avatarUrl,
                        avatarColor: item.avatarColor,
                        score: item.score,
                        isViewer: item.userId === session.user.id,
                      }))}
                      mean={groupScoreSummary ? groupScoreSummary.exactMean : null}
                      stdDev={comparison.stdDev}
                      groupName={group.name}
                    />

                    {favoriteTrack ? (
                      <div
                        data-testid="round-favorite-track"
                        className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-caption font-semibold text-encarte">
                            Faixa favorita do grupo
                          </p>
                          <p className="break-words text-body font-semibold text-papel">
                            {favoriteTrack.title}
                          </p>
                          <p className="text-caption tabular-nums text-encarte">
                            {favoriteTrack.ratingCount}{' '}
                            {favoriteTrack.ratingCount === 1 ? 'avaliação' : 'avaliações'}
                          </p>
                        </div>

                        <Score
                          value={Math.round(favoriteTrack.averageScore * 10) / 10}
                          size="md"
                          tone="contraponto"
                          className="shrink-0"
                        />
                      </div>
                    ) : null}
                  </section>

                  {/* Pending members (if any) */}
                  {pendingMembers.length > 0 ? (
                    <section
                      aria-label={
                        round.state === 'open' ? 'Ainda não avaliaram' : 'Não avaliaram na rodada'
                      }
                      className="space-y-2.5 border-t border-linha pt-5"
                    >
                      <h2 className="text-caption font-semibold text-encarte">
                        {round.state === 'open' ? 'Ainda faltam avaliar' : 'Não avaliaram'}
                      </h2>
                      <ul className="flex flex-wrap gap-2">
                        {pendingMembers.map((member) => (
                          <li
                            key={member.userId}
                            className="inline-flex items-center gap-2 rounded-pill border border-linha bg-vinil px-3 py-1.5"
                          >
                            <Avatar
                              name={member.displayName}
                              src={member.avatarUrl}
                              color={member.avatarColor}
                              size="sm"
                              decorative
                            />
                            <span className="text-caption text-encarte">{member.displayName}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  {/* Full reviews list */}
                  <section
                    aria-labelledby="round-reviews-heading"
                    className="space-y-3 border-t border-linha pt-6"
                  >
                    <h2 id="round-reviews-heading" className="text-sub font-semibold text-papel">
                      Avaliações
                    </h2>

                    <List aria-label={`Avaliações da Rodada ${round.number}`}>
                      {comparison.ratings.map((review) => {
                        const isViewer = review.userId === session.user.id;
                        return (
                          <li
                            key={review.reviewId}
                            id={`review-${review.reviewId}`}
                            className="space-y-2.5 py-4"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <Link
                                href={`/u/${review.username}`}
                                className="group flex min-h-11 min-w-0 items-center gap-3 rounded-control"
                              >
                                <Avatar
                                  name={review.displayName}
                                  src={review.avatarUrl}
                                  color={review.avatarColor}
                                  size="sm"
                                  decorative
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                                    {review.displayName}
                                    {isViewer ? (
                                      <span className="ml-1.5 text-caption font-normal text-agulha">
                                        (você)
                                      </span>
                                    ) : null}
                                  </p>
                                  <p className="truncate text-caption text-encarte">
                                    @{review.username}
                                  </p>
                                  <p className="text-caption text-encarte/80">
                                    {formatReviewDatePtBr(review.createdAt)}
                                  </p>
                                </div>
                              </Link>

                              <Score
                                value={review.score}
                                size="md"
                                tone={isViewer ? 'mine' : 'other'}
                                className="shrink-0"
                              />
                            </div>

                            {review.favoriteTrackTitle ? (
                              <p className="text-caption text-encarte">
                                Faixa favorita:{' '}
                                <span className="text-papel">{review.favoriteTrackTitle}</span>
                              </p>
                            ) : null}

                            {review.tags.length > 0 ? (
                              <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
                                {review.tags.map((tag) => (
                                  <li
                                    key={tag}
                                    className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                                  >
                                    {tag}
                                  </li>
                                ))}
                              </ul>
                            ) : null}

                            {review.body ? (
                              <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">
                                {review.body}
                              </p>
                            ) : null}

                            <ReviewSocialBar
                              key={`${group.id}-${review.reviewId}`}
                              groupId={group.id}
                              reviewId={review.reviewId}
                              viewerId={session.user.id}
                              canModerate={canModerate}
                              albumId={round.album?.id}
                              roundNumber={round.number}
                              initialSocial={
                                socialByReviewId[review.reviewId] ?? {
                                  reactions: REACTION_KINDS.map((kind) => ({
                                    kind,
                                    count: 0,
                                    reactedByViewer: false,
                                  })),
                                  comments: [],
                                }
                              }
                            />
                          </li>
                        );
                      })}
                    </List>
                  </section>
                </>
              ) : (
                <section className="space-y-4 border-t border-linha pt-6">
                  <p className="max-w-[56ch] text-body text-encarte">
                    Nenhuma avaliação foi publicada para este disco nesta rodada.
                  </p>
                  {favoriteTrack ? (
                    <div
                      data-testid="round-favorite-track"
                      className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-4"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-caption font-semibold text-encarte">
                          Faixa favorita do grupo
                        </p>
                        <p className="break-words text-body font-semibold text-papel">
                          {favoriteTrack.title}
                        </p>
                        <p className="text-caption tabular-nums text-encarte">
                          {favoriteTrack.ratingCount}{' '}
                          {favoriteTrack.ratingCount === 1 ? 'avaliação' : 'avaliações'}
                        </p>
                      </div>

                      <Score
                        value={Math.round(favoriteTrack.averageScore * 10) / 10}
                        size="md"
                        tone="contraponto"
                        className="shrink-0"
                      />
                    </div>
                  ) : null}
                  {!viewerHasReviewed ? (
                    <Link
                      href={`/album/${round.album.id}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                    >
                      Avaliar disco
                    </Link>
                  ) : null}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
