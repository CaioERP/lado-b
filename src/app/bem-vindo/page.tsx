import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Surface } from '@/components/ui/surface';
import { Wordmark } from '@/components/ui/wordmark';
import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { getCurrentSession, resolveFallbackDisplayName } from '@/lib/data/profiles';
import { suggestUsernameFromDisplayName } from '@/lib/domain/username';
import { getTranslations } from '@/lib/i18n/server';
import { OnboardingForm } from './onboarding-form';
import { TranslationsProvider } from '@/lib/i18n/provider';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('onboarding');
  return {
    title: t('metadataTitle'),
  };
}

interface BemVindoPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BemVindoPage({ searchParams }: BemVindoPageProps) {
  const [params, session, t] = await Promise.all([
    searchParams,
    getCurrentSession(),
    getTranslations('onboarding'),
  ]);
  const nextPath = sanitizeNextPath(firstParam(params.next));

  if (!session) {
    redirect(nextPath !== '/' ? `/login?next=${encodeURIComponent(nextPath)}` : '/login');
  }

  if (session.profile?.username?.trim()) {
    redirect(nextPath);
  }

  const displayName = resolveFallbackDisplayName(session.user, session.profile);
  const suggestedUsername = suggestUsernameFromDisplayName(displayName);

  return (
    <TranslationsProvider namespaces={['onboarding']}>
      <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10">
        <div className="mx-auto w-full max-w-[440px]">
          <header className="mb-8">
            <Wordmark size="lg" />
            <h1 className="display-condensed mt-6 text-headline text-papel">{t('heading')}</h1>
            <p className="mt-2 max-w-[42ch] text-body text-encarte">{t('subtitle')}</p>
          </header>

          <Surface as="section" padding="lg">
            <OnboardingForm suggestedUsername={suggestedUsername} nextPath={nextPath} />
          </Surface>

          <footer className="mt-6 flex justify-center">
            <form action="/auth/signout" method="post">
              <Button type="submit" variant="ghost">
                {t('signOutButton')}
              </Button>
            </form>
          </footer>
        </div>
      </main>
    </TranslationsProvider>
  );
}
