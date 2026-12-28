'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { resolveGroupCover, type GroupCoverCandidates } from '@/lib/domain/groups-list';
import { coverSrcSet } from '@/lib/ui/cover-image';

interface GroupCardHeroProps {
  groupName: string;
  href: string;
  coverCandidates: GroupCoverCandidates;
  /** Full-width single-group layout keeps the ~96px cover height on desktop too. */
  singleCard?: boolean;
}

const FULL_WIDTH_SIZES = '(min-width: 640px) 332px, calc(100vw - 40px)';
const FULL_WIDTH_SINGLE_SIZES = '(min-width: 768px) 680px, calc(100vw - 40px)';
const HALF_WIDTH_SIZES = '(min-width: 640px) 166px, calc(50vw - 20px)';
const HALF_WIDTH_SINGLE_SIZES = '(min-width: 768px) 340px, calc(50vw - 20px)';

/**
 * Top cover strip of a group card with automatic fallback on image load errors:
 * open round cover (full opacity) -> last revealed cover (dimmed) -> 2x2 mosaic (dimmed) -> plain Capa surface.
 *
 * Uses CSS Grid layering without `position: relative` on the wrapper so the `<Link>`'s
 * stretched `::after` overlay covers the entire parent `<article className="relative">`.
 */
export function GroupCardHero({
  groupName,
  href,
  coverCandidates,
  singleCard = false,
}: GroupCardHeroProps) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

  const handleImageError = useCallback((url: string) => {
    setFailedUrls((prev) => (prev.includes(url) ? prev : [...prev, url]));
  }, []);

  const resolved = useMemo(
    () => resolveGroupCover(coverCandidates, new Set(failedUrls)),
    [coverCandidates, failedUrls],
  );

  const heightClass = singleCard ? 'h-24' : 'h-24 sm:h-20';
  const fullSizes = singleCard ? FULL_WIDTH_SINGLE_SIZES : FULL_WIDTH_SIZES;
  const halfSizes = singleCard ? HALF_WIDTH_SINGLE_SIZES : HALF_WIDTH_SIZES;
  const titleLink = (
    <h2 className="display-condensed line-clamp-2 text-sub text-papel">
      <Link
        href={href}
        className="after:absolute after:inset-0 after:z-10 after:rounded-control after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-agulha"
      >
        {groupName}
      </Link>
    </h2>
  );

  if (resolved.kind === 'plain') {
    return (
      <div
        data-testid="group-card-hero"
        data-cover-kind="plain"
        className={[
          'flex items-end rounded-t-[9px] border-b border-linha bg-capa px-4 pb-3 pt-4',
          singleCard ? 'min-h-16' : 'min-h-16 sm:h-20',
        ].join(' ')}
      >
        {titleLink}
      </div>
    );
  }

  return (
    <div data-testid="group-card-hero" data-cover-kind={resolved.kind} className="grid">
      <div
        aria-hidden="true"
        className={`relative col-start-1 row-start-1 ${heightClass} overflow-hidden rounded-t-[9px] bg-capa`}
      >
        {resolved.kind === 'mosaic' ? (
          <MosaicCover
            urls={resolved.urls}
            fullSizes={fullSizes}
            halfSizes={halfSizes}
            onImageError={handleImageError}
          />
        ) : (
          <HeroImg
            url={resolved.url}
            sizes={fullSizes}
            onImageError={handleImageError}
            className={[
              'block h-full w-full object-cover',
              resolved.dimmed ? 'opacity-50' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-vinil/95 via-vinil/60 to-vinil/15" />
      </div>

      <div className="col-start-1 row-start-1 z-10 flex items-end px-4 pb-2.5 pt-4">
        {titleLink}
      </div>
    </div>
  );
}

function HeroImg({
  url,
  sizes,
  onImageError,
  className,
}: {
  url: string;
  sizes: string;
  onImageError: (url: string) => void;
  className: string;
}) {
  const srcSet = coverSrcSet(url);

  return (
    <img
      sizes={srcSet ? sizes : undefined}
      srcSet={srcSet}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => onImageError(url)}
      className={className}
    />
  );
}

function MosaicCover({
  urls,
  fullSizes,
  halfSizes,
  onImageError,
}: {
  urls: readonly string[];
  fullSizes: string;
  halfSizes: string;
  onImageError: (url: string) => void;
}) {
  if (urls.length === 1) {
    const url = urls[0]!;
    return (
      <HeroImg
        url={url}
        sizes={fullSizes}
        onImageError={onImageError}
        className="block h-full w-full object-cover opacity-50"
      />
    );
  }

  if (urls.length === 2) {
    return (
      <div className="grid h-full w-full grid-cols-2 gap-px bg-vinil">
        {urls.map((url) => (
          <HeroImg
            key={url}
            url={url}
            sizes={halfSizes}
            onImageError={onImageError}
            className="block h-full w-full object-cover opacity-50"
          />
        ))}
      </div>
    );
  }

  if (urls.length === 3) {
    return (
      <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-px bg-vinil">
        {urls.map((url, index) => (
          <HeroImg
            key={url}
            url={url}
            sizes={halfSizes}
            onImageError={onImageError}
            className={[
              'block h-full w-full object-cover opacity-50',
              index === 0 ? 'row-span-2' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-px bg-vinil">
      {urls.slice(0, 4).map((url) => (
        <HeroImg
          key={url}
          url={url}
          sizes={halfSizes}
          onImageError={onImageError}
          className="block h-full w-full object-cover opacity-50"
        />
      ))}
    </div>
  );
}
