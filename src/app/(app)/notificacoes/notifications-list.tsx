'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { followUserAction } from '@/lib/actions/profile';
import {
  loadMoreNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationsReadAction,
} from '@/lib/actions/social';
import {
  groupActivityNotifications,
  TASK_NOTIFICATION_KINDS,
  type ActivityVisual,
  type EnrichedNotificationItem,
  type GroupedActivityItem,
  type NotificationCursor,
} from '@/lib/domain/notifications';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import { groupNotificationsByTime, type NotificationIconKind } from '@/lib/domain/social';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface NotificationsListProps {
  initialItems: EnrichedNotificationItem[];
  initialHasMore: boolean;
  initialNextCursor: NotificationCursor | null;
  activeTodoTagAlbumIds: string[];
  hasTodoTasks: boolean;
  hasUnreadTaskNotifications: boolean;
}

function NotificationFallbackIcon({ kind }: { kind: NotificationIconKind }) {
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

function ActivityVisualSlot({ visual }: { visual: ActivityVisual }) {
  if (visual.kind === 'cover') {
    return <Cover src={visual.coverUrl} alt="" size="xs" seed={visual.seed} />;
  }

  if (visual.kind === 'retro') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-linha bg-capa text-encarte">
        <NotificationFallbackIcon kind="retro" />
      </span>
    );
  }

  if (visual.actors.length >= 2) {
    const [front, back] = visual.actors;
    return (
      <span className="relative block h-10 w-10 shrink-0" aria-hidden="true">
        <Avatar
          name={back!.displayName}
          src={back!.avatarUrl}
          color={back!.avatarColor}
          size="sm"
          decorative
          className="absolute left-0 top-0"
        />
        <Avatar
          name={front!.displayName}
          src={front!.avatarUrl}
          color={front!.avatarColor}
          size="sm"
          decorative
          className="absolute bottom-0 right-0 ring-2 ring-vinil"
        />
      </span>
    );
  }

  if (visual.actors.length === 1) {
    const actor = visual.actors[0]!;
    return (
      <Avatar
        name={actor.displayName}
        src={actor.avatarUrl}
        color={actor.avatarColor}
        size="md"
        decorative
      />
    );
  }

  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill border border-linha bg-vinil text-encarte">
      <NotificationFallbackIcon kind={visual.fallbackIcon} />
    </span>
  );
}

