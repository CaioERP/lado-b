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

interface PersonMatchLineProps {
  person: ProfileSummary;
  matchesPromise: Promise<Record<string, MatchSummary | null>>;
}

function UsernameLine({ username }: { username: string }) {
  return <p className="truncate text-caption leading-6 text-encarte">@{username}</p>;
}

/** Second line of a row. Every state keeps 24px (leading-6) height so streaming never jumps layout. */
function PersonMatchLine({ person, matchesPromise }: PersonMatchLineProps) {
  const t = useTranslations('profile');
  const locale = useLocale();
  const match = use(matchesPromise)[person.id] ?? null;

  if (match && match.finalMatch !== null && Number.isFinite(match.finalMatch)) {
    const matchPct = Math.round(Math.min(100, Math.max(0, match.finalMatch)));
    return (
      <p className="truncate text-caption leading-6 text-encarte">
        <Link
          href={`/match/${person.username}`}
          aria-label={t('followMatchAria', { pct: matchPct, name: person.display_name })}
          className="inline-block max-w-full truncate align-bottom leading-6 transition-colors hover:text-papel"
        >
          <span className="font-semibold tabular-nums text-contraponto">{matchPct}%</span>{' '}
          <span>{t('followMatchSuffix')}</span>
        </Link>
      </p>
    );
  }

  if (match && match.commonCount > 0) {
    return (
      <p className="truncate text-caption leading-6 tabular-nums text-encarte">
        {formatCommonAlbumsCount(match.commonCount, locale)}
      </p>
    );
  }

  return <UsernameLine username={person.username} />;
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
  const t = useTranslations('profile');
  // Pin arrival people for this visit so unfollowing in "Seguindo" keeps the row in place to undo.
  const [pinned] = useState(people);
  const viewerFollowingSet = new Set(viewerFollowingIds);
  const isOwnFollowersTab = isOwnProfile && tab === 'followers';

  return (
    <ul aria-label={listAriaLabel} className="divide-y divide-linha">
      {pinned.map((person, index) => {
        const isSelf = Boolean(viewerId && person.id === viewerId);
        const isFollowed = viewerFollowingSet.has(person.id);
        const usernameLine = <UsernameLine username={person.username} />;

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

                {/* Only this line waits for the matches, so buttons and focus survive the stream. */}
                {matchesPromise && viewerId && !isSelf && index < MATCH_LIST_LIMIT ? (
                  <Suspense fallback={usernameLine}>
                    <PersonMatchLine person={person} matchesPromise={matchesPromise} />
                  </Suspense>
                ) : (
                  usernameLine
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
