import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getRoundPageData, type RoundPageData } from '@/lib/data/rounds';
import { formatTrackDuration } from '@/lib/domain/review';
import { formatRoundClosesLabel } from '@/lib/domain/round';
import { formatAverageScore } from '@/lib/domain/score';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';

interface RoundRailProps {
  supabase: SupabaseClient<Database>;
  groupId: string;
  roundNumber: number;
  viewerId: string;
}

const RAIL_ROW_CLASS =
  'flex min-h-11 items-center gap-2.5 px-4 py-2 transition-colors hover:bg-linha/50 focus-visible:bg-linha/50 focus-visible:outline-none';

/**
 * Desktop right rail shown only on `/grupos/[id]/rodadas/[number]` (xl+):
 * 1. "Quem falta" (pending members + deadline, open rounds only)
 * 2. "Faixas" (full album tracklist — metadata ONLY before reveal; group average per track
 *    and group favorite track highlighted after reveal).
 */
export async function RoundRail({ supabase, groupId, roundNumber, viewerId }: RoundRailProps) {
  const [data, locale] = await Promise.all([
    getRoundPageData(supabase, groupId, roundNumber, viewerId).catch(
      (): RoundPageData | null => null,
    ),
    getLocale(),
  ]);

  if (!data) {
    return null;
  }

  const t = getTranslator(locale, 'rounds');
  const { round, progress, status, tracks, trackGroupAverages, favoriteTrack } = data;
  const pendingMembers = progress.filter((member) => !member.hasReviewed);
  const showPendingSection = round.state === 'open';
  const showTracksSection = round.album !== null && tracks.length > 0;

  if (!showPendingSection && !showTracksSection) {
    return null;
  }

  const closesLabel =
    round.state === 'open' && round.closesAt
      ? formatRoundClosesLabel(round.closesAt, undefined, locale)
      : null;

  const discNumbers = Array.from(new Set(tracks.map((track) => track.disc_number))).sort(
    (a, b) => a - b,
  );
  const showDiscHeadings = discNumbers.length > 1;

  return (
    <div data-testid="round-rail" aria-label={t('railAria')} className="space-y-4">
      {showPendingSection ? (
        <section
          aria-labelledby="round-rail-pending-heading"
          className="overflow-hidden rounded-control border border-linha bg-capa pb-1.5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pb-1.5 pt-4">
            <h2 id="round-rail-pending-heading" className="text-sub font-semibold text-papel">
              {t('railPendingHeading')}
            </h2>
            {closesLabel ? (
              <span className="text-[0.75rem] tabular-nums text-encarte">{closesLabel}</span>
            ) : null}
          </div>

          {pendingMembers.length > 0 ? (
            <ul aria-label={t('railPendingListAria')}>
              {pendingMembers.map((member) => {
                const isViewer = member.userId === viewerId;
                return (
                  <li key={member.userId}>
                    <Link href={`/u/${member.username}`} className={`group ${RAIL_ROW_CLASS}`}>
                      <Avatar
                        name={member.displayName}
                        src={member.avatarUrl}
                        color={member.avatarColor}
                        size="sm"
                        decorative
                        className="opacity-65"
                      />
                      <span className="min-w-0 flex-1 truncate text-caption font-semibold text-papel transition-colors group-hover:text-agulha">
                        {member.displayName}
                        {isViewer ? (
                          <span className="ml-1.5 font-normal text-agulha">{t('youParen')}</span>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-4 pb-3 pt-1 text-caption text-encarte">{t('railAllRated')}</p>
          )}
        </section>
      ) : null}

      {showTracksSection ? (
        <section
          aria-labelledby="round-rail-tracks-heading"
          data-testid="round-rail-tracks"
          className="overflow-hidden rounded-control border border-linha bg-capa p-4"
        >
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 id="round-rail-tracks-heading" className="text-sub font-semibold text-papel">
              {t('railTracksHeading')}
            </h2>
            <span className="text-[0.75rem] tabular-nums text-encarte">{tracks.length}</span>
          </div>

          <div className="space-y-3">
            {discNumbers.map((discNumber) => {
              const discTracks = tracks.filter((track) => track.disc_number === discNumber);
              return (
                <div key={discNumber} className="space-y-1">
                  {showDiscHeadings ? (
                    <h3 className="text-[0.75rem] font-semibold text-encarte">
                      {t('discHeading', { number: discNumber })}
                    </h3>
                  ) : null}

                  <ol aria-label={t('railTracksListAria')} className="divide-y divide-linha">
                    {discTracks.map((track) => {
                      // Defense-in-depth: strictly suppress track averages and favorite badges while blind.
                      const avg = status.canSeeScores
                        ? (trackGroupAverages[track.id] ?? null)
                        : null;
                      const isFavorite =
                        status.canSeeScores &&
                        favoriteTrack !== null &&
                        favoriteTrack.trackId === track.id;
                      const formattedAvg =
                        avg !== null ? formatAverageScore(avg.averageScore) : null;

                      return (
                        <li
                          key={track.id}
                          data-rail-track-id={track.id}
                          data-rail-favorite={isFavorite ? 'true' : undefined}
                          className="flex items-start justify-between gap-2 py-2"
                        >
                          <div className="flex min-w-0 flex-1 items-baseline gap-2">
                            <span className="w-5 shrink-0 text-right text-[0.75rem] tabular-nums text-encarte">
                              {track.position}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span
                                className={[
                                  'block break-words text-caption leading-snug',
                                  isFavorite ? 'font-semibold text-contraponto' : 'text-papel',
                                ].join(' ')}
                              >
                                {formatTrackDisplayTitle(track.title)}
                              </span>
                              <div className="flex flex-wrap items-center gap-x-2 text-[0.75rem] tabular-nums text-encarte">
                                <span>{formatTrackDuration(track.duration_s)}</span>
                                {isFavorite ? (
                                  <span className="font-semibold text-contraponto">
                                    <span className="sr-only">{t('railFavoriteTrackSr')}</span>
                                    <span aria-hidden="true">{t('railFavoriteTrackBadge')}</span>
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          {formattedAvg !== null && avg !== null ? (
                            <span
                              data-testid={`round-rail-track-avg-${track.id}`}
                              className="display-condensed shrink-0 text-body font-bold text-contraponto"
                            >
                              <span className="sr-only">
                                {t('railTrackAvgSr', {
                                  avg: formattedAvg,
                                  count: avg.ratingCount,
                                })}
                              </span>
                              <span aria-hidden="true">{formattedAvg}</span>
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export async function RoundRailSkeleton() {
  const t = await getTranslations('rounds');
  return (
    <SkeletonRegion
      label={t('loading')}
      className="space-y-3 rounded-control border border-linha bg-capa p-4"
    >
      <Skeleton className="h-4 w-24" />
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-2.5">
          <Skeleton className="h-3.5 w-4 shrink-0" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3.5 w-8 shrink-0" />
        </div>
      ))}
    </SkeletonRegion>
  );
}
