import { SimplePageSkeleton } from '@/components/ui/simple-page-skeleton';
import { getTranslations } from '@/lib/i18n/server';

export default async function Loading() {
  const t = await getTranslations('profile');
  return <SimplePageSkeleton label={t('loadingFollowers')} variant="list" />;
}
