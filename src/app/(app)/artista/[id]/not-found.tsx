import Link from 'next/link';
import { getTranslations } from '@/lib/i18n/server';

export default async function ArtistNotFound() {
  const t = await getTranslations('artist');

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">{t('notFoundHeading')}</h1>
        <p className="max-w-[55ch] text-body text-encarte">{t('notFoundDescription')}</p>
      </header>

      <Link
        href="/buscar"
        className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
      >
        {t('notFoundSearchCta')}
      </Link>
    </div>
  );
}
