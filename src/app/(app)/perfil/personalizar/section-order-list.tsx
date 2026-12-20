'use client';

import { useEffect, useRef } from 'react';
import {
  moveSection,
  toggleHiddenSection,
  type ProfileSectionKey,
} from '@/lib/domain/profile-appearance';
import { useTranslations } from '@/lib/i18n/client';

interface SectionOrderListProps {
  order: readonly ProfileSectionKey[];
  hidden: readonly ProfileSectionKey[];
  labels: Readonly<Record<ProfileSectionKey, string>>;
  onChange: (next: { order: ProfileSectionKey[]; hidden: ProfileSectionKey[] }) => void;
}

/**
 * The profile sections in order, each with a show/hide switch and Subir/Descer buttons.
 * (Moving with buttons is the only way: no drag, so it works on any input device.)
 */
export function SectionOrderList({ order, hidden, labels, onChange }: SectionOrderListProps) {
  const t = useTranslations('profileLook');
  const pendingFocus = useRef<string | null>(null);

  useEffect(() => {
    if (pendingFocus.current) {
      document.getElementById(pendingFocus.current)?.focus();
      pendingFocus.current = null;
    }
  });

  function handleMove(key: ProfileSectionKey, direction: 'up' | 'down') {
    const next = moveSection(order, key, direction);
    const index = next.indexOf(key);
    // Keep the focus on the button the user just used, or on its sibling at the list's end.
    const atEdge = direction === 'up' ? index === 0 : index === next.length - 1;
    pendingFocus.current = `section-move-${atEdge ? (direction === 'up' ? 'down' : 'up') : direction}-${key}`;
    onChange({ order: next, hidden: [...hidden] });
  }

  return (
    <ol aria-label={t('sectionsListAria')} className="space-y-1.5">
      {order.map((key, index) => {
        const isHidden = hidden.includes(key);
        const label = labels[key];
        return (
          <li
            key={key}
            data-testid={`section-row-${key}`}
            className="flex min-h-11 items-center gap-2 rounded-control border border-linha px-3 py-1.5"
          >
            <button
              type="button"
              role="switch"
              aria-checked={!isHidden}
              aria-label={t('sectionToggleAria', { section: label })}
              data-testid={`section-toggle-${key}`}
              onClick={() =>
                onChange({ order: [...order], hidden: toggleHiddenSection(hidden, key) })
              }
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={[
                  'relative h-6 w-10 rounded-pill border transition-colors motion-reduce:transition-none',
                  isHidden ? 'border-borda-controle bg-capa' : 'border-papel bg-papel',
                ].join(' ')}
              >
                <span
                  className={[
                    'absolute top-0.5 h-4 w-4 rounded-pill transition-all motion-reduce:transition-none',
                    isHidden ? 'left-0.5 bg-encarte' : 'left-[1.125rem] bg-vinil',
                  ].join(' ')}
                />
              </span>
            </button>

            <span
              className={[
                'min-w-0 flex-1 truncate text-body font-semibold',
                isHidden ? 'text-encarte' : 'text-papel',
              ].join(' ')}
            >
              {label}
              {isHidden ? (
                <span className="ml-2 text-caption font-normal">{t('sectionHiddenTag')}</span>
              ) : null}
            </span>

            <button
              type="button"
              id={`section-move-up-${key}`}
              disabled={index === 0}
              aria-label={t('sectionMoveUp', { section: label })}
              onClick={() => handleMove(key, 'up')}
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-papel transition-colors hover:bg-capa disabled:cursor-not-allowed disabled:opacity-30"
            >
              <span aria-hidden="true">↑</span>
            </button>
            <button
              type="button"
              id={`section-move-down-${key}`}
              disabled={index === order.length - 1}
              aria-label={t('sectionMoveDown', { section: label })}
              onClick={() => handleMove(key, 'down')}
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-papel transition-colors hover:bg-capa disabled:cursor-not-allowed disabled:opacity-30"
            >
              <span aria-hidden="true">↓</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
