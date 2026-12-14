import Link from 'next/link';
import type { ReactNode } from 'react';

export const GITHUB_REPO_URL = 'https://github.com/CaioERP/lado-b';
/** Issue chooser: bug report, idea, or a blank issue. */
export const GITHUB_FEEDBACK_URL = `${GITHUB_REPO_URL}/issues/new/choose`;

interface ExternalLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
}

export function ExternalLink({ href, className, children }: ExternalLinkProps) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}

const footerLinkClass =
  'inline-flex min-h-11 items-center text-encarte underline-offset-4 transition-colors hover:text-papel hover:underline';

export interface AppFooterProps {
  isAdmin?: boolean;
}

/** Footer at the end of the signed-in content column (above the mobile bottom nav). */
export function AppFooter({ isAdmin = false }: AppFooterProps) {
  return (
    <footer className="mt-16 border-t border-linha pt-4 text-caption text-encarte">
      <p className="pt-2">Achou um bug ou tem uma ideia para o Lado B?</p>
      <div className="flex flex-wrap items-center gap-x-5">
        <ExternalLink
          href={GITHUB_FEEDBACK_URL}
          className="inline-flex min-h-11 items-center font-semibold text-papel underline-offset-4 transition-colors hover:text-agulha hover:underline"
        >
          Conte no GitHub
        </ExternalLink>
        <ExternalLink href={GITHUB_REPO_URL} className={footerLinkClass}>
          Código aberto
        </ExternalLink>
        <Link href="/como-funciona" className={footerLinkClass}>
          Como funciona
        </Link>
        {/* Desktop already shows these links in the sidebar. */}
        <Link href="/privacidade" className={`${footerLinkClass} lg:hidden`}>
          Privacidade e termos
        </Link>
        {isAdmin ? (
          <Link href="/admin" className={`${footerLinkClass} lg:hidden`}>
            Admin
          </Link>
        ) : null}
      </div>
    </footer>
  );
}
