'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { markAllNotificationsReadAction, markNotificationReadAction } from '@/lib/actions/social';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import {
  groupNotificationsByTime,
  type NotificationIconKind,
  type NotificationListItem,
} from '@/lib/domain/social';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface NotificationsListProps {
  initialItems: NotificationListItem[];
}

function NotificationIcon({ kind }: { kind: NotificationIconKind }) {
  switch (kind) {
    case 'round':
    case 'reveal':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="10" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'pick':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path
            d="M10 3.5V16.5M3.5 10H16.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'clock':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M10 6.25V10.25L12.75 12"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'follow':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <circle cx="8.25" cy="7" r="3" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M3.25 16C4 13.4 6 12.25 8.25 12.25C10.5 12.25 12.5 13.4 13.25 16"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M15.25 7.25V11.25M13.25 9.25H17.25"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'reaction':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path
            d="M10 16.5C13.5 16.5 15.75 14 15.75 10.75C15.75 8 14 6.25 12.5 4.25C12.25 6.25 11 7 10.5 7.25C10.75 5.25 9.75 3.5 8.25 2.75C8.25 5.25 6.25 6.75 5 8.5C4.5 9.25 4.25 10.1 4.25 11C4.25 14 6.5 16.5 10 16.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'comment':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path
            d="M3.75 5.25C3.75 4.42157 4.42157 3.75 5.25 3.75H14.75C15.5784 3.75 16.25 4.42157 16.25 5.25V12.25C16.25 13.0784 15.5784 13.75 14.75 13.75H8L4.25 16.5V13.75H5.25C4.42157 13.75 3.75 13.0784 3.75 12.25V5.25Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'retro':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path
            d="M4.5 15.5V9.5M10 15.5V4.5M15.5 15.5V7.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'tag':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path
            d="M3.75 10.75V4.75C3.75 4.2 4.2 3.75 4.75 3.75H10.75L16.25 9.25C16.65 9.65 16.65 10.3 16.25 10.7L10.7 16.25C10.3 16.65 9.65 16.65 9.25 16.25L3.75 10.75Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="7.5" cy="7.5" r="1.15" fill="currentColor" />
        </svg>
      );
    case 'mention':
      return (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none">
          <circle cx="10" cy="10" r="3" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M13 10V11C13 12.1 13.8 13 14.85 13C15.95 13 16.75 12.1 16.75 10.5C16.75 6.8 13.75 3.75 10 3.75C6.25 3.75 3.25 6.75 3.25 10.5C3.25 14.25 6.25 16.75 10.25 16.75C11.75 16.75 13 16.35 14 15.75"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

export function NotificationsList({ initialItems }: NotificationsListProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('notifications');
  const [items, setItems] = useState<NotificationListItem[]>(initialItems);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const unreadCount = useMemo(() => items.filter((item) => item.readAt === null).length, [items]);

  const sections = useMemo(
    () => groupNotificationsByTime(items, undefined, locale),
    [items, locale],
  );

  function handleMarkAllRead() {
    setError(null);
    setNotice(null);

    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      if (!result.ok) {
        setError(result.error);
        return;
      }

      const nowIso = new Date().toISOString();
      setItems((current) =>
        current.map((item) => (item.readAt ? item : { ...item, readAt: nowIso })),
      );
      setNotice(result.notice ?? t('allMarkedReadNotice'));
      router.refresh();
    });
  }

  function handleItemClick(item: NotificationListItem) {
    if (item.readAt !== null) {
      return;
    }

    const nowIso = new Date().toISOString();
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, readAt: nowIso } : row)),
    );
    void markNotificationReadAction(item.id);
  }

  if (items.length === 0) {
    return (
      <div className="space-y-4 py-6">
        <p className="max-w-[56ch] text-body text-encarte">{t('empty')}</p>
        <div>
          <Link
            href="/grupos"
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
          >
            {t('viewGroupsCta')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {unreadCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-caption tabular-nums text-encarte">
            {t('unreadCount', { count: unreadCount })}
          </p>
          <Button variant="secondary" loading={isPending} onClick={handleMarkAllRead}>
            {t('markAllReadButton')}
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-caption font-semibold text-atrito">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="text-caption font-semibold text-agulha">
          {notice}
        </p>
      ) : null}

      <div className="space-y-7">
        {sections.map((section) => (
          <section key={section.key} aria-label={section.label} className="space-y-2">
            <h2 className="text-caption font-semibold text-encarte">{section.label}</h2>

            <List aria-label={t('sectionListAria', { label: section.label })}>
              {section.items.map((item) => {
                const unread = item.readAt === null;
                return (
                  <li
                    key={item.id}
                    data-unread={unread ? 'true' : 'false'}
                    className={unread ? 'border-l-2 border-agulha pl-3' : undefined}
                  >
                    <Link
                      href={item.href}
                      onClick={() => handleItemClick(item)}
                      className="group -mx-2 flex min-h-14 items-start gap-3 rounded-control px-2 py-3.5 transition-colors hover:bg-capa/70 active:bg-capa"
                    >
                      <span
                        className={[
                          'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border',
                          unread
                            ? 'border-agulha/50 bg-capa text-agulha'
                            : 'border-linha bg-vinil text-encarte',
                        ].join(' ')}
                      >
                        <NotificationIcon kind={item.iconKind} />
                      </span>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p
                          className={[
                            'text-body leading-snug group-hover:text-agulha',
                            unread ? 'font-semibold text-papel' : 'text-papel/85',
                          ].join(' ')}
                        >
                          {item.text}
                        </p>
                        <p className="text-caption text-encarte/80">
                          {formatReviewDatePtBr(item.createdAt, undefined, locale)}
                        </p>
                      </div>

                      {unread ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="mt-2 h-2 w-2 shrink-0 rounded-pill bg-agulha"
                          />
                          <span className="sr-only">{t('unreadSr')}</span>
                        </>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </List>
          </section>
        ))}
      </div>
    </div>
  );
}
