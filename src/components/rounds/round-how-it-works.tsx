'use client';

import { useTranslations } from '@/lib/i18n/client';

export function RoundHowItWorks({ className = '' }: { className?: string }) {
  const t = useTranslations('home');

  return (
    <details className={['group border-t border-linha pt-1', className].filter(Boolean).join(' ')}>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel [&::-webkit-details-marker]:hidden">
        <span>{t('roundHowItWorksSummary')}</span>
        <span
          aria-hidden="true"
          className="inline-block transition-transform motion-reduce:transition-none group-open:rotate-180"
        >
          ▾
        </span>
      </summary>
      <p className="max-w-[58ch] pb-1 text-caption text-encarte">{t('roundHowItWorksBody')}</p>
    </details>
  );
}
