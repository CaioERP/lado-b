import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import {
  getCurrentSession,
  getProfileByUsername,
  getProfileFollowCounts,
  isFollowingUser,
} from '@/lib/data/profiles';
import { FollowButton } from './follow-button';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  const session = await getCurrentSession();
  if (!session) {
    return { title: 'Perfil' };
  }

  const profile = await getProfileByUsername(session.supabase, username);
  if (!profile || !profile.username) {
    return { title: 'Perfil não encontrado' };
  }

  return {
    title: `${profile.display_name} (@${profile.username})`,
  };
}

export default async function UserProfilePage({ params }: ProfilePageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const { username } = await params;
  const profile = await getProfileByUsername(session.supabase, username);
  if (!profile || !profile.username) {
    notFound();
  }

  const isOwnProfile = profile.id === session.user.id;

  const [counts, following] = await Promise.all([
    getProfileFollowCounts(session.supabase, profile.id),
    isOwnProfile
      ? Promise.resolve(false)
      : isFollowingUser(session.supabase, session.user.id, profile.id),
  ]);

  const followersLabel = counts.followersCount === 1 ? 'seguidor' : 'seguidores';

  return (
    <div className="space-y-8">
      <header className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar
              name={profile.display_name}
              src={profile.avatar_url}
              color={profile.avatar_color}
              size="lg"
            />
            <div className="min-w-0">
              <h1 className="display-condensed truncate text-headline text-papel">
                {profile.display_name}
              </h1>
              <p className="mt-0.5 truncate text-caption text-encarte">@{profile.username}</p>
            </div>
          </div>

          <div className="shrink-0">
            {isOwnProfile ? (
              <Link
                href="/perfil/editar"
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
              >
                Editar perfil
              </Link>
            ) : (
              <FollowButton
                targetUserId={profile.id}
                targetUsername={profile.username}
                targetDisplayName={profile.display_name}
                initialFollowing={following}
              />
            )}
          </div>
        </div>

        {profile.bio ? (
          <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">{profile.bio}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <Link
            href={`/u/${profile.username}/seguidores`}
            className="inline-flex min-h-11 items-center gap-1.5 text-body text-encarte transition-colors hover:text-papel"
          >
            <strong className="font-semibold tabular-nums text-papel">
              {counts.followersCount}
            </strong>
            <span>{followersLabel}</span>
          </Link>

          <Link
            href={`/u/${profile.username}/seguindo`}
            className="inline-flex min-h-11 items-center gap-1.5 text-body text-encarte transition-colors hover:text-papel"
          >
            <strong className="font-semibold tabular-nums text-papel">
              {counts.followingCount}
            </strong>
            <span>seguindo</span>
          </Link>
        </div>
      </header>

      <section className="border-t border-linha pt-6">
        <h2 className="text-sub font-semibold text-papel">Ainda sem avaliações</h2>
        <p className="mt-2 max-w-[60ch] text-body text-encarte">
          {isOwnProfile
            ? 'Quando você avaliar seus primeiros discos, suas notas, estatísticas e Top 4 vão aparecer aqui.'
            : `Quando ${profile.display_name} avaliar discos, as notas e estatísticas vão aparecer aqui.`}
        </p>
      </section>
    </div>
  );
}
