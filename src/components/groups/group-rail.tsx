import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { MatchNumber } from '@/components/match/match-number';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getGroupRailData, type GroupRailData } from '@/lib/data/group-rail';
import { buildGroupTabHref } from '@/lib/domain/group-page';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';

interface GroupRailProps {
  supabase: SupabaseClient<Database>;
  groupId: string;
  viewerId: string;
}

const RAIL_ROW_CLASS =
  'flex min-h-11 items-center gap-2.5 px-4 py-2 transition-colors hover:bg-linha/50 focus-visible:bg-linha/50 focus-visible:outline-none';

/**
 * Desktop right rail shown only on `/grupos/[id]`: who rated the open round (blind-safe:
 * rated/pending only, never scores) and the viewer's top 3 matches in the group.
 */
export async function GroupRail({ supabase, groupId, viewerId }: GroupRailProps) {
  const [data, t] = await Promise.all([
    getGroupRailData(supabase, groupId, viewerId).catch((): GroupRailData | null => null),
    getTranslations('groups'),
  ]);

  if (!data || (!data.activeRound && data.topMatches.length === 0)) {
    return null;
  }

  const { activeRound, topMatches } = data;

  return (
    <div data-testid="group-rail" className="space-y-4">
      {activeRound ? (
        <section
          aria-labelledby="group-rail-round-heading"
          className="overflow-hidden rounded-control border border-linha bg-capa pb-1.5"
        >
          <h2
            id="group-rail-round-heading"
            className="px-4 pb-1.5 pt-4 text-sub font-semibold text-papel"
          >
            <Link
              href={`/grupos/${groupId}/rodadas/${activeRound.number}`}
              className="transition-colors hover:text-agulha"
            >
              {t('railRoundHeading', { number: activeRound.number })}
            </Link>
          </h2>
          <ul aria-label={t('railMembersAria', { number: activeRound.number })}>
            {activeRound.progress.map((member) => {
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
                      className={member.hasReviewed ? undefined : 'opacity-45'}
                    />
                    <span className="min-w-0 flex-1 truncate text-caption font-semibold text-papel transition-colors group-hover:text-agulha">
                      {member.displayName}
                      {isViewer ? (
                        <span className="ml-1.5 font-normal text-agulha">
                          ({t('railMemberYou')})
                        </span>
                      ) : null}
                    </span>
                    {member.hasReviewed ? (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.75rem] font-semibold text-papel">
                        <span aria-hidden="true" className="h-2 w-2 rounded-pill bg-agulha" />
                        {t('railMemberRated')}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[0.75rem] text-encarte">
                        {t('railMemberPending')}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {topMatches.length > 0 ? (
        <section
          aria-labelledby="group-rail-match-heading"
          className="overflow-hidden rounded-control border border-linha bg-capa"
        >
          <h2
            id="group-rail-match-heading"
            className="px-4 pb-1.5 pt-4 text-sub font-semibold text-papel"
          >
            {t('railMatchHeading')}
          </h2>
          <ol aria-label={t('railMatchListAria')}>
            {topMatches.map((pair) => {
              const other = pair.userA.id === viewerId ? pair.userB : pair.userA;
              return (
                <li key={other.id}>
                  <Link href={`/match/${other.username}`} className={`group ${RAIL_ROW_CLASS}`}>
                    <Avatar
                      name={other.displayName}
                      src={other.avatarUrl}
                      color={other.avatarColor}
                      size="sm"
                      decorative
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-caption font-semibold text-papel transition-colors group-hover:text-agulha">
                        {other.displayName}
                      </span>
                      <span className="block truncate text-[0.75rem] tabular-nums text-encarte">
                        {t('commonAlbumsCount', { count: pair.commonCount })}
                      </span>
                    </span>
                    <MatchNumber value={pair.finalMatch} size="sm" className="shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ol>
          <Link
            href={buildGroupTabHref(groupId, 'ranking')}
            className="flex min-h-11 items-center border-t border-linha px-4 text-caption font-semibold text-contraponto transition-colors hover:bg-linha/50"
          >
            {t('railMatchSeeAll')}
          </Link>
        </section>
      ) : null}
    </div>
  );
}

export async function GroupRailSkeleton() {
  const t = await getTranslations('groups');
  return (
    <SkeletonRegion
      label={t('loadingDetail')}
      className="space-y-3 rounded-control border border-linha bg-capa p-4"
    >
      <Skeleton className="h-4 w-28" />
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-2.5">
          <Skeleton rounded="pill" className="h-7 w-7 shrink-0" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-3 w-12 shrink-0" />
        </div>
      ))}
    </SkeletonRegion>
  );
}
