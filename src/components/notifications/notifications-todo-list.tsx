'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Cover } from '@/components/ui/cover';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import type { NotificationTodoItem } from '@/lib/domain/notifications';
import { useTranslations } from '@/lib/i18n/client';

interface NotificationsTodoListProps {
  initialItems: NotificationTodoItem[];
  /** `main`: top of main column (< xl). `rail`: compact block inside xl+ right rail. */
  variant: 'main' | 'rail';
  className?: string;
}

export function NotificationsTodoList({
  initialItems,
  variant,
  className = '',
}: NotificationsTodoListProps) {
  const router = useRouter();
  const t = useTranslations('notifications');
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingAlbumIds, setPendingAlbumIds] = useState<ReadonlySet<string>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(
    () => initialItems.filter((item) => !dismissedIds.has(item.id)),
    [initialItems, dismissedIds],
  );

  async function handleAddIndicationToQueue(
    item: Extract<NotificationTodoItem, { kind: 'indication' }>,
  ) {
    setError(null);
    setNotice(null);
    setPendingAlbumIds((current) => {
      const next = new Set(current);
      next.add(item.albumId);
      return next;
    });

    // Optimistically remove immediately (no animation, respecting prefers-reduced-motion).
    setDismissedIds((current) => {
      const next = new Set(current);
      next.add(item.id);
      return next;
    });

    try {
      const result = await toggleListenQueueAction(item.albumId, true, item.taggedById);
      if (!result.ok) {
        setDismissedIds((current) => {
          const next = new Set(current);
          next.delete(item.id);
          return next;
        });
        setError(result.error);
        return;
      }

      setNotice(t('todoTagAddedNotice', { album: item.albumTitle }));
      router.refresh();
    } finally {
      setPendingAlbumIds((current) => {
        if (!current.has(item.albumId)) {
          return current;
        }
        const next = new Set(current);
        next.delete(item.albumId);
        return next;
      });
    }
  }

  if (items.length === 0) {
    if (notice) {
      return (
        <p role="status" className="sr-only">
          {notice}
        </p>
      );
    }
    return null;
  }

  const headingId = `notifications-todo-heading-${variant}`;
  const isRail = variant === 'rail';

  const listMarkup = (
    <ul aria-label={t('todoListAria')} className="divide-y divide-linha">
      {items.map((item, index) => {
        // Strict Lado B rule: at most ONE big Agulha (lime) button per screen — always the first item.
        const isPrimary = index === 0;
        const ctaClass = [
          'relative z-10 inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-control px-3.5 text-caption font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-50',
          isPrimary
            ? 'bg-agulha text-vinil hover:bg-agulha/90 active:bg-agulha/80'
            : 'border border-borda-controle bg-vinil text-papel hover:bg-linha',
        ].join(' ');

        return (
          <li
            key={item.id}
            data-testid="notifications-todo-row"
            data-todo-kind={item.kind}
            data-primary-cta={isPrimary ? 'true' : 'false'}
            className={['relative flex items-center gap-3 px-4 py-3', isRail ? 'flex-wrap' : '']
              .filter(Boolean)
              .join(' ')}
          >
            <Cover src={item.coverUrl} alt="" size="xs" seed={item.coverSeed} />

            <div className="min-w-0 flex-1">
              <p
                className={
                  isRail
                    ? 'text-caption font-semibold leading-snug text-papel'
                    : 'text-body font-semibold leading-snug text-papel'
                }
              >
                <Link
                  href={item.rowHref}
                  className="rounded-control after:absolute after:inset-0 after:content-[''] hover:text-agulha"
                >
                  {item.text}
                </Link>
              </p>
            </div>

            <div className={isRail ? 'basis-full pl-[3.25rem]' : 'shrink-0'}>
              {item.kind === 'indication' ? (
                <button
                  type="button"
                  disabled={pendingAlbumIds.has(item.albumId)}
                  onClick={() => void handleAddIndicationToQueue(item)}
                  className={ctaClass}
                >
                  {item.ctaLabel}
                </button>
              ) : (
                <Link href={item.ctaHref} className={ctaClass}>
                  {item.ctaLabel}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  if (isRail) {
    return (
      <section
        aria-labelledby={headingId}
        data-testid="notifications-todo-rail"
        className={['overflow-hidden rounded-control border border-linha bg-capa', className]
          .filter(Boolean)
          .join(' ')}
      >
        <h2 id={headingId} className="px-4 pb-0.5 pt-4 text-sub font-semibold text-papel">
          {t('todoHeading')}
        </h2>
        {listMarkup}
        {error ? (
          <p
            role="alert"
            className="border-t border-linha px-4 py-2.5 text-caption font-semibold text-atrito"
          >
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="sr-only">
            {notice}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      data-testid="notifications-todo-main"
      className={['space-y-3', className].filter(Boolean).join(' ')}
    >
      <h2 id={headingId} className="text-sub font-semibold text-papel">
        {t('todoHeading')}
      </h2>
      <div className="overflow-hidden rounded-control border border-linha bg-capa">
        {listMarkup}
      </div>
      {error ? (
        <p role="alert" className="text-caption font-semibold text-atrito">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-caption font-semibold text-papel">
          {notice}
        </p>
      ) : null}
    </section>
  );
}
