import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppFooter } from '@/components/app/app-footer';
import { Wordmark } from '@/components/ui/wordmark';
import { isAdminUser } from '@/lib/admin/access';
import { getCurrentSession } from '@/lib/data/profiles';
import { sanitizeTourNextPath, TOUR_PATH } from '@/lib/domain/tour';
import { getTranslations } from '@/lib/i18n/server';
import { TourSteps } from './tour-steps';
import { TranslationsProvider } from '@/lib/i18n/provider';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('tour');
  return {
    title: t('metadataTitle'),
    robots: {
      index: false,
      follow: false,
    },
  };
}

interface ComoFuncionaPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ComoFuncionaPage({ searchParams }: ComoFuncionaPageProps) {
  const [params, session, t] = await Promise.all([
    searchParams,
    getCurrentSession(),
    getTranslations('tour'),
  ]);
  const nextPath = sanitizeTourNextPath(firstParam(params.next));

  if (!session) {
    redirect(`/login?next=${encodeURIComponent(TOUR_PATH)}`);
  }

  if (!session.profile?.username?.trim()) {
    redirect(nextPath !== '/' ? `/bem-vindo?next=${encodeURIComponent(nextPath)}` : '/bem-vindo');
  }

  return (
    <TranslationsProvider namespaces={['tour']}>
      <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10">
        <div className="mx-auto w-full max-w-[480px]">
          <header className="mb-8">
            <div className="flex items-center justify-between gap-4">
              <Wordmark size="lg" />
              <Link
                href={nextPath}
                className="inline-flex min-h-11 items-center justify-center rounded-control px-3 py-2 text-caption font-semibold text-encarte motion-safe:transition-colors hover:bg-capa hover:text-papel"
              >
                {t('skip')}
              </Link>
            </div>
            <h1 className="display-condensed mt-6 text-headline text-papel">{t('heading')}</h1>
          </header>

          <TourSteps nextPath={nextPath} />
          <AppFooter
            isAdmin={isAdminUser(session.user.id)}
            showHowItWorks={false}
            hasSidebar={false}
          />
        </div>
      </main>
    </TranslationsProvider>
  );
}
