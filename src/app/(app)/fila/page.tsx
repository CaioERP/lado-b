import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getViewerListenQueue } from '@/lib/data/reviews';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { QueueShelf } from './queue-shelf';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('queue');
  return {
    title: t('metadataTitle'),
  };
}

export default async function FilaPage() {
  const session = await getSessionIdentity();
  if (!session) {
    redirect('/login?next=/fila');
  }

  const items = await getViewerListenQueue(session.supabase, session.user.id);

  return (
    <TranslationsProvider namespaces={['queue', 'review']}>
      <QueueShelf viewerId={session.user.id} items={items} />
    </TranslationsProvider>
  );
}
