'use client';

import { useTranslations } from '@/lib/i18n/client';

export function SkipLink() {
  const t = useTranslations('shell');

  return (
    <a
      href="#conteudo-principal"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-control focus:bg-agulha focus:px-4 focus:py-2.5 focus:text-body focus:font-semibold focus:leading-none focus:text-vinil"
    >
      {t('skipToMain')}
    </a>
  );
}
