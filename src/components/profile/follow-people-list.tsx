'use client';

import Link from 'next/link';
import { Suspense, use, useState } from 'react';
import { FollowButton } from '@/components/profile/follow-button';
import { Avatar } from '@/components/ui/avatar';
import type { MatchSummary } from '@/lib/data/match';
import type { ProfileSummary } from '@/lib/data/profiles';
import { formatCommonAlbumsCount } from '@/lib/domain/match';
import { useLocale, useTranslations } from '@/lib/i18n/client';

const MATCH_LIST_LIMIT = 24;

interface FollowPeopleListProps {
  people: ProfileSummary[];
  viewerId: string | null;
  viewerFollowingIds: string[];
  isOwnProfile: boolean;
  tab: 'followers' | 'following';
  listAriaLabel: string;
  matchesPromise: Promise<Record<string, MatchSummary | null>> | null;
}

interface FollowPeopleRowsProps {
  people: readonly ProfileSummary[];
  matches: Record<string, MatchSummary | null> | null;
  viewerId: string | null;
  viewerFollowingSet: ReadonlySet<string>;
  isOwnProfile: boolean;
  tab: 'followers' | 'following';
  listAriaLabel: string;
}

function FollowPeopleRows({
  people,
  matches,
  viewerId,
  viewerFollowingSet,
  isOwnProfile,
  tab,
  listAriaLabel,
}: FollowPeopleRowsProps) {
  const t = useTranslations('profile');
  const locale = useLocale();
  const isOwnFollowersTab = isOwnProfile && tab === 'followers';

  return (
    <ul aria-label={listAriaLabel} className="divide-y divide-linha">
      {people.map((person, index) => {
        const isSelf = Boolean(viewerId && person.id === viewerId);
        const isFollowed = viewerFollowingSet.has(person.id);
        const match =
          !isSelf && viewerId && index < MATCH_LIST_LIMIT && matches
            ? (matches[person.id] ?? null)
            : null;
        const matchPct =
          match && match.finalMatch !== null && Number.isFinite(match.finalMatch)
            ? Math.round(Math.min(100, Math.max(0, match.finalMatch)))
            : null;

        return (
          <li key={person.id} className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Link
                href={`/u/${person.username}`}
                tabIndex={-1}
                aria-hidden="true"
                className="shrink-0 rounded-pill transition-opacity hover:opacity-90"
              >
                <Avatar
                  name={person.display_name}
                  src={person.avatar_url}
                  color={person.avatar_color}
                  size="md"
                  decorative
                />
              </Link>

              <div className="min-w-0 flex-1">
                <Link
                  href={`/u/${person.username}`}
                  className="block truncate text-body font-semibold text-papel transition-colors hover:text-agulha"
                >
                  {person.display_name}
                </Link>

                {/* Every state keeps 24px (leading-6) height so streaming match never jumps layout. */}
                {matchPct !== null ? (
                  <p className="truncate text-caption leading-6 text-encarte">
                    <Link
                      href={`/match/${person.username}`}
                      aria-label={t('followMatchAria', {
                        pct: matchPct,
                        name: person.display_name,
                      })}
                      className="inline-block max-w-full truncate align-bottom leading-6 transition-colors hover:text-papel"
                    >
                      <span className="font-semibold tabular-nums text-contraponto">
                        {matchPct}%
                      </span>{' '}
                      <span>{t('followMatchSuffix')}</span>
                    </Link>
                  </p>
                ) : match && match.commonCount > 0 ? (
                  <p className="truncate text-caption leading-6 tabular-nums text-encarte">
                    {formatCommonAlbumsCount(match.commonCount, locale)}
                  </p>
                ) : (
                  <p className="truncate text-caption leading-6 text-encarte">@{person.username}</p>
                )}
              </div>
            </div>

            {!viewerId ? null : isSelf ? (
              <span className="shrink-0 rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                {t('badgeYou')}
              </span>
            ) : (
              <div className="shrink-0">
                <FollowButton
                  targetUserId={person.id}
                  targetUsername={person.username}
                  targetDisplayName={person.display_name}
                  initialFollowing={isFollowed}
                  followTone="paper"
                  followLabel={isOwnFollowersTab ? t('followBackButton') : t('followButton')}
                  labelWithName
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FollowPeopleRowsWithMatches({
  matchesPromise,
  ...props
}: Omit<FollowPeopleRowsProps, 'matches'> & {
  matchesPromise: Promise<Record<string, MatchSummary | null>>;
}) {
  const matches = use(matchesPromise);
  return <FollowPeopleRows {...props} matches={matches} />;
}

export function FollowPeopleList({
  people,
  viewerId,
  viewerFollowingIds,
  isOwnProfile,
  tab,
  listAriaLabel,
  matchesPromise,
}: FollowPeopleListProps) {
  // Pin arrival people for this visit so unfollowing in "Seguindo" keeps the row in place to undo.
  const [pinned] = useState(people);
  const viewerFollowingSet = new Set(viewerFollowingIds);

  if (!matchesPromise) {
    return (
      <FollowPeopleRows
        people={pinned}
        matches={null}
        viewerId={viewerId}
        viewerFollowingSet={viewerFollowingSet}
        isOwnProfile={isOwnProfile}
        tab={tab}
        listAriaLabel={listAriaLabel}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <FollowPeopleRows
          people={pinned}
          matches={null}
          viewerId={viewerId}
          viewerFollowingSet={viewerFollowingSet}
          isOwnProfile={isOwnProfile}
          tab={tab}
          listAriaLabel={listAriaLabel}
        />
      }
    >
      <FollowPeopleRowsWithMatches
        people={pinned}
        matchesPromise={matchesPromise}
        viewerId={viewerId}
        viewerFollowingSet={viewerFollowingSet}
        isOwnProfile={isOwnProfile}
        tab={tab}
        listAriaLabel={listAriaLabel}
      />
    </Suspense>
  );
}
