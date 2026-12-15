import Link from 'next/link';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/ui/wordmark';
import { getTranslations } from '@/lib/i18n/server';
import { ExternalLink, GITHUB_FEEDBACK_URL } from './app-footer';
import { LanguageSwitchLink } from './language-switch-link';
import { SkipLink } from './skip-link';
import { VisitorLoginLink } from './visitor-login-link';

interface VisitorShellProps {
  initialPath: string;
  children: ReactNode;
}

export async function VisitorShell({ initialPath, children }: VisitorShellProps) {
  const t = await getTranslations('shell');

  return (
    <div className="flex min-h-dvh flex-col bg-vinil text-papel">
      <SkipLink />

      <header className="sticky top-0 z-20 border-b border-linha bg-vinil/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-[680px] items-center justify-between gap-4 px-5 py-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center"
            aria-label={t('visitorSignInAria')}
          >
            <Wordmark size="sm" />
          </Link>

          <VisitorLoginLink
            initialPath={initialPath}
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
          >
            {t('visitorSignIn')}
          </VisitorLoginLink>
        </div>
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-[680px] flex-1 px-5 pb-16 pt-6 focus:outline-none sm:py-10"
      >
        {children}
      </main>

      <footer className="border-t border-linha">
        <div className="mx-auto flex w-full max-w-[680px] flex-wrap items-center justify-between gap-3 px-5 py-5 text-caption text-encarte">
          <p>{t('visitorFooterTagline')}</p>
          <div className="flex flex-wrap items-center gap-4">
            <VisitorLoginLink
              initialPath={initialPath}
              className="inline-flex min-h-11 items-center font-semibold text-papel transition-colors hover:text-agulha"
            >
              {t('visitorFooterSignIn')}
            </VisitorLoginLink>
            <Link
              href="/privacidade"
              className="inline-flex min-h-11 items-center transition-colors hover:text-papel"
            >
              {t('privacyAndTerms')}
            </Link>
            <ExternalLink
              href={GITHUB_FEEDBACK_URL}
              className="inline-flex min-h-11 items-center transition-colors hover:text-papel"
            >
              {t('visitorFooterFeedback')}
            </ExternalLink>
            <LanguageSwitchLink className="inline-flex min-h-11 items-center transition-colors hover:text-papel" />
          </div>
        </div>
      </footer>
    </div>
  );
}
