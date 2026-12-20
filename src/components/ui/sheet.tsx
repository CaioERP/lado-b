'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  type TouchEvent,
} from 'react';
import { useTranslations } from '@/lib/i18n/client';

export type SheetVariant = 'modal' | 'drawer';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  variant?: SheetVariant;
  className?: string;
}

const SWIPE_DISMISS_THRESHOLD_PX = 72;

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

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  variant = 'modal',
  className = '',
}: SheetProps) {
  const t = useTranslations('common');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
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
    setDragOffsetY(0);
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

  function handleHeaderTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
    setDragOffsetY(0);
  }

  function handleHeaderTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (touchStartYRef.current === null || event.touches.length !== 1) {
      return;
    }
    const currentY = event.touches[0]?.clientY ?? touchStartYRef.current;
    const delta = Math.max(0, currentY - touchStartYRef.current);
    setDragOffsetY(delta);
  }

  function handleHeaderTouchEnd() {
    if (touchStartYRef.current === null) {
      return;
    }
    const shouldClose = dragOffsetY >= SWIPE_DISMISS_THRESHOLD_PX;
    touchStartYRef.current = null;
    setDragOffsetY(0);
    if (shouldClose) {
      onClose();
    }
  }

  const isDrawer = variant === 'drawer';

  return (
    <dialog
      ref={dialogRef}
      data-sheet-variant={variant}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={handleNativeClose}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={[
        'fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none border-0 bg-transparent p-0 text-papel',
        isDrawer
          ? 'max-h-[88dvh] lg:inset-y-0 lg:left-auto lg:right-0 lg:top-0 lg:h-dvh lg:max-h-dvh lg:w-full lg:max-w-[440px]'
          : 'max-h-[85dvh] md:inset-0 md:m-auto md:w-[calc(100%-2rem)] md:max-w-lg',
        'backdrop:bg-vinil/80',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)` } : undefined}
        className={[
          'flex flex-col overflow-hidden bg-capa text-papel transition-transform motion-reduce:transition-none',
          isDrawer
            ? 'max-h-[88dvh] rounded-t-sheet border-t border-linha lg:h-dvh lg:max-h-dvh lg:rounded-none lg:rounded-l-sheet lg:border-l lg:border-t-0'
            : 'max-h-[85dvh] rounded-t-sheet border-t border-linha md:rounded-sheet md:border',
        ].join(' ')}
      >
        <div
          onTouchStart={handleHeaderTouchStart}
          onTouchMove={handleHeaderTouchMove}
          onTouchEnd={handleHeaderTouchEnd}
          onTouchCancel={handleHeaderTouchEnd}
        >
          <div
            className={['flex justify-center pt-2.5', isDrawer ? 'lg:hidden' : 'md:hidden'].join(
              ' ',
            )}
            aria-hidden="true"
          >
            <span className="h-1 w-9 rounded-pill bg-linha" />
          </div>

          <header
            className={[
              'flex items-start justify-between gap-3 px-5 pb-3 pt-4',
              isDrawer ? 'lg:px-6 lg:pt-6' : 'md:px-6 md:pt-5',
            ].join(' ')}
          >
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
        </div>

        <div
          className={[
            'flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-1',
            isDrawer ? 'lg:px-6 lg:pb-6' : 'md:px-6 md:pb-6',
          ].join(' ')}
        >
          {children}
        </div>
      </div>
    </dialog>
  );
}
