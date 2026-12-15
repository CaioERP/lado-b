'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import type { MatchRecommendationItem } from '@/lib/data/retention';
import { formatRecommendationLines } from '@/lib/domain/retention';
import { useLocale, useTranslations } from '@/lib/i18n/client';

export interface RecommendationsSectionProps {
  items: MatchRecommendationItem[];
  variant: 'home' | 'queue';
}

export function RecommendationsSectionClient({ items, variant }: RecommendationsSectionProps) {
  const locale = useLocale();
  const t = useTranslations('retrospective');
  const router = useRouter();
  const [queuedIds, setQueuedIds] = useState<Record<string, boolean>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAddToQueue(item: MatchRecommendationItem) {
    setError(null);
    setNotice(null);
    setPendingId(item.albumId);

    startTransition(async () => {
      const result = await toggleListenQueueAction(item.albumId, true, item.recommender.id);
      setPendingId(null);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setQueuedIds((prev) => ({ ...prev, [item.albumId]: true }));
      setNotice(t('recsAddedNotice', { title: item.albumTitle }));
      router.refresh();
    });
  }

  if (items.length === 0) {
    if (variant === 'home') {
      return null;
    }

    return (
      <section
        id="recomendados"
        aria-labelledby="recommendations-heading"
        className="space-y-3 border-t border-linha pt-6"
      >
        <h2 id="recommendations-heading" className="text-sub font-semibold text-papel">
          {t('recsHeading')}
        </h2>
        <p className="max-w-[58ch] text-body text-encarte">{t('recsEmpty')}</p>
      </section>
    );
  }

  return (
    <section
      id="recomendados"
      aria-labelledby="recommendations-heading"
      className={variant === 'queue' ? 'space-y-3 border-t border-linha pt-6' : 'space-y-3'}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="recommendations-heading" className="text-sub font-semibold text-papel">
          {t('recsHeading')}
        </h2>
        {variant === 'home' ? (
          <Link
            href="/fila#recomendados"
            className="inline-flex min-h-11 items-center text-caption font-semibold text-contraponto transition-colors hover:text-contraponto/80"
          >
            {t('recsSeeMore')}
          </Link>
        ) : null}
      </div>

      {notice ? (
        <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
          {notice}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <List aria-label={t('recsListAria')}>
        {items.map((item) => {
          const isQueued = Boolean(queuedIds[item.albumId]);
          const isThisPending = isPending && pendingId === item.albumId;
          const { whoLine, scoreLine } = formatRecommendationLines(
            item.recommender.displayName,
            item.matchScore,
            item.recommenderScore,
            locale,
          );

          return (
            <li
              key={item.albumId}
              className="flex flex-wrap items-center justify-between gap-3 py-3.5"
            >
              <Link
                href={`/album/${item.albumId}`}
                className="group flex min-h-11 min-w-0 flex-1 items-start gap-3 rounded-control py-0.5 transition-colors hover:text-agulha"
              >
                <Cover
                  src={item.albumCoverUrl}
                  alt=""
                  size="sm"
                  seed={`${item.albumArtist}-${item.albumTitle}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                    {item.albumTitle}
                  </p>
                  <p className="truncate text-caption text-encarte">{item.albumArtist}</p>
                  <p className="mt-0.5 text-caption font-semibold tabular-nums text-contraponto">
                    {whoLine}
                  </p>
                  <p className="text-caption tabular-nums text-papel/85">{scoreLine}</p>
                </div>
              </Link>

              <Button
                type="button"
                variant="secondary"
                disabled={isQueued || (isPending && !isThisPending)}
                loading={isThisPending}
                onClick={() => handleAddToQueue(item)}
                aria-label={
                  isQueued
                    ? t('recsAlreadyQueuedAria', { title: item.albumTitle })
                    : t('recsWantToListenAria', { title: item.albumTitle })
                }
                className="shrink-0"
              >
                {isQueued ? t('recsInQueue') : t('recsWantToListen')}
              </Button>
            </li>
          );
        })}
      </List>
    </section>
  );
}
