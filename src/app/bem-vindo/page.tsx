import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { suggestUsernameFromDisplayName } from '@/lib/domain/username';
import { OnboardingForm } from './onboarding-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Escolha seu @username',
};

interface BemVindoPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BemVindoPage({ searchParams }: BemVindoPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(firstParam(params.next));

  const session = await getCurrentSession();
  if (!session) {
    redirect(nextPath !== '/' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login');
  }

  if (session.profile?.username?.trim()) {
    redirect(nextPath);
  }

  const displayName = resolveFallbackDisplayName(session.user, session.profile);
  const suggestedUsername = suggestUsernameFromDisplayName(displayName);

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10">
      <div className="mx-auto w-full max-w-[440px]">
        <header className="mb-8">
          <Wordmark size="lg" />
          <h1 className="display-condensed mt-6 text-headline text-papel">Escolha seu @username</h1>
          <p className="mt-2 max-w-[42ch] text-body text-encarte">
            É assim que seus amigos encontram seu perfil no Lado B. Preparamos uma sugestão, mas
            você pode trocar quando quiser.
          </p>
        </header>

        <Surface as="section" padding="lg">
          <OnboardingForm suggestedUsername={suggestedUsername} nextPath={nextPath} />
        </Surface>

        <footer className="mt-6 flex justify-center">
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="ghost">
              Sair da conta
            </Button>
          </form>
        </footer>
      </div>
    </main>
  );
}
