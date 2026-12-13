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
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface FollowingPageProps {
  params: Promise<{ username: string }>;
}

const getCachedProfileByUsername = cache(
  (supabase: SupabaseClient<Database>, username: string) =>
    getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: FollowingPageProps): Promise<Metadata> {
  const [{ username }, ctx] = await Promise.all([params, getReadContext()]);
  if (!ctx) {
    return {
      title: `Quem @${username} segue`,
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
      title: `Quem @${profile.username} segue`,
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `Quem ${profile.display_name} (@${profile.username}) segue`,
    description: `Perfis que ${profile.display_name} (@${profile.username}) segue no Lado B.`,
    alternates: {
      canonical: `/u/${encodeURIComponent(profile.username)}/seguindo`,
    },
    robots: { index: false, follow: true },
  };
}

export default async function FollowingPage({ params }: FollowingPageProps) {
  const [ctx, { username }] = await Promise.all([getReadContext(), params]);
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
          <span>Voltar para @{profile.username}</span>
        </Link>

        <div>
          <h1 className="display-condensed text-headline text-papel">Seguindo</h1>
          <p className="mt-1 text-caption text-encarte">
            {profile.display_name} (@{profile.username})
          </p>
          <p className="text-caption tabular-nums text-encarte">{following.length} seguindo</p>
        </div>
      </header>

      {following.length === 0 ? (
        <section className="space-y-4 border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            {isOwnProfile
              ? 'Você ainda não segue ninguém. Procure seus amigos para acompanhar os perfis deles.'
              : `${profile.display_name} ainda não segue ninguém.`}
          </p>
          {isOwnProfile ? (
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              Encontre amigos
            </Link>
          ) : null}
        </section>
      ) : (
        <section className="border-t border-linha pt-2">
          <List aria-label={`Perfis que ${profile.display_name} segue`}>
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
