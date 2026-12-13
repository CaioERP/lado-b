import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  getCurrentSession,
  getProfileManualTopAlbumsCount,
  resolveFallbackDisplayName,
} from '@/lib/data/profiles';
import { resolveTopAlbumsMode } from '@/lib/domain/top-albums';
import { AccountDataSection } from './account-data-section';
import { EditProfileForm } from './edit-profile-form';
import { ProfileSettingsSection } from './profile-settings-section';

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

  const [displayName, manualTopAlbumsCount] = await Promise.all([
    Promise.resolve(resolveFallbackDisplayName(session.user, session.profile)),
    getProfileManualTopAlbumsCount(session.supabase, session.user.id),
  ]);

  const topAlbumsMode = resolveTopAlbumsMode(session.profile?.top_albums_mode);
  const isPublic = session.profile?.is_public ?? true;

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
            Atualize seu nome, @username, bio, foto, Top 4 e privacidade.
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

      <ProfileSettingsSection
        username={username}
        initialTopAlbumsMode={topAlbumsMode}
        initialIsPublic={isPublic}
        manualTopAlbumsCount={manualTopAlbumsCount}
      />

      <AccountDataSection username={username} />
    </div>
  );
}
