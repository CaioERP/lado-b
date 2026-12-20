import Link from 'next/link';
import { homeTabHref, type HomeTab } from '@/lib/domain/home';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface HomeTabsProps {
  active: HomeTab;
  locale: Locale;
}

/** Amigos · Descobrir. Plain links with `?aba=`, so each tab has its own URL. */
export function HomeTabs({ active, locale }: HomeTabsProps) {
  const t = getTranslator(locale, 'home');
  const tabs: readonly { key: HomeTab; label: string }[] = [
    { key: 'amigos', label: t('tabFriends') },
    { key: 'descobrir', label: t('tabDiscover') },
  ];

  return (
    <nav aria-label={t('tabsAria')} className="flex items-center gap-2 border-b border-linha">
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={homeTabHref(tab.key)}
            aria-current={isActive ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
              isActive
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
