import Link from 'next/link';
import { getTranslations } from '@/lib/i18n/server';

interface ExploreMobileTabsProps {
  active: 'buscar' | 'descobrir' | 'em-alta';
}

export async function ExploreMobileTabs({ active }: ExploreMobileTabsProps) {
  const [tSearch, tShell] = await Promise.all([
    getTranslations('search'),
    getTranslations('shell'),
  ]);

  return (
    <nav
      aria-label={tSearch('exploreNavAria')}
      className="flex items-center gap-2 border-b border-linha lg:hidden"
    >
      <Link
        href="/buscar"
        aria-current={active === 'buscar' ? 'page' : undefined}
        className={[
          'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
          active === 'buscar'
            ? 'border-agulha text-papel'
            : 'border-transparent text-encarte hover:text-papel',
        ].join(' ')}
      >
        {tShell('navSearch')}
      </Link>
      <Link
        href="/descobrir"
        aria-current={active === 'descobrir' ? 'page' : undefined}
        className={[
          'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
          active === 'descobrir'
            ? 'border-agulha text-papel'
            : 'border-transparent text-encarte hover:text-papel',
        ].join(' ')}
      >
        {tShell('navDiscover')}
      </Link>
      <Link
        href="/em-alta"
        aria-current={active === 'em-alta' ? 'page' : undefined}
        className={[
          'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
          active === 'em-alta'
            ? 'border-agulha text-papel'
            : 'border-transparent text-encarte hover:text-papel',
        ].join(' ')}
      >
        {tShell('navTrending')}
      </Link>
    </nav>
  );
}
