'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Cover } from '@/components/ui/cover';
import { Sheet } from '@/components/ui/sheet';
import { formatScore } from '@/lib/domain/score';
import { formatPolemicaSpread, pickPolemicaOutlier, type PolemicaData } from '@/lib/domain/social';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface PolemicaBlockProps {
  polemica: PolemicaData;
  groupId: string;
  variant: 'group' | 'round' | 'badge';
}

export function PolemicaBlock({ polemica, groupId, variant }: PolemicaBlockProps) {
  const locale = useLocale();
  const t = useTranslations('social');
  const [sheetOpen, setSheetOpen] = useState(false);

  const spreadText = formatPolemicaSpread(polemica.minScore, polemica.maxScore, locale);
  const capitalizedSpread = spreadText.charAt(0).toUpperCase() + spreadText.slice(1);
  const minScoreLabel = formatScore(polemica.minScore);
  const maxScoreLabel = formatScore(polemica.maxScore);
  const heading = variant === 'group' ? t('polemicaGroupHeading') : t('polemicaRoundHeading');
  const albumHref = `/album/${polemica.albumId}?grupo=${groupId}`;

  const raterDetail = (
    <p className="text-caption tabular-nums text-encarte">
      <Link
        href={`/u/${polemica.minRater.username}`}
        className="font-semibold text-atrito hover:underline"
      >
        {polemica.minRater.displayName}
      </Link>{' '}
      {t('polemicaGavePrefix', { minScore: minScoreLabel })}{' '}
      <Link
        href={`/u/${polemica.maxRater.username}`}
        className="font-semibold text-papel hover:text-agulha"
      >
        {polemica.maxRater.displayName}
      </Link>{' '}
      {t('polemicaGaveSuffix', { maxScore: maxScoreLabel })}
    </p>
  );

  if (variant === 'badge') {
    const outlier = pickPolemicaOutlier(polemica);
    return (
      <>
        <button
          type="button"
          data-testid="round-polemica"
          aria-haspopup="dialog"
          aria-label={t('polemicaBadgeDetailsAria', { name: outlier.displayName })}
          onClick={() => setSheetOpen(true)}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-atrito/45 bg-vinil px-3 py-1.5 text-caption font-semibold leading-none text-atrito transition-colors hover:border-atrito hover:bg-atrito/10"
        >
          {t('polemicaBadgeNamed', { name: outlier.displayName })}
        </button>

        <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={heading}>
          <div
            data-testid="round-polemica-detail"
            className="space-y-2 border-l-2 border-atrito pl-4 py-1"
          >
            <p className="text-body font-semibold tabular-nums text-papel">{capitalizedSpread}</p>
            {raterDetail}
          </div>
        </Sheet>
      </>
    );
  }

  return (
    <section
      aria-label={heading}
      data-testid={variant === 'group' ? 'group-polemica' : 'round-polemica'}
      className="border-l-2 border-atrito pl-4 py-1"
    >
      <p className="text-caption font-semibold text-atrito">{heading}</p>

      {variant === 'group' ? (
        <div className="mt-2 flex items-start gap-3.5">
          <Link href={albumHref} className="shrink-0">
            <Cover
              src={polemica.albumCoverUrl}
              alt={t('coverAlt', { title: polemica.albumTitle })}
              size="sm"
              seed={`${polemica.albumArtist}-${polemica.albumTitle}`}
            />
          </Link>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate text-body font-semibold text-papel">
              <Link href={albumHref} className="hover:text-agulha">
                {polemica.albumTitle}
              </Link>
            </p>
            <p className="text-caption tabular-nums text-papel/90">{capitalizedSpread}</p>
            {raterDetail}
          </div>
        </div>
      ) : (
        <div className="mt-1 space-y-1">
          <p className="text-body font-semibold tabular-nums text-papel">{capitalizedSpread}</p>
          {raterDetail}
        </div>
      )}
    </section>
  );
}
