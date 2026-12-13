import Link from 'next/link';

interface ExploreMobileTabsProps {
  active: 'buscar' | 'descobrir';
}

export function ExploreMobileTabs({ active }: ExploreMobileTabsProps) {
  return (
    <nav
      aria-label="Explorar"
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
        Buscar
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
        Descobrir
      </Link>
    </nav>
  );
}
