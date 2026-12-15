import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { List, ListRow } from '@/components/ui/list-row';
import {
  getFollowingIdSet,
  getFollowingOfProfile,
  getProfileByUsername,
} from '@/lib/data/profiles';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface FollowingPageProps {
  params: Promise<{ username: string }>;
}

const getCachedProfileByUsername = cache((supabase: SupabaseClient<Database>, username: string) =>
  getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: FollowingPageProps): Promise<Metadata> {
  const [{ username }, ctx, t] = await Promise.all([
    params,
    getReadContext(),
    getTranslations('profile'),
  ]);
  if (!ctx) {
    return {
      title: t('metadataFollowingTitleFallback', { username }),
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
      title: t('metadataFollowingTitleFallback', { username: profile.username }),
      robots: { index: false, follow: false },
    };
  }

  return {
    title: t('metadataFollowingTitle', {
      name: profile.display_name,
      username: profile.username,
    }),
    description: t('metadataFollowingDescription', {
      name: profile.display_name,
      username: profile.username,
    }),
    alternates: {
      canonical: `/u/${encodeURIComponent(profile.username)}/seguindo`,
    },
    robots: { index: false, follow: true },
  };
}

export default async function FollowingPage({ params }: FollowingPageProps) {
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
  const isOwnProfile = Boolean(viewer && profile.id === viewer.id);
  const following = await getFollowingOfProfile(ctx.supabase, profile.id);
  // On the viewer's own "Seguindo" list, every returned profile is already followed by the viewer.
  const viewerFollowingSet = !viewer
    ? new Set<string>()
    : isOwnProfile
      ? new Set(following.map((person) => person.id))
      : await getFollowingIdSet(
          ctx.supabase,
          viewer.id,
          following.map((person) => person.id),
        );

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
          <h1 className="display-condensed text-headline text-papel">{t('followingHeading')}</h1>
          <p className="mt-1 text-caption text-encarte">
            {profile.display_name} (@{profile.username})
          </p>
          <p className="text-caption tabular-nums text-encarte">
            {t('followingCount', { count: following.length })}
          </p>
        </div>
      </header>

      {following.length === 0 ? (
        <section className="space-y-4 border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            {isOwnProfile
              ? t('followingEmptyOwn')
              : t('followingEmptyOther', { name: profile.display_name })}
          </p>
          {isOwnProfile ? (
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              {t('findFriendsCta')}
            </Link>
          ) : null}
        </section>
      ) : (
        <section className="border-t border-linha pt-2">
          <List aria-label={t('followingListAria', { name: profile.display_name })}>
            {following.map((person) => {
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
