'use client';

import Link from 'next/link';
import { useState } from 'react';
import { FollowButton } from '@/components/profile/follow-button';
import { Avatar } from '@/components/ui/avatar';
import { List, ListRow } from '@/components/ui/list-row';
import type { TrendingPageReviewerItem } from '@/lib/data/trending';
import { useTranslations } from '@/lib/i18n/client';

interface TrendingPeopleProps {
  reviewers: TrendingPageReviewerItem[];
  variant: 'page' | 'rail';
}

export function TrendingPeople({ reviewers, variant }: TrendingPeopleProps) {
  const t = useTranslations('trending');
  // Pin arrival candidates for this visit so newly followed people stay visible as "Seguindo".
  const [pinned] = useState(reviewers);

  if (pinned.length === 0) {
    return null;
  }

  const currentUnfollowedIds = new Set(reviewers.map((person) => person.author.id));

  if (variant === 'rail') {
    return (
      <section
        aria-labelledby="trending-people-rail-heading"
        data-testid="trending-people-rail"
        className="overflow-hidden rounded-control border border-linha bg-capa pb-2"
      >
        <h2
          id="trending-people-rail-heading"
          className="px-4 pb-1.5 pt-4 text-sub font-semibold text-papel"
        >
          {t('peopleHeading')}
        </h2>
        <ul aria-label={t('peopleListAria')}>
          {pinned.map((person) => {
            const isFollowing = person.isFollowing || !currentUnfollowedIds.has(person.author.id);
            return (
              <li key={person.author.id} className="flex items-center gap-2 px-4 py-2">
                <Link
                  href={`/u/${person.author.username}`}
                  className="group flex min-h-11 min-w-0 flex-1 items-center gap-2.5"
                >
                  <Avatar
                    name={person.author.displayName}
                    src={person.author.avatarUrl}
                    color={person.author.avatarColor}
                    size="sm"
                    decorative
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-caption font-semibold text-papel transition-colors group-hover:text-agulha">
                      {person.author.displayName}
                    </span>
                    <span className="block truncate text-[0.75rem] tabular-nums text-encarte">
                      {t('peopleAlbumsCount', { count: person.albumCount })}
                    </span>
                  </span>
                </Link>
                <div className="shrink-0">
                  <FollowButton
                    targetUserId={person.author.id}
                    targetUsername={person.author.username}
                    targetDisplayName={person.author.displayName}
                    initialFollowing={isFollowing}
                    labelWithName
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="trending-people-heading"
      data-testid="trending-people-page"
      className="space-y-3 border-t border-linha pt-6 xl:hidden"
    >
      <h2 id="trending-people-heading" className="text-sub font-semibold text-papel">
        {t('peopleHeading')}
      </h2>

      <List aria-label={t('peopleListAria')}>
        {pinned.map((person) => {
          const isFollowing = person.isFollowing || !currentUnfollowedIds.has(person.author.id);
          return (
            <ListRow
              key={person.author.id}
              leading={
                <Link
                  href={`/u/${person.author.username}`}
                  aria-label={t('profileAria', { name: person.author.displayName })}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill"
                >
                  <Avatar
                    name={person.author.displayName}
                    src={person.author.avatarUrl}
                    color={person.author.avatarColor}
                    size="md"
                    decorative
                  />
                </Link>
              }
              trailing={
                <FollowButton
                  targetUserId={person.author.id}
                  targetUsername={person.author.username}
                  targetDisplayName={person.author.displayName}
                  initialFollowing={isFollowing}
                  labelWithName
                />
              }
            >
              <Link
                href={`/u/${person.author.username}`}
                className="group block min-w-0 rounded-control"
              >
                <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
                  {person.author.displayName}
                </p>
                <p className="truncate text-[0.75rem] tabular-nums text-encarte">
                  {t('peopleAlbumsCount', { count: person.albumCount })}
                </p>
              </Link>
            </ListRow>
          );
        })}
      </List>
    </section>
  );
}
