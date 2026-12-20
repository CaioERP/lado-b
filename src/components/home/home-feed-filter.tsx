import Link from 'next/link';
import { homeFilterHref } from '@/lib/domain/home';
import type { HomeFeedTab } from '@/lib/domain/match';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface HomeFeedFilterProps {
  active: HomeFeedTab;
  locale: Locale;
}

export function homeFeedFilterLabel(filter: HomeFeedTab, locale: Locale): string {
  const t = getTranslator(locale, 'home');
  if (filter === 'grupos') return t('tabGroups');
  if (filter === 'seguindo') return t('tabFollowing');
  return t('tabAll');
}

const FILTERS: readonly HomeFeedTab[] = ['tudo', 'grupos', 'seguindo'];

/** Tudo · Grupos · Seguindo as pills (filters, not tabs: no tabs inside the Amigos tab). */
export function HomeFeedFilter({ active, locale }: HomeFeedFilterProps) {
  const t = getTranslator(locale, 'home');

  return (
    <nav aria-label={t('feedFilterAria')} className="flex flex-wrap items-center gap-x-2">
      {FILTERS.map((filter) => {
        const isActive = filter === active;
        return (
          // The link is the 44px touch target; the pill inside is the visual chip.
          <Link
            key={filter}
            href={homeFilterHref(filter)}
            aria-current={isActive ? 'page' : undefined}
            className="group inline-flex min-h-11 items-center rounded-pill"
          >
            <span
              className={[
                'inline-flex items-center rounded-pill border px-3.5 py-1.5 text-caption font-semibold transition-colors',
                isActive
                  ? 'border-papel bg-papel text-vinil'
                  : 'border-linha text-encarte group-hover:border-encarte group-hover:text-papel',
              ].join(' ')}
            >
              {homeFeedFilterLabel(filter, locale)}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
