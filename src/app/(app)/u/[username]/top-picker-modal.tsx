'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Cover } from '@/components/ui/cover';
import { Sheet } from '@/components/ui/sheet';
import { listPinnableTopAlbumsAction, pinTopAlbumAction } from '@/lib/actions/top-albums';
import { listPinnableTopTracksAction, pinTopTrackAction } from '@/lib/actions/top-tracks';
import { formatScore } from '@/lib/domain/score';
import type { TopAlbumsSize } from '@/lib/domain/top-albums';
import {
  filterPinnableAlbums,
  filterPinnableTracks,
  TOP_PICKER_RENDER_LIMIT,
  type PinnableAlbumOption,
  type PinnableTrackOption,
} from '@/lib/domain/top-picker';
import { useTranslations } from '@/lib/i18n/client';

interface TopPickerModalLayoutProps<T> {
  open: boolean;
  onClose: () => void;
  testId: string;
  title: string;
  description: string;
  searchLabel: string;
  searchPlaceholder: string;
  emptyText: string;
  noMatchText: (query: string) => string;
  rateFirstHref: (trimmedQuery: string) => string;
  pinnedIds: readonly string[];
  loadItems: () => Promise<{ ok: true; items: T[] } | { ok: false; error: string }>;
  filterItems: (items: readonly T[], query: string) => T[];
  pinItem: (id: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  getId: (item: T) => string;
  getTitle: (item: T) => string;
  getSubtitle: (item: T) => string;
  getCoverUrl: (item: T) => string | null;
  getCoverSeed: (item: T) => string;
  getScore: (item: T) => number;
  onPinned: () => void;
}

type TopPickerModalBodyProps<T> = Omit<
  TopPickerModalLayoutProps<T>,
  'open' | 'title' | 'description'
>;

function TopPickerModalBody<T>({
  onClose,
  testId,
  searchLabel,
  searchPlaceholder,
  emptyText,
  noMatchText,
  rateFirstHref,
  pinnedIds,
  loadItems,
  filterItems,
  pinItem,
  getId,
  getTitle,
  getSubtitle,
  getCoverUrl,
  getCoverSeed,
  getScore,
  onPinned,
}: TopPickerModalBodyProps<T>) {
  const t = useTranslations('profile');
  const searchInputId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const rafId = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    loadItems()
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setItems(result.items);
        } else {
          setItems([]);
          setLoadError(result.error);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setLoadError(t('errTopPickerLoadFailed'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [loadItems, t]);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const filtered = useMemo(() => filterItems(items, query), [filterItems, items, query]);
  const shownItems = useMemo(() => filtered.slice(0, TOP_PICKER_RENDER_LIMIT), [filtered]);
  const trimmedQuery = query.trim();

  async function handlePin(id: string) {
    if (pendingId !== null) {
      return;
    }

    setPinError(null);
    setPendingId(id);

    try {
      const result = await pinItem(id);
      if (!result.ok) {
        setPinError(result.error);
        return;
      }
      onPinned();
      onClose();
    } catch {
      setPinError(t('errTopPickerLoadFailed'));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div data-testid={testId} className="space-y-3">
      {loading || items.length > 0 ? (
        <div>
          <label htmlFor={searchInputId} className="sr-only">
            {searchLabel}
          </label>
          <input
            ref={searchInputRef}
            id={searchInputId}
            data-testid="top-picker-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            autoComplete="off"
            className="min-h-11 w-full rounded-control border border-borda-controle bg-vinil px-3 text-body text-papel placeholder:text-encarte/70 focus:border-papel focus:outline-none"
          />
        </div>
      ) : null}

      {pinError ? (
        <p role="alert" className="text-caption text-atrito">
          {pinError}
        </p>
      ) : null}

      {loading ? (
        <p className="py-6 text-center text-caption text-encarte">{t('topPickerLoading')}</p>
      ) : loadError ? (
        <p role="alert" className="py-4 text-caption text-atrito">
          {loadError}
        </p>
      ) : items.length === 0 ? (
        <div className="space-y-2 py-4 text-center">
          <p className="text-body text-encarte">{emptyText}</p>
          <Link
            href={rateFirstHref('')}
            className="inline-flex min-h-11 items-center font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
          >
            {t('topPickerRateFirstCta')}
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="space-y-2 py-4 text-center">
          <p className="text-body text-encarte">{noMatchText(trimmedQuery)}</p>
          <Link
            href={rateFirstHref(trimmedQuery)}
            className="inline-flex min-h-11 items-center font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
          >
            {t('topPickerRateFirstCta')}
          </Link>
        </div>
      ) : (
        <>
          <ul data-testid="top-picker-list" className="space-y-1.5">
            {shownItems.map((item) => {
              const id = getId(item);
              const itemTitle = getTitle(item);
              const subtitle = getSubtitle(item);
              const isPinned = pinnedSet.has(id);
              const isPinningThis = pendingId === id;
              const formattedScore = formatScore(getScore(item));

              return (
                <li key={id}>
                  {isPinned ? (
                    <button
                      type="button"
                      disabled
                      data-testid={`top-picker-item-${id}`}
                      className="flex min-h-11 w-full cursor-not-allowed items-center gap-3 rounded-control border border-linha bg-vinil/30 px-3 py-2 text-left opacity-60"
                    >
                      <Cover src={getCoverUrl(item)} alt="" size="xs" seed={getCoverSeed(item)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-semibold text-papel">{itemTitle}</p>
                        <p className="truncate text-caption text-encarte">{subtitle}</p>
                      </div>
                      <span className="display-condensed shrink-0 text-body font-bold tabular-nums text-agulha">
                        {formattedScore}
                      </span>
                      <span className="shrink-0 rounded-pill border border-linha bg-capa px-2.5 py-0.5 text-caption font-semibold text-encarte">
                        {t('topPickerAlreadyPinned')}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={pendingId !== null}
                      aria-busy={isPinningThis || undefined}
                      data-testid={`top-picker-item-${id}`}
                      onClick={() => handlePin(id)}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-control border border-linha bg-vinil/50 px-3 py-2 text-left transition-colors hover:border-agulha hover:bg-vinil disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Cover src={getCoverUrl(item)} alt="" size="xs" seed={getCoverSeed(item)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-semibold text-papel">{itemTitle}</p>
                        <p className="truncate text-caption text-encarte">{subtitle}</p>
                      </div>
                      {isPinningThis ? (
                        <span className="shrink-0 text-caption font-semibold text-agulha">
                          {t('topPickerPinning')}
                        </span>
                      ) : (
                        <span className="display-condensed shrink-0 text-body font-bold tabular-nums text-agulha">
                          {formattedScore}
                        </span>
                      )}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {filtered.length > TOP_PICKER_RENDER_LIMIT ? (
            <p className="text-caption text-encarte">
              {t('topPickerShowingCount', {
                shown: shownItems.length,
                total: filtered.length,
              })}
            </p>
          ) : null}

          <p className="flex flex-wrap items-center gap-x-1.5 pt-1 text-caption text-encarte">
            <span>{t('topPickerNotFoundPrefix')}</span>
            <Link
              href={rateFirstHref(trimmedQuery)}
              className="inline-flex min-h-11 items-center font-semibold text-papel underline decoration-linha underline-offset-4 transition-colors hover:text-agulha hover:decoration-agulha"
            >
              {t('topPickerRateFirstCta')}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}

function TopPickerModalLayout<T>({
  open,
  onClose,
  title,
  description,
  ...bodyProps
}: TopPickerModalLayoutProps<T>) {
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description} variant="modal">
      {open ? <TopPickerModalBody onClose={onClose} {...bodyProps} /> : null}
    </Sheet>
  );
}

interface TopAlbumPickerModalProps {
  open: boolean;
  onClose: () => void;
  size: TopAlbumsSize;
  pinnedAlbumIds: readonly string[];
  onPinned: () => void;
}

export function TopAlbumPickerModal({
  open,
  onClose,
  size,
  pinnedAlbumIds,
  onPinned,
}: TopAlbumPickerModalProps) {
  const t = useTranslations('profile');

  return (
    <TopPickerModalLayout<PinnableAlbumOption>
      open={open}
      onClose={onClose}
      testId="top-album-picker-modal"
      title={t('topAlbumPickerTitle', { size })}
      description={t('topAlbumPickerDescription')}
      searchLabel={t('topAlbumPickerSearchLabel')}
      searchPlaceholder={t('topAlbumPickerSearchPlaceholder')}
      emptyText={t('topPickerAlbumsEmpty')}
      noMatchText={(query) => t('topPickerAlbumsNoMatch', { query })}
      rateFirstHref={(trimmedQuery) =>
        trimmedQuery ? `/buscar?q=${encodeURIComponent(trimmedQuery)}` : '/buscar'
      }
      pinnedIds={pinnedAlbumIds}
      loadItems={listPinnableTopAlbumsAction}
      filterItems={filterPinnableAlbums}
      pinItem={pinTopAlbumAction}
      getId={(item) => item.albumId}
      getTitle={(item) => item.title}
      getSubtitle={(item) => item.artist}
      getCoverUrl={(item) => item.coverUrl}
      getCoverSeed={(item) => `${item.artist}-${item.title}`}
      getScore={(item) => item.score}
      onPinned={onPinned}
    />
  );
}

interface TopTrackPickerModalProps {
  open: boolean;
  onClose: () => void;
  pinnedTrackIds: readonly string[];
  onPinned: () => void;
}

export function TopTrackPickerModal({
  open,
  onClose,
  pinnedTrackIds,
  onPinned,
}: TopTrackPickerModalProps) {
  const t = useTranslations('profile');

  return (
    <TopPickerModalLayout<PinnableTrackOption>
      open={open}
      onClose={onClose}
      testId="top-track-picker-modal"
      title={t('topTrackPickerTitle')}
      description={t('topTrackPickerDescription')}
      searchLabel={t('topTrackPickerSearchLabel')}
      searchPlaceholder={t('topTrackPickerSearchPlaceholder')}
      emptyText={t('topPickerTracksEmpty')}
      noMatchText={(query) => t('topPickerTracksNoMatch', { query })}
      rateFirstHref={(trimmedQuery) =>
        trimmedQuery
          ? `/buscar?tipo=musicas&q=${encodeURIComponent(trimmedQuery)}`
          : '/buscar?tipo=musicas'
      }
      pinnedIds={pinnedTrackIds}
      loadItems={listPinnableTopTracksAction}
      filterItems={filterPinnableTracks}
      pinItem={pinTopTrackAction}
      getId={(item) => item.trackId}
      getTitle={(item) => item.title}
      getSubtitle={(item) => `${item.artist} · ${item.albumTitle}`}
      getCoverUrl={(item) => item.coverUrl}
      getCoverSeed={(item) => `${item.artist}-${item.albumTitle}`}
      getScore={(item) => item.score}
      onPinned={onPinned}
    />
  );
}
