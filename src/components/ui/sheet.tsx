'use client';

import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { useTranslations } from '@/lib/i18n/client';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none">
      <path
        d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Sheet({ open, onClose, title, description, children, className = '' }: SheetProps) {
  const t = useTranslations('common');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleNativeClose() {
    previousFocusRef.current?.focus();
    previousFocusRef.current = null;
    if (open) {
      onClose();
    }
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={handleNativeClose}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={[
        'fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none border-0 bg-transparent p-0 text-papel',
        'md:inset-0 md:m-auto md:w-[calc(100%-2rem)] md:max-w-lg',
        'backdrop:bg-vinil/80',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex max-h-[85dvh] flex-col overflow-hidden rounded-t-sheet border-t border-linha bg-capa text-papel md:rounded-sheet md:border">
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-1 w-9 rounded-pill bg-linha" />
        </div>

        <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-4 md:px-6 md:pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="display-condensed text-title text-papel">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-caption text-encarte">
                {description}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="-mr-2 -mt-1 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-encarte transition-colors hover:bg-linha/60 hover:text-papel"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="overflow-y-auto overscroll-contain px-5 pb-6 pt-1 md:px-6">{children}</div>
      </div>
    </dialog>
  );
}
