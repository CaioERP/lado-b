import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { List, ListRow } from '@/components/ui/list-row';
import {
  getFollowersOfProfile,
  getFollowingIdSet,
  getProfileByUsername,
} from '@/lib/data/profiles';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface FollowersPageProps {
  params: Promise<{ username: string }>;
}

const getCachedProfileByUsername = cache((supabase: SupabaseClient<Database>, username: string) =>
  getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: FollowersPageProps): Promise<Metadata> {
  const [{ username }, ctx, t] = await Promise.all([
    params,
    getReadContext(),
    getTranslations('profile'),
  ]);
  if (!ctx) {
    return {
      title: t('metadataFollowersTitleFallback', { username }),
      robots: { index: false, follow: false },
    };
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    return {
      title: t('metadataNotFoundTitle'),
      robots: { index: false, follow: false },
    };
  }

  if (!profile.is_public) {
    return {
      title: t('metadataFollowersTitleFallback', { username: profile.username }),
      robots: { index: false, follow: false },
    };
  }

  return {
    title: t('metadataFollowersTitle', {
      name: profile.display_name,
      username: profile.username,
    }),
    description: t('metadataFollowersDescription', {
      name: profile.display_name,
      username: profile.username,
    }),
    alternates: {
      canonical: `/u/${encodeURIComponent(profile.username)}/seguidores`,
    },
    robots: { index: false, follow: true },
  };
}

export default async function FollowersPage({ params }: FollowersPageProps) {
  const [ctx, { username }, t] = await Promise.all([
    getReadContext(),
    params,
    getTranslations('profile'),
  ]);
  if (!ctx) {
    notFound();
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    notFound();
  }

  const viewer = ctx.user;
  const followers = await getFollowersOfProfile(ctx.supabase, profile.id);
  const viewerFollowingSet = viewer
    ? await getFollowingIdSet(
        ctx.supabase,
        viewer.id,
        followers.map((person) => person.id),
      )
    : new Set<string>();

  const isOwnProfile = Boolean(viewer && profile.id === viewer.id);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          href={`/u/${profile.username}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
        >
          <span aria-hidden="true">←</span>
          <span>{t('backToUsername', { username: profile.username })}</span>
        </Link>

        <div>
          <h1 className="display-condensed text-headline text-papel">{t('followersHeading')}</h1>
          <p className="mt-1 text-caption text-encarte">
            {profile.display_name} (@{profile.username})
          </p>
          <p className="text-caption tabular-nums text-encarte">
            {t('followersCount', { count: followers.length })}
          </p>
        </div>
      </header>

      {followers.length === 0 ? (
        <section className="border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            {isOwnProfile
              ? t('followersEmptyOwn', { username: profile.username })
              : t('followersEmptyOther', { name: profile.display_name })}
          </p>
        </section>
      ) : (
        <section className="border-t border-linha pt-2">
          <List aria-label={t('followersListAria', { name: profile.display_name })}>
            {followers.map((person) => {
              const isSelf = Boolean(viewer && person.id === viewer.id);
              const isFollowed = viewerFollowingSet.has(person.id);

              return (
                <ListRow
                  key={person.id}
                  href={`/u/${person.username}`}
                  leading={
                    <Avatar
                      name={person.display_name}
                      src={person.avatar_url}
                      color={person.avatar_color}
                      size="md"
                      decorative
                    />
                  }
                  trailing={
                    isSelf ? (
                      <span className="rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                        {t('badgeYou')}
                      </span>
                    ) : isFollowed ? (
                      <span className="rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                        {t('badgeFollowing')}
                      </span>
                    ) : null
                  }
                >
                  <p className="truncate text-body font-semibold text-papel">
                    {person.display_name}
                  </p>
                  <p className="truncate text-caption text-encarte">@{person.username}</p>
                </ListRow>
              );
            })}
          </List>
        </section>
      )}
    </div>
  );
}