export function NotificationsList({
  initialItems,
  initialHasMore,
  initialNextCursor,
  activeTodoTagAlbumIds,
  hasTodoTasks,
  hasUnreadTaskNotifications,
}: NotificationsListProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('notifications');

  const [extraItems, setExtraItems] = useState<EnrichedNotificationItem[]>([]);
  const [optimisticReadIds, setOptimisticReadIds] = useState<ReadonlySet<string>>(() => new Set());
  const [markedAllReadAt, setMarkedAllReadAt] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [nextCursor, setNextCursor] = useState<NotificationCursor | null>(initialNextCursor);
  const [followedBackIds, setFollowedBackIds] = useState<ReadonlySet<string>>(() => new Set());
  const [followingPendingIds, setFollowingPendingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isMarkingAll, startMarkAllTransition] = useTransition();
  const [isLoadingMore, startLoadMoreTransition] = useTransition();

  const rawItems = useMemo(() => {
    const freshIds = new Set(initialItems.map((item) => item.id));
    const combined = [...initialItems, ...extraItems.filter((item) => !freshIds.has(item.id))];

    if (!markedAllReadAt && optimisticReadIds.size === 0) {
      return combined;
    }

    const fallbackReadAt = markedAllReadAt ?? new Date(0).toISOString();
    return combined.map((item) => {
      if (item.readAt) {
        return item;
      }
      if (markedAllReadAt || optimisticReadIds.has(item.id)) {
        return { ...item, readAt: fallbackReadAt };
      }
      return item;
    });
  }, [initialItems, extraItems, markedAllReadAt, optimisticReadIds]);

  // Mark task-kind notifications (your_turn_to_pick, pick_deadline_soon, round_closing_soon)
  // read once when opening the page so the shell badge stays accurate without writing during render.
  const markedTasksRef = useRef(false);
  useEffect(() => {
    if (!hasUnreadTaskNotifications || markedTasksRef.current) {
      return;
    }
    markedTasksRef.current = true;
    void markAllNotificationsReadAction({ kinds: TASK_NOTIFICATION_KINDS }).then((res) => {
      if (res.ok) {
        router.refresh();
      }
    });
  }, [hasUnreadTaskNotifications, router]);

  const activeTagAlbumSet = useMemo(() => new Set(activeTodoTagAlbumIds), [activeTodoTagAlbumIds]);

  const groupedItems = useMemo(
    () =>
      groupActivityNotifications(rawItems, {
        activeTodoTagAlbumIds: activeTagAlbumSet,
        locale,
      }),
    [rawItems, activeTagAlbumSet, locale],
  );

  const unreadCount = useMemo(
    () => groupedItems.filter((item) => item.unread).length,
    [groupedItems],
  );

  const sections = useMemo(
    () => groupNotificationsByTime(groupedItems, undefined, locale),
    [groupedItems, locale],
  );

  function handleMarkAllRead() {
    setError(null);
    setNotice(null);

    startMarkAllTransition(async () => {
      const result = await markAllNotificationsReadAction();
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setMarkedAllReadAt(new Date().toISOString());
      setNotice(result.notice ?? t('allMarkedReadNotice'));
      router.refresh();
    });
  }

  function handleItemClick(item: GroupedActivityItem) {
    if (!item.unread || item.unreadIds.length === 0) {
      return;
    }

    setOptimisticReadIds((current) => {
      const next = new Set(current);
      for (const id of item.ids) {
        next.add(id);
      }
      return next;
    });
    void markNotificationsReadAction(item.unreadIds);
  }

  async function handleFollowBack(followBack: NonNullable<GroupedActivityItem['followBack']>) {
    setError(null);
    setFollowingPendingIds((current) => {
      const next = new Set(current);
      next.add(followBack.actorId);
      return next;
    });

    try {
      const result = await followUserAction(followBack.actorId, followBack.actorUsername);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setFollowedBackIds((current) => {
        const next = new Set(current);
        next.add(followBack.actorId);
        return next;
      });
      router.refresh();
    } finally {
      setFollowingPendingIds((current) => {
        if (!current.has(followBack.actorId)) {
          return current;
        }
        const next = new Set(current);
        next.delete(followBack.actorId);
        return next;
      });
    }
  }

  function handleLoadMore() {
    if (!nextCursor) {
      return;
    }
    setError(null);

    startLoadMoreTransition(async () => {
      const result = await loadMoreNotificationsAction(nextCursor);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setExtraItems((current) => {
        const seen = new Set(current.map((item) => item.id));
        const additions = result.data.items.filter((item) => !seen.has(item.id));
        return [...current, ...additions];
      });
      setHasMore(result.data.hasMore);
      setNextCursor(result.data.nextCursor);
    });
  }

  if (groupedItems.length === 0) {
    if (!hasTodoTasks) {
      return (
        <div className="space-y-4 py-6" data-testid="notifications-empty">
          <p className="max-w-[56ch] text-body text-encarte">{t('empty')}</p>
          <div>
            <Link
              href="/grupos"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
            >
              {t('viewGroupsCta')}
            </Link>
          </div>
        </div>
      );
    }

    return (
      <section aria-labelledby="notifications-activity-heading" className="space-y-2">
        <h2 id="notifications-activity-heading" className="text-sub font-semibold text-papel">
          {t('activityHeading')}
        </h2>
        <p className="text-body text-encarte">{t('activityEmpty')}</p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="notifications-activity-heading"
      data-testid="notifications-activity"
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="notifications-activity-heading" className="text-sub font-semibold text-papel">
          {t('activityHeading')}
        </h2>

        {unreadCount > 0 ? (
          <button
            type="button"
            disabled={isMarkingAll}
            onClick={handleMarkAllRead}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2 text-caption font-semibold text-encarte transition-colors hover:text-papel disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t('markAllReadButton')}
          </button>
        ) : null}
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

      <div className="space-y-7">
        {sections.map((section) => (
          <section key={section.key} aria-label={section.label} className="space-y-2">
            <h3 className="text-caption font-semibold text-encarte">{section.label}</h3>

            <List aria-label={t('sectionListAria', { label: section.label })}>
              {section.items.map((item) => {
                const followBack = item.followBack;
                const alreadyFollowedInSession =
                  followBack !== null && followedBackIds.has(followBack.actorId);
                const showFollowBackButton = followBack !== null && !alreadyFollowedInSession;

                const rowContent = (
                  <>
                    <ActivityVisualSlot visual={item.visual} />

                    <div className="min-w-0 flex-1 space-y-1">
                      <p
                        className={[
                          'text-body leading-snug',
                          item.unread ? 'font-semibold text-papel' : 'text-papel/85',
                        ].join(' ')}
                      >
                        {showFollowBackButton ? (
                          <Link
                            href={item.href}
                            onClick={() => handleItemClick(item)}
                            className="rounded-control after:absolute after:inset-0 after:content-[''] group-hover:text-agulha"
                          >
                            {item.text}
                          </Link>
                        ) : (
                          <span className="group-hover:text-agulha">{item.text}</span>
                        )}
                      </p>

                      {item.subtext ? (
                        <p className="text-caption text-encarte">{item.subtext}</p>
                      ) : null}

                      {item.mentionExcerpt ? (
                        <p
                          data-testid="notification-mention-excerpt"
                          className="border-l-2 border-linha pl-2.5 text-caption text-encarte"
                        >
                          {item.mentionExcerpt.before}
                          {item.mentionExcerpt.highlight ? (
                            <span className="font-semibold text-contraponto">
                              {item.mentionExcerpt.highlight}
                            </span>
                          ) : null}
                          {item.mentionExcerpt.after}
                        </p>
                      ) : null}

                      <p className="text-caption text-encarte/80">
                        {formatReviewDatePtBr(item.createdAt, undefined, locale)}
                      </p>
                    </div>

                    {showFollowBackButton ? (
                      <button
                        type="button"
                        disabled={followingPendingIds.has(followBack.actorId)}
                        onClick={() => void handleFollowBack(followBack)}
                        className="relative z-10 inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-control border border-borda-controle bg-capa px-3 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {t('followBackButton')}
                      </button>
                    ) : alreadyFollowedInSession ? (
                      <span className="shrink-0 self-center text-caption font-semibold text-encarte">
                        {t('followingBackLabel')}
                      </span>
                    ) : null}

                    {item.unread ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="mt-2 h-2 w-2 shrink-0 rounded-pill bg-agulha"
                        />
                        <span className="sr-only">{t('unreadSr')}</span>
                      </>
                    ) : null}
                  </>
                );

                return (
                  <li
                    key={item.key}
                    data-unread={item.unread ? 'true' : 'false'}
                    data-notification-kind={item.kind}
                    data-grouped-count={item.ids.length}
                  >
                    {showFollowBackButton ? (
                      <div className="group relative -mx-2 flex min-h-14 items-start gap-3 rounded-control px-2 py-3.5 transition-colors hover:bg-capa/70">
                        {rowContent}
                      </div>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={() => handleItemClick(item)}
                        className="group -mx-2 flex min-h-14 items-start gap-3 rounded-control px-2 py-3.5 transition-colors hover:bg-capa/70 active:bg-capa"
                      >
                        {rowContent}
                      </Link>
                    )}
                  </li>
                );
              })}
            </List>
          </section>
        ))}
      </div>

      {hasMore && nextCursor ? (
        <div className="pt-2">
          <Button
            variant="secondary"
            loading={isLoadingMore}
            onClick={handleLoadMore}
            className="w-full sm:w-auto"
          >
            {isLoadingMore ? t('loadingMoreButton') : t('loadMoreButton')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
