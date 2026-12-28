'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/ui/wordmark';
import { useTranslations } from '@/lib/i18n/client';

export interface ErrorScreenProps {
  error: unknown;
  retry: () => void;
  variant: 'page' | 'inline';
}

export function ErrorScreen({ error, retry, variant }: ErrorScreenProps) {
  const t = useTranslations('common');

  useEffect(() => {
    console.error(error);
  }, [error]);

  const content = (
    <div
      className={variant === 'page' ? 'mx-auto w-full max-w-[440px] space-y-6' : 'space-y-6 py-8'}
    >
      {variant === 'page' ? <Wordmark size="sm" /> : null}

      <div className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">{t('errorTitle')}</h1>
        <p className="max-w-[54ch] text-body text-encarte">{t('errorDescription')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="primary" onClick={() => retry()}>
          {t('errorRetry')}
        </Button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Full reload recovers from broken router/client state */}
        <a
          href="/"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha active:bg-linha/80"
        >
          {t('notFoundBackHome')}
        </a>
      </div>
    </div>
  );

  if (variant === 'inline') {
    return content;
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-vinil px-5 py-10 text-papel">
      {content}
    </main>
  );
}
