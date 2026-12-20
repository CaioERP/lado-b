'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { useTranslations } from '@/lib/i18n/client';
import { CloseRoundEarlySheet } from './close-round-early-button';

interface RoundHeaderMenuProps {
  groupId: string;
  roundId: string;
  roundNumber: number;
  albumId: string | null;
  canCloseEarly: boolean;
  closeConfirmationText: string | null;
  howItWorksTitle: string;
  howItWorksBody: string;
}

export function RoundHeaderMenu({
  groupId,
  roundId,
  roundNumber,
  albumId,
  canCloseEarly,
  closeConfirmationText,
  howItWorksTitle,
  howItWorksBody,
}: RoundHeaderMenuProps) {
  const t = useTranslations('rounds');
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [closeEarlyOpen, setCloseEarlyOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const showCloseEarlyItem = Boolean(canCloseEarly && closeConfirmationText && albumId);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid="round-actions-menu"
        aria-label={t('actionsMenuAria')}
        aria-expanded={menuOpen}
        aria-controls={menuId}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control border border-linha bg-capa text-papel transition-colors hover:bg-linha"
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
          <circle cx="3.5" cy="9" r="1.6" />
          <circle cx="9" cy="9" r="1.6" />
          <circle cx="14.5" cy="9" r="1.6" />
        </svg>
      </button>

      {menuOpen ? (
        <div
          id={menuId}
          className="absolute right-0 z-20 mt-2 min-w-56 rounded-control border border-borda-controle bg-capa p-1.5"
        >
          <ul aria-label={t('actionsMenuAria')} className="space-y-0.5">
            {albumId ? (
              <li>
                <Link
                  href={`/album/${albumId}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-[8px] px-3 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('menuAlbumPage')}
                </Link>
              </li>
            ) : null}

            <li>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setHowItWorksOpen(true);
                }}
                className="flex min-h-11 w-full cursor-pointer items-center rounded-[8px] px-3 text-left text-caption font-semibold text-papel transition-colors hover:bg-linha"
              >
                {t('menuHowItWorks')}
              </button>
            </li>

            {showCloseEarlyItem ? (
              <li className="border-t border-linha pt-1">
                <button
                  type="button"
                  data-testid="close-round-early-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setCloseEarlyOpen(true);
                  }}
                  className="flex min-h-11 w-full cursor-pointer items-center rounded-[8px] px-3 text-left text-caption font-semibold text-atrito transition-colors hover:bg-linha"
                >
                  {t('closeEarlyButton')}
                </button>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}

      <Sheet open={howItWorksOpen} onClose={() => setHowItWorksOpen(false)} title={howItWorksTitle}>
        <p className="max-w-[58ch] text-body text-encarte">{howItWorksBody}</p>
      </Sheet>

      {showCloseEarlyItem && albumId && closeConfirmationText ? (
        <CloseRoundEarlySheet
          open={closeEarlyOpen}
          onClose={() => setCloseEarlyOpen(false)}
          groupId={groupId}
          roundId={roundId}
          roundNumber={roundNumber}
          albumId={albumId}
          confirmationDescription={closeConfirmationText}
        />
      ) : null}
    </div>
  );
}
