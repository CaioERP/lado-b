'use client';

import { Cover } from '@/components/ui/cover';
import type { RankedDiscoveryItem } from '@/lib/domain/discovery';
import type { DiscoveryShelf as DiscoveryShelfData } from '@/lib/domain/discovery-shelves';
import { useTranslations } from '@/lib/i18n/client';

function PlusIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M8 3.25V12.75M3.25 8H12.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface ShelfGridProps {
  items: readonly RankedDiscoveryItem[];
  onSelect: (item: RankedDiscoveryItem) => void;
  onQueue: (item: RankedDiscoveryItem) => void;
}

function ShelfGrid({ items, onSelect, onQueue }: ShelfGridProps) {
  const t = useTranslations('discover');

  return (
    <ul className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-4 md:gap-x-4">
      {items.map((item) => {
        const c = item.candidate;
        return (
          <li
            key={c.deezerAlbumId}
            data-testid="discovery-item"
            data-deezer-album-id={c.deezerAlbumId}
            className="min-w-0"
          >
            <div className="relative">
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => onSelect(item)}
                className="group block w-full cursor-pointer rounded-cover text-left"
              >
                <Cover
                  src={c.coverUrl}
                  alt=""
                  size="full"
                  sizes="(min-width: 768px) 160px, calc(33vw - 21px)"
                  seed={`${c.artistName}-${c.title}`}
                  className="transition-opacity group-hover:opacity-90"
                />
              </button>

              {item.wildcard ? (
                <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-pill border border-contraponto/50 bg-vinil/90 px-2 py-0.5 text-[0.6875rem] font-semibold leading-tight text-contraponto">
                  {t('wildcardBadge')}
                </span>
              ) : null}

              <button
                type="button"
                data-queue-add-id={c.deezerAlbumId}
                aria-label={t('addToQueueAria', { title: c.title })}
                onClick={() => onQueue(item)}
                className="group/plus absolute bottom-0 right-0 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-pill text-papel"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-borda-controle bg-vinil/90 transition-colors group-hover/plus:border-papel group-hover/plus:bg-capa group-hover/plus:text-agulha">
                  <PlusIcon />
                </span>
              </button>
            </div>

            <button
              type="button"
              data-shelf-focus-id={c.deezerAlbumId}
              onClick={() => onSelect(item)}
              className="group mt-2 block w-full min-w-0 cursor-pointer rounded-control text-left"
            >
              <span className="line-clamp-2 block text-caption font-semibold leading-snug text-papel transition-colors group-hover:text-agulha">
                {c.title}
              </span>
              <span className="mt-0.5 block truncate text-caption text-encarte">
                {c.artistName}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface DiscoveryShelfSectionProps {
  shelf: DiscoveryShelfData;
  onSelect: (item: RankedDiscoveryItem) => void;
  onQueue: (item: RankedDiscoveryItem) => void;
}

export function DiscoveryShelfSection({ shelf, onSelect, onQueue }: DiscoveryShelfSectionProps) {
  const t = useTranslations('discover');
  const headingId = `discovery-shelf-${shelf.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  return (
    <section aria-labelledby={headingId} className="space-y-3 border-t border-linha pt-5">
      <h2 id={headingId} className="text-sub font-semibold text-papel">
        {shelf.kind === 'seed' ? (
          <>
            {shelf.loved ? t('shelfLovedPrefix') : t('shelfLikedPrefix')}{' '}
            <span className="text-agulha">{shelf.seedAlbumTitle}</span>
          </>
        ) : (
          <>
            <span className="text-contraponto">{shelf.friendDisplayName}</span>{' '}
            {t('shelfFriendRecommends')}
          </>
        )}
      </h2>

      <ShelfGrid items={shelf.items} onSelect={onSelect} onQueue={onQueue} />
    </section>
  );
}

interface DiscoveryMoreSectionProps {
  items: readonly RankedDiscoveryItem[];
  onSelect: (item: RankedDiscoveryItem) => void;
  onQueue: (item: RankedDiscoveryItem) => void;
}

export function DiscoveryMoreSection({ items, onSelect, onQueue }: DiscoveryMoreSectionProps) {
  const t = useTranslations('discover');

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="discovery-shelf-more"
      className="space-y-3 border-t border-linha pt-5"
    >
      <h2 id="discovery-shelf-more" className="text-sub font-semibold text-papel">
        {t('shelfMoreHeading')}
      </h2>

      <ShelfGrid items={items} onSelect={onSelect} onQueue={onQueue} />
    </section>
  );
}
