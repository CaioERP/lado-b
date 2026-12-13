import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppNav } from '@/components/app/app-nav';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/wordmark';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';

export const dynamic = 'force-dynamic';

export default async function AppShellLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const username = session.profile?.username?.trim() || null;
  if (!username) {
    redirect('/bem-vindo');
  }

  const displayName = resolveFallbackDisplayName(session.user, session.profile);
  const avatarUrl = session.profile?.avatar_url?.trim() || null;
  const avatarColor = session.profile?.avatar_color?.trim() || null;

  return (
    <div className="min-h-dvh bg-vinil text-papel lg:mx-auto lg:grid lg:max-w-[1040px] lg:grid-cols-[200px_minmax(0,680px)] lg:gap-10 lg:px-6">
      {/* Mobile top header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-linha bg-vinil/95 px-5 py-3 backdrop-blur-sm lg:hidden">
        <Link href="/" className="inline-flex min-h-11 items-center" aria-label="Lado B — Início">
          <Wordmark size="sm" />
        </Link>
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="secondary">
            Sair
          </Button>
        </form>
      </header>

      {/* Desktop sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:border-r lg:border-linha lg:py-8 lg:pr-6">
        <div className="space-y-8">
          <Link href="/" className="inline-flex min-h-11 items-center" aria-label="Lado B — Início">
            <Wordmark size="sm" />
          </Link>
          <AppNav username={username} variant="sidebar" />
        </div>

        <div className="space-y-3 border-t border-linha pt-4">
          <Link
            href={`/u/${username}`}
            className="flex min-h-11 items-center gap-2.5 rounded-control px-1.5 py-1 transition-colors hover:bg-capa"
          >
            <Avatar name={displayName} src={avatarUrl} color={avatarColor} size="sm" decorative />
            <div className="min-w-0 flex-1">
              <p className="truncate text-caption font-semibold text-papel">{displayName}</p>
              <p className="truncate text-caption text-encarte">@{username}</p>
            </div>
          </Link>

          <form action="/auth/signout" method="post">
            <Button type="submit" variant="secondary" fullWidth>
              Sair
            </Button>
          </form>

          <Link
            href="/privacidade"
            className="inline-flex min-h-11 items-center px-1 text-caption text-encarte transition-colors hover:text-papel"
          >
            Privacidade e termos
          </Link>
        </div>
      </aside>

      {/* Main content column (max 680px) */}
      <main className="mx-auto w-full max-w-[680px] px-5 pb-24 pt-6 lg:mx-0 lg:px-0 lg:py-10">
        {children}
      </main>

      {/* Mobile bottom navigation */}
      <AppNav username={username} variant="bottom" />
    </div>
  );
}
