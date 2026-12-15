import Link from 'next/link';
import { getTranslations } from '@/lib/i18n/server';

export default async function RoundNotFound() {
  const t = await getTranslations('rounds');

  return (
    <div className="space-y-4 py-8">
      <h1 className="display-condensed text-headline text-papel">{t('notFoundHeading')}</h1>
      <p className="max-w-[54ch] text-body text-encarte">{t('notFoundDescription')}</p>
      <Link
        href="/grupos"
        className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
      >
        {t('backToGroups')}
      </Link>
    </div>
  );
}
