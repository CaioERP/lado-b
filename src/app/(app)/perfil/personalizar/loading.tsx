import { getTranslations } from '@/lib/i18n/server';

export default async function PersonalizeLoading() {
  const t = await getTranslations('profileLook');

  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <span className="sr-only">{t('loading')}</span>
      <div className="h-10 w-56 animate-pulse rounded-control bg-capa motion-reduce:animate-none" />
      <div className="h-40 animate-pulse rounded-control bg-capa motion-reduce:animate-none" />
      <div className="h-64 animate-pulse rounded-control bg-capa motion-reduce:animate-none" />
    </div>
  );
}
