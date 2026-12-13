import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import {
  getCurrentSession,
  getProfileFollowCounts,
  resolveFallbackDisplayName,
} from '@/lib/data/profiles';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo');
  }

  const greetingName = resolveFallbackDisplayName(session.user, session.profile);
  const avatarUrl = session.profile?.avatar_url?.trim() || null;
  const avatarColor = session.profile?.avatar_color?.trim() || null;
  const counts = await getProfileFollowCounts(session.supabase, session.user.id);

  return (
    <div className="space-y-8">
      <section className="flex items-center gap-3.5">
        <Link href={`/u/${username}`} className="shrink-0 rounded-pill">
          <Avatar name={greetingName} src={avatarUrl} color={avatarColor} size="md" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="display-condensed text-headline text-papel">Oi, {greetingName}</h1>
          <p className="mt-0.5 truncate text-caption text-encarte">@{username}</p>
        </div>
      </section>

      <section className="border-t border-linha pt-6">
        <h2 className="text-sub font-semibold text-papel">Encontre amigos</h2>
        <p className="mt-2 max-w-[60ch] text-body text-encarte">
          {counts.followingCount > 0
            ? `Você já segue ${counts.followingCount} ${counts.followingCount === 1 ? 'pessoa' : 'pessoas'}. Procure outros amigos pelo nome ou @username para acompanhar os perfis deles.`
            : 'Siga seus amigos pelo nome ou @username para acompanhar o que eles ouvem e montar suas rodas de conversa.'}
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/buscar"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
          >
            Encontre amigos
          </Link>
          <Link
            href={`/u/${username}`}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
          >
            Ver meu perfil
          </Link>
        </div>
      </section>
    </div>
  );
}
