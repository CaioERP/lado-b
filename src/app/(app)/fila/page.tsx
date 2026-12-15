import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RecommendationsSection } from '@/components/retention/recommendations-section';
import { getMatchRecommendations } from '@/lib/data/retention';
import { getViewerListenQueue } from '@/lib/data/reviews';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { QueueList } from './queue-list';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('queue');
  return {
    title: t('metadataTitle'),
  };
}

export default async function FilaPage() {
  const [session, t] = await Promise.all([getSessionIdentity(), getTranslations('queue')]);
  if (!session) {
    redirect('/login?next=/fila');
  }

  const [items, recommendations] = await Promise.all([
    getViewerListenQueue(session.supabase, session.user.id),
    getMatchRecommendations(session.supabase, 10),
  ]);

  return (
    <TranslationsProvider namespaces={['queue']}>
      <div className="space-y-6">
        <header className="space-y-2">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
          <p className="text-body text-encarte">{t('subtitle')}</p>
        </header>

        {items.length === 0 ? (
          <section className="space-y-4 border-t border-linha pt-6">
            <p className="max-w-[55ch] text-body text-encarte">{t('emptyBody')}</p>
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              {t('searchAlbumsCta')}
            </Link>
          </section>
        ) : (
          <QueueList items={items} />
        )}

        <RecommendationsSection items={recommendations} variant="queue" />
      </div>
    </TranslationsProvider>
  );
}
