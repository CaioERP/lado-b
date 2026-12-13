import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/data/profiles';

export const dynamic = 'force-dynamic';

export default async function PerfilRedirectPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login?next=/perfil');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo?next=/perfil');
  }

  redirect(`/u/${username}`);
}
