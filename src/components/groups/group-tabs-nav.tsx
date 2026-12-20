import Link from 'next/link';
import { buildGroupTabHref, type GroupTab } from '@/lib/domain/group-page';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface GroupTabsNavProps {
  groupId: string;
  active: GroupTab;
  locale: Locale;
}

type TabLabelKey = 'tabRounds' | 'tabIndications' | 'tabRanking' | 'tabMembers';

const TABS: readonly { tab: GroupTab; labelKey: TabLabelKey }[] = [
  { tab: 'rodadas', labelKey: 'tabRounds' },
  { tab: 'indicacoes', labelKey: 'tabIndications' },
  { tab: 'ranking', labelKey: 'tabRanking' },
  { tab: 'membros', labelKey: 'tabMembers' },
];

/** The four group tabs, all visible at 360px without horizontal scrolling. */
export function GroupTabsNav({ groupId, active, locale }: GroupTabsNavProps) {
  const t = getTranslator(locale, 'groups');

  return (
    <nav
      aria-label={t('tabsAria')}
      className="flex items-center justify-between border-b border-linha sm:justify-start sm:gap-2"
    >
      {TABS.map(({ tab, labelKey }) => {
        const isActive = tab === active;
        return (
          <Link
            key={tab}
            href={buildGroupTabHref(groupId, tab)}
            aria-current={isActive ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-1 text-[0.875rem] font-semibold transition-colors sm:px-3 sm:text-body',
              isActive
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t(labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
