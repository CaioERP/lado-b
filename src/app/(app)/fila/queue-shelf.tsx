'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { RatingSheet } from '@/components/reviews/rating-sheet';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import type { ListenQueueItem } from '@/lib/data/reviews';
import {
  formatAlbumDuration,
  getQueueFilterCounts,
  getVisibleQueueFilters,
  matchesQueueFilter,
  resolveActiveQueueFilter,
  type QueueFilter,
} from '@/lib/domain/listen-queue';
import { useTranslations } from '@/lib/i18n/client';
import { QueueAlbumSheet } from './queue-album-sheet';

export const QUEUE_HEADING_ID = 'fila-heading';

interface QueueShelfProps {
  items: ListenQueueItem[];
}

type ActiveMode = 'panel' | 'rate' | null;

interface ActiveAlbum {
  item: ListenQueueItem;
  mode: ActiveMode;
}

function displayName(person: { displayName: string; username: string }): string {
  return person.displayName || person.username;
}

export function QueueShelf({ items }: QueueShelfProps) {
  const t = useTranslations('queue');
  const router = useRouter();
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [active, setActive] = useState<ActiveAlbum | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isRemoving, startRemoveTransition] = useTransition();
  // Albums taken out of the queue stay hidden until the refreshed list arrives from the server.
  // Keyed by the `items` identity so the set resets itself when fresh data replaces it.
  const [removal, setRemoval] = useState<{ source: ListenQueueItem[]; ids: string[] }>({
    source: items,
    ids: [],
  });

  const removedIds = removal.source === items ? removal.ids : [];
  const queue = items.filter((item) => !removedIds.includes(item.albumId));
  const counts = getQueueFilterCounts(queue);
  const filterChips = getVisibleQueueFilters(counts);
  const activeFilter = filterChips.length > 0 ? resolveActiveQueueFilter(filter, counts) : 'all';
  const shown = queue.filter((item) => matchesQueueFilter(item, activeFilter));

  function filterLabel(chip: QueueFilter): string {
    if (chip === 'recommended') {
      return t('filterRecommended', { count: counts.recommended });
    }
    if (chip === 'short') {
      return t('filterShort', { count: counts.short });
    }
    return t('filterAll');
  }

  function openPanel(item: ListenQueueItem) {
    setError(null);
    setActive({ item, mode: 'panel' });
  }

  function closeSheets() {
    setError(null);
    setActive((prev) => (prev ? { ...prev, mode: null } : prev));
  }

  function startRating() {
    setActive((prev) => (prev ? { ...prev, mode: 'rate' } : prev));
  }

  function focusHeading() {
    // The cover that opened the panel is gone, so the heading takes the focus.
    window.requestAnimationFrame(() => {
      document.getElementById(QUEUE_HEADING_ID)?.focus();
    });
  }

  function leaveQueue(item: ListenQueueItem, message: string) {
    setRemoval((prev) => ({
      source: items,
      ids: [...(prev.source === items ? prev.ids : []), item.albumId],
    }));
    setNotice(message);
    setError(null);
    setActive((prev) => (prev ? { ...prev, mode: null } : prev));
    focusHeading();
    router.refresh();
  }

  function handleRemove(item: ListenQueueItem) {
    setError(null);
    startRemoveTransition(async () => {
      const result = await toggleListenQueueAction(item.albumId, false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      leaveQueue(item, t('noticeRemoved', { title: item.album.title }));
    });
  }

  const sheetItem = active?.item ?? null;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <h1
            id={QUEUE_HEADING_ID}
            tabIndex={-1}
            className="display-condensed text-headline text-papel focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            {t('heading')}
          </h1>
          {queue.length > 0 ? (
            <p className="shrink-0 text-body tabular-nums text-encarte">
              {t('itemsCount', { count: queue.length })}
            </p>
          ) : null}
        </div>
        <p className="text-body text-encarte">{t('subtitle')}</p>
      </header>

      <p role="status" className={notice ? 'text-caption text-papel' : 'sr-only'}>
        {notice}
      </p>

      {queue.length === 0 ? (
        <section className="space-y-4 border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">{t('emptyBody')}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              {t('searchAlbumsCta')}
            </Link>
            <Link
              href="/?aba=descobrir"
              className="inline-flex min-h-11 items-center text-body font-semibold text-papel underline-offset-4 hover:underline"
            >
              {t('suggestionsCta')}
            </Link>
          </div>
        </section>
      ) : (
        <section className="space-y-5 border-t border-linha pt-5">
          {filterChips.length > 0 ? (
            <div role="group" aria-label={t('filtersAria')} className="flex flex-wrap gap-2">
              {filterChips.map((chip) => {
                const pressed = chip === activeFilter;
                return (
                  <button
                    key={chip}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setFilter(chip)}
                    className={[
                      'inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-4 py-2 text-caption tabular-nums transition-colors',
                      pressed
                        ? 'border-papel bg-papel/15 font-semibold text-papel'
                        : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                    ].join(' ')}
                  >
                    {filterLabel(chip)}
                  </button>
                );
              })}
            </div>
          ) : null}

          <ul
            aria-label={t('listAria')}
            className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]"
          >
            {shown.map((item) => {
              const recommender = item.recommendedBy;
              const duration = formatAlbumDuration(item.durationSeconds);
              const label = recommender
                ? t('coverAriaRecommended', {
                    title: item.album.title,
                    artist: item.album.artist,
                    name: displayName(recommender),
                  })
                : t('coverAria', { title: item.album.title, artist: item.album.artist });

              return (
                <li key={item.albumId} className="min-w-0">
                  <button
                    type="button"
                    data-album-id={item.albumId}
                    aria-haspopup="dialog"
                    aria-label={label}
                    onClick={() => openPanel(item)}
                    className="group block min-h-11 w-full min-w-0 cursor-pointer rounded-cover text-left"
                  >
                    <span className="relative block">
                      <Cover
                        src={item.album.coverUrl}
                        alt=""
                        size="full"
                        seed={`${item.album.artist}-${item.album.title}`}
                        className="transition-opacity group-hover:opacity-90"
                      />
                      {recommender ? (
                        <Avatar
                          decorative
                          size="sm"
                          name={displayName(recommender)}
                          src={recommender.avatarUrl}
                          color={recommender.avatarColor}
                          className="absolute bottom-1.5 right-1.5 ring-2 ring-vinil"
                        />
                      ) : null}
                    </span>
                    <span className="mt-2 block min-w-0 space-y-0.5">
                      <span className="display-condensed line-clamp-2 block text-sub text-papel group-hover:text-agulha">
                        {item.album.title}
                      </span>
                      <span className="block truncate text-caption text-encarte">
                        {item.album.artist}
                      </span>
                      {duration ? (
                        <span className="block text-caption tabular-nums text-encarte">
                          {duration}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {sheetItem ? (
        <>
          <QueueAlbumSheet
            item={sheetItem}
            open={active?.mode === 'panel'}
            removing={isRemoving}
            error={error}
            onClose={closeSheets}
            onRate={startRating}
            onRemove={() => handleRemove(sheetItem)}
          />
          <RatingSheet
            key={sheetItem.albumId}
            open={active?.mode === 'rate'}
            onClose={closeSheets}
            title={t('rateSheetTitle', { title: sheetItem.album.title })}
            description={t('rateSheetDescription', { artist: sheetItem.album.artist })}
            albumId={sheetItem.album.id}
            albumTitle={sheetItem.album.title}
            initialReview={null}
            onPublished={() =>
              leaveQueue(sheetItem, t('noticeRated', { title: sheetItem.album.title }))
            }
          />
        </>
      ) : null}
    </div>
  );
}
