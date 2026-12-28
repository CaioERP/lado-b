'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { ArtistCatalogAutoRefresh } from '@/components/artist/artist-catalog-auto-refresh';
import { Cover } from '@/components/ui/cover';
import {
  filterAndSortArtistDiscography,
  getArtistDiscographyCounts,
  getVisibleArtistKindChips,
  resolveInitialArtistKind,
  type ArtistAlbumKind,
  type ArtistDiscographyItem,
  type ArtistDiscographySort,
} from '@/lib/domain/artist';
import { formatScore, formatScoreAriaLabel } from '@/lib/domain/score';
import { useLocale, useTranslations } from '@/lib/i18n/client';

const DISCOGRAPHY_INITIAL_COUNT = 12;

interface ArtistDiscographyProps {
  artistName: string;
  albums: readonly ArtistDiscographyItem[];
  hasCatalogTypes: boolean;
  isCatalogPending: boolean;
  deezerAlbumsFailed: boolean;
}

export function ArtistDiscography({
  artistName,
  albums,
  hasCatalogTypes,
  isCatalogPending,
  deezerAlbumsFailed,
}: ArtistDiscographyProps) {
  const t = useTranslations('artist');
  const locale = useLocale();
  const sortSelectId = useId();
  const firstRevealedLinkRef = useRef<HTMLAnchorElement>(null);

  const counts = getArtistDiscographyCounts(albums);
  const visibleChips = getVisibleArtistKindChips(counts);
  const initialKind = resolveInitialArtistKind(counts);

  // Null until the viewer picks a chip, so the default follows the real types once they arrive.
  const [selectedKind, setSelectedKind] = useState<ArtistAlbumKind | null>(null);
  const [sort, setSort] = useState<ArtistDiscographySort>('newest');
  const [showAll, setShowAll] = useState(false);

  const activeKind = selectedKind && counts[selectedKind] > 0 ? selectedKind : initialKind;
  const displayed = filterAndSortArtistDiscography(albums, {
    kind: activeKind,
    sort,
    hasCatalogTypes,
  });

  const visibleItems = showAll ? displayed : displayed.slice(0, DISCOGRAPHY_INITIAL_COUNT);
  const remainingCount = displayed.length - DISCOGRAPHY_INITIAL_COUNT;

  function chipLabel(kind: ArtistAlbumKind): string {
    switch (kind) {
      case 'studio':
        return `${t('kindStudio')} (${counts.studio})`;
      case 'live':
        return `${t('kindLive')} (${counts.live})`;
      case 'compilation':
        return `${t('kindCompilation')} (${counts.compilation})`;
      case 'other':
        return `${t('kindOther')} (${counts.other})`;
    }
  }

  function handleSelectKind(kind: ArtistAlbumKind) {
    setSelectedKind(kind);
    setShowAll(false);
  }

  function handleChangeSort(nextSort: ArtistDiscographySort) {
    setSort(nextSort);
    setShowAll(false);
  }

  function handleShowMore() {
    setShowAll(true);
    window.requestAnimationFrame(() => {
      firstRevealedLinkRef.current?.focus();
    });
  }

  return (
    <section
      aria-labelledby="artist-discography-heading"
      data-testid="artist-discography"
      className="space-y-4 border-t border-linha pt-6"
    >
      <div className="space-y-1">
        <h2 id="artist-discography-heading" className="text-sub font-semibold text-papel">
          {t('discographyHeading')}
        </h2>
        <ArtistCatalogAutoRefresh isPending={isCatalogPending} />
      </div>

      {deezerAlbumsFailed ? (
        <p role="status" className="max-w-[60ch] text-body text-encarte">
          {t('discographyUnavailable')}
        </p>
      ) : null}

      {albums.length === 0 ? (
        !deezerAlbumsFailed ? (
          <p className="max-w-[60ch] text-body text-encarte">{t('discographyEmpty')}</p>
        ) : null
      ) : (
        <>
          {hasCatalogTypes ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {visibleChips.length > 1 ? (
                <div
                  role="group"
                  aria-label={t('discographyFiltersAria')}
                  className="flex flex-wrap gap-2"
                >
                  {visibleChips.map((chip) => {
                    const pressed = chip === activeKind;
                    return (
                      <button
                        key={chip}
                        type="button"
                        aria-pressed={pressed}
                        onClick={() => handleSelectKind(chip)}
                        className={[
                          'inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-4 py-2 text-caption tabular-nums transition-colors',
                          pressed
                            ? 'border-papel bg-papel/15 font-semibold text-papel'
                            : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                        ].join(' ')}
                      >
                        {chipLabel(chip)}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="ml-auto shrink-0">
                <label htmlFor={sortSelectId} className="sr-only">
                  {t('discographySortLabel')}
                </label>
                <select
                  id={sortSelectId}
                  value={sort}
                  onChange={(event) =>
                    handleChangeSort(event.target.value as ArtistDiscographySort)
                  }
                  className="min-h-11 cursor-pointer rounded-control border border-borda-controle bg-vinil px-3 py-2 text-caption font-semibold text-papel transition-colors hover:border-encarte"
                >
                  <option value="newest">{t('sortNewest')}</option>
                  <option value="oldest">{t('sortOldest')}</option>
                  <option value="popular">{t('sortPopular')}</option>
                </select>
              </div>
            </div>
          ) : null}

          <ul
            aria-label={t('discographyListAria', { artist: artistName })}
            className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4"
          >
            {visibleItems.map((album, index) => {
              const href = album.localAlbumId
                ? `/album/${album.localAlbumId}`
                : `/album/deezer/${album.deezerId}`;

              return (
                <li key={album.localAlbumId ?? `dz-${album.deezerId}`} className="min-w-0">
                  <Link
                    ref={index === DISCOGRAPHY_INITIAL_COUNT ? firstRevealedLinkRef : undefined}
                    href={href}
                    className="group block min-h-11 min-w-0 rounded-cover"
                  >
                    <span className="relative block">
                      <Cover
                        src={album.coverUrl}
                        alt=""
                        size="full"
                        sizes="(min-width: 1024px) 160px, (min-width: 640px) 216px, calc(50vw - 28px)"
                        seed={`${artistName}-${album.title}`}
                        className="transition-opacity group-hover:opacity-90"
                      />
                      {album.viewerScore !== null ? (
                        <span className="display-condensed absolute bottom-1.5 right-1.5 rounded-cover bg-agulha px-1.5 py-0.5 text-caption text-vinil">
                          <span className="sr-only">
                            {formatScoreAriaLabel(album.viewerScore, locale)}
                          </span>
                          <span aria-hidden="true">{formatScore(album.viewerScore)}</span>
                        </span>
                      ) : null}
                    </span>

                    <span className="mt-2 block min-w-0 space-y-0.5">
                      <span className="display-condensed line-clamp-2 block text-sub text-papel group-hover:text-agulha">
                        {album.title}
                      </span>
                      {album.year !== null ? (
                        <span className="block text-caption tabular-nums text-encarte">
                          {album.year}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {!showAll && remainingCount > 0 ? (
            <div>
              <button
                type="button"
                onClick={handleShowMore}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
              >
                {t('discographyShowMore', { count: remainingCount })}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
