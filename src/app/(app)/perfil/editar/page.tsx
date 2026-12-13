import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { AccountDataSection } from './account-data-section';
import { EditProfileForm } from './edit-profile-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Editar perfil',
};

export default async function EditProfilePage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login?next=/perfil/editar');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo?next=/perfil/editar');
  }

  const displayName = resolveFallbackDisplayName(session.user, session.profile);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          href={`/u/${username}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
        >
          <span aria-hidden="true">←</span>
          <span>Voltar para @{username}</span>
        </Link>

        <div>
          <h1 className="display-condensed text-headline text-papel">Editar perfil</h1>
          <p className="mt-1 text-caption text-encarte">
            Atualize seu nome, @username, bio e foto.
          </p>
        </div>
      </header>

      <EditProfileForm
        userId={session.user.id}
        initialDisplayName={displayName}
        initialUsername={username}
        initialBio={session.profile?.bio ?? ''}
        initialAvatarUrl={session.profile?.avatar_url ?? null}
        initialAvatarColor={session.profile?.avatar_color ?? '#B9A6FF'}
      />

      <AccountDataSection username={username} />
    </div>
  );
}
