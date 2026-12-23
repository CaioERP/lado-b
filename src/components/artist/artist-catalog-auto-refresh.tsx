'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useTranslations } from '@/lib/i18n/client';

const REFRESH_CHECKPOINTS_MS = [8_000, 20_000, 45_000] as const;

interface ArtistCatalogAutoRefreshProps {
  isPending: boolean;
}

/**
 * While the artist catalog is fetching in the background on a first visit, shows a discreet
 * status line and refreshes up to 3 times (at 8s, 20s, and 45s) when the tab is visible.
 */
export function ArtistCatalogAutoRefresh({ isPending }: ArtistCatalogAutoRefreshProps) {
  const t = useTranslations('artist');
  const router = useRouter();
  const [exhausted, setExhausted] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();
  const missedCheckpointRef = useRef<'none' | 'regular' | 'final'>('none');

  useEffect(() => {
    if (!isPending || exhausted) {
      return;
    }

    let cancelled = false;
    const timers: number[] = [];

    function triggerRefresh(isFinalAttempt: boolean) {
      if (document.visibilityState !== 'visible') {
        missedCheckpointRef.current = isFinalAttempt ? 'final' : 'regular';
        return;
      }

      missedCheckpointRef.current = 'none';

      startRefresh(() => {
        router.refresh();
      });

      if (isFinalAttempt) {
        const settleTimer = window.setTimeout(() => {
          if (!cancelled) {
            setExhausted(true);
          }
        }, 1500);
        timers.push(settleTimer);
      }
    }

    REFRESH_CHECKPOINTS_MS.forEach((delay, index) => {
      const isFinalAttempt = index === REFRESH_CHECKPOINTS_MS.length - 1;
      timers.push(window.setTimeout(() => triggerRefresh(isFinalAttempt), delay));
    });

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible' && missedCheckpointRef.current !== 'none') {
        triggerRefresh(missedCheckpointRef.current === 'final');
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isPending, exhausted, router]);

  if (!isPending || (exhausted && !isRefreshing)) {
    return null;
  }

  return (
    <p role="status" className="text-caption text-encarte">
      {t('catalogFetchingNotice')}
    </p>
  );
}
