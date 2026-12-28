'use client';

import Link from 'next/link';
import type { Ref } from 'react';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { formatFriendDiscoveryReason, type RankedDiscoveryItem } from '@/lib/domain/discovery';
import { formatScore } from '@/lib/domain/score';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface DiscoveryFeatureProps {
  item: RankedDiscoveryItem;
  disabled?: boolean;
  onQueue: (item: RankedDiscoveryItem) => void;
  onKnown: (item: RankedDiscoveryItem) => void;
  onDislike: (item: RankedDiscoveryItem) => void;
  sectionRef?: Ref<HTMLElement>;
  titleRef?: Ref<HTMLAnchorElement>;
}

export function DiscoveryFeature({
  item,
  disabled = false,
  onQueue,
  onKnown,
  onDislike,
  sectionRef,
  titleRef,
}: DiscoveryFeatureProps) {
  const locale = useLocale();
  const t = useTranslations('discover');
  const c = item.candidate;
  const albumHref = `/album/deezer/${c.deezerAlbumId}`;

  return (
    <section
      ref={sectionRef}
      aria-label={t('featureRegionAria')}
      data-testid="discovery-feature"
      data-deezer-album-id={c.deezerAlbumId}
      className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,16.25rem)_minmax(0,1fr)] md:items-center md:gap-6"
    >
      <Link
        href={albumHref}
        tabIndex={-1}
        aria-hidden="true"
        className="block w-full rounded-cover transition-opacity hover:opacity-90"
      >
        <Cover
          src={c.coverUrl}
          alt=""
          size="full"
          sizes="(min-width: 768px) 260px, calc(100vw - 40px)"
          seed={`${c.artistName}-${c.title}`}
        />
      </Link>

      <div className="min-w-0 space-y-4">
        <div className="space-y-1.5">
          {item.wildcard ? (
            <span className="inline-flex items-center rounded-pill border border-contraponto/50 bg-contraponto/15 px-2.5 py-0.5 text-caption font-semibold leading-snug text-contraponto">
              {t('wildcardBadge')}
            </span>
          ) : null}

          <h2 className="display-condensed text-title text-papel">
            <Link
              ref={titleRef}
              href={albumHref}
              className="rounded-control transition-colors hover:text-agulha"
            >
              {c.title}
            </Link>
          </h2>

          <p className="text-body text-encarte">
            {c.artistName}
            {c.year ? <span className="tabular-nums"> · {c.year}</span> : null}
          </p>

          {c.source === 'graph' ? (
            <p className="text-caption text-papel/90">
              {t('graphReasonPrefix')}{' '}
              <span className="font-semibold tabular-nums text-agulha">
                {formatScore(c.reason.seedScore)}
              </span>{' '}
              {t('graphReasonFor')} {c.reason.seedAlbumTitle}
              {c.reason.viaArtistName
                ? t('graphReasonVia', { artist: c.reason.viaArtistName })
                : ''}
            </p>
          ) : (
            <p className="text-caption font-semibold tabular-nums text-contraponto">
              {formatFriendDiscoveryReason(c.reason, locale)}
            </p>
          )}
        </div>

        <div className="space-y-2.5">
          <Button
            type="button"
            variant="primary"
            fullWidth
            disabled={disabled}
            onClick={() => onQueue(item)}
          >
            {t('featureQueueCta')}
          </Button>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() => onKnown(item)}
            >
              {t('featureKnownCta')}
            </Button>

            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              onClick={() => onDislike(item)}
            >
              {t('featureDislikeCta')}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
