import Link from 'next/link';
import type { ReactNode } from 'react';
import { getTranslations } from '@/lib/i18n/server';

export const GITHUB_REPO_URL = 'https://github.com/CaioERP/lado-b';
/** Issue chooser: bug report, idea, or a blank issue. */
export const GITHUB_FEEDBACK_URL = `${GITHUB_REPO_URL}/issues/new/choose`;

interface ExternalLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export async function ExternalLink({ href, className, children }: ExternalLinkProps) {
  const tCommon = await getTranslations('common');

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> {tCommon('opensInNewTab')}</span>
    </a>
  );
}

const footerLinkClass =
  'inline-flex min-h-11 items-center text-encarte underline-offset-4 transition-colors hover:text-papel hover:underline';

export interface AppFooterProps {
  isAdmin?: boolean;
  showHowItWorks?: boolean;
  /** Whether the page sits inside the app shell, whose desktop sidebar already has these links. */
  hasSidebar?: boolean;
}

/** Footer of the own profile (Conta) and of the standalone "Como funciona" page. */
export async function AppFooter({
  isAdmin = false,
  showHowItWorks = true,
  hasSidebar = true,
}: AppFooterProps) {
  const t = await getTranslations('shell');
  const sidebarLinkClass = hasSidebar ? `${footerLinkClass} lg:hidden` : footerLinkClass;

  return (
    <footer className="mt-16 border-t border-linha pt-4 text-caption text-encarte">
      <p className="pt-2">{t('footerFeedbackPrompt')}</p>
      <div className="flex flex-wrap items-center gap-x-5">
        <ExternalLink
          href={GITHUB_FEEDBACK_URL}
          className="inline-flex min-h-11 items-center font-semibold text-papel underline-offset-4 transition-colors hover:text-agulha hover:underline"
        >
          {t('footerFeedbackLink')}
        </ExternalLink>
        <ExternalLink href={GITHUB_REPO_URL} className={footerLinkClass}>
          {t('footerOpenSource')}
        </ExternalLink>
        {showHowItWorks ? (
          <Link href="/como-funciona" className={footerLinkClass}>
            {t('footerHowItWorks')}
          </Link>
        ) : null}
        <Link href="/privacidade" className={sidebarLinkClass}>
          {t('privacyAndTerms')}
        </Link>
        {isAdmin ? (
          <Link href="/admin" className={sidebarLinkClass}>
            {t('admin')}
          </Link>
        ) : null}
      </div>
    </footer>
  );
}
