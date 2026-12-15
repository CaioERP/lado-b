import type { Metadata } from 'next';
import Link from 'next/link';
import { Wordmark } from '@/components/ui/wordmark';
import { getTranslations } from '@/lib/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  return {
    title: t('notFoundTitle'),
  };
}

export default async function NotFound() {
  const t = await getTranslations('common');

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10 text-papel">
      <div className="mx-auto w-full max-w-[440px] space-y-6">
        <Wordmark size="sm" />

        <div className="space-y-2">
          <h1 className="display-condensed text-headline text-papel">{t('notFoundTitle')}</h1>
          <p className="text-body text-encarte">{t('notFoundDescription')}</p>
        </div>

        <div>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            {t('notFoundBackHome')}
          </Link>
        </div>
      </div>
    </main>
  );
}
