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
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface FollowersPageProps {
  params: Promise<{ username: string }>;
}

const getCachedProfileByUsername = cache(
  (supabase: SupabaseClient<Database>, username: string) =>
    getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: FollowersPageProps): Promise<Metadata> {
  const [{ username }, ctx] = await Promise.all([params, getReadContext()]);
  if (!ctx) {
    return {
      title: `Seguidores de @${username}`,
      robots: { index: false, follow: false },
    };
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    return {
      title: 'Perfil não encontrado',
      robots: { index: false, follow: false },
    };
  }

  if (!profile.is_public) {
    return {
      title: `Seguidores de @${profile.username}`,
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `Seguidores de ${profile.display_name} (@${profile.username})`,
    description: `Quem segue ${profile.display_name} (@${profile.username}) no Lado B.`,
    alternates: {
      canonical: `/u/${encodeURIComponent(profile.username)}/seguidores`,
    },
    robots: { index: false, follow: true },
  };
}

export default async function FollowersPage({ params }: FollowersPageProps) {
  const [ctx, { username }] = await Promise.all([getReadContext(), params]);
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
          <span>Voltar para @{profile.username}</span>
        </Link>

        <div>
          <h1 className="display-condensed text-headline text-papel">Seguidores</h1>
          <p className="mt-1 text-caption text-encarte">
            {profile.display_name} (@{profile.username})
          </p>
          <p className="text-caption tabular-nums text-encarte">
            {followers.length} {followers.length === 1 ? 'seguidor' : 'seguidores'}
          </p>
        </div>
      </header>

      {followers.length === 0 ? (
        <section className="border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            {isOwnProfile
              ? `Ninguém segue você ainda. Compartilhe seu @${profile.username} com amigos para eles te encontrarem.`
              : `${profile.display_name} ainda não tem seguidores.`}
          </p>
        </section>
      ) : (
        <section className="border-t border-linha pt-2">
          <List aria-label={`Seguidores de ${profile.display_name}`}>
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
                        Você
                      </span>
                    ) : isFollowed ? (
                      <span className="rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                        Seguindo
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
