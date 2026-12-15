'use client';

import { SimplePageSkeleton } from '@/components/ui/simple-page-skeleton';
import { useTranslations } from '@/lib/i18n/client';

export default function Loading() {
  const t = useTranslations('common');
  return <SimplePageSkeleton label={t('loadingProfileEdit')} variant="form" />;
}
