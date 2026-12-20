'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from '@/lib/i18n/client';

interface GroupManageMenuProps {
  groupId: string;
}

export function GroupManageMenu({ groupId }: GroupManageMenuProps) {
  const t = useTranslations('groups');
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('manageMenuAria')}
        className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control border border-linha bg-capa text-papel transition-colors hover:bg-linha"
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
          <circle cx="3.5" cy="9" r="1.6" />
          <circle cx="9" cy="9" r="1.6" />
          <circle cx="14.5" cy="9" r="1.6" />
        </svg>
      </button>

      {open ? (
        <div
          id={menuId}
          className="absolute right-0 z-20 mt-2 min-w-44 rounded-control border border-borda-controle bg-capa p-1.5"
        >
          <ul aria-label={t('manageMenuAria')} className="space-y-0.5">
            <li>
              <Link
                href={`/grupos/${groupId}/configuracoes#convites`}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-[8px] px-3 text-body font-semibold text-papel transition-colors hover:bg-linha"
              >
                {t('manageInvite')}
              </Link>
            </li>
            <li>
              <Link
                href={`/grupos/${groupId}/configuracoes`}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-[8px] px-3 text-body font-semibold text-papel transition-colors hover:bg-linha"
              >
                {t('manageSettings')}
              </Link>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
