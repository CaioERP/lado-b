'use client';

import Link from 'next/link';
import { useEffect, useMemo, useSyncExternalStore, type CSSProperties } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Score } from '@/components/ui/score';
import {
  computeRevealStagger,
  getRevealStorageKey,
  REVEAL_CARD_DURATION_MS,
  REVEAL_TOTAL_BUDGET_MS,
} from '@/lib/domain/round';

export interface RoundRevealEntry {
  reviewId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
}

interface RoundRevealProps {
  roundId: string;
  viewerId: string;
  entries: readonly RoundRevealEntry[];
}

type RevealSnapshot = 'static' | 'animating' | 'reduced';

/**
 * Keeps the first-view decision stable during a single visit while localStorage is updated
 * in useEffect so subsequent reloads render statically.
 */
const initialUnseenByKey = new Map<string, boolean>();

function isFirstViewForKey(storageKey: string): boolean {
  const cached = initialUnseenByKey.get(storageKey);
  if (cached !== undefined) {
    return cached;
  }

  let alreadySeen = false;
  try {
    alreadySeen = window.localStorage.getItem(storageKey) === '1';
  } catch {
    alreadySeen = false;
  }

  const isFirst = !alreadySeen;
  initialUnseenByKey.set(storageKey, isFirst);
  return isFirst;
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  mql.addEventListener('change', onStoreChange);
  return () => {
    mql.removeEventListener('change', onStoreChange);
  };
}

function getServerRevealSnapshot(): RevealSnapshot {
  return 'static';
}

/**
 * Principle 2 (docs/DESIGN.md): "virar o disco" — hidden scores flip one by one
 * along the Y axis (~600ms total staggered), showing Score xl (96px).
 * Remembered once per viewer per round in localStorage (with try/catch);
 * under prefers-reduced-motion, scores appear without animation.
 */
export function RoundReveal({ roundId, viewerId, entries }: RoundRevealProps) {
  const storageKey = useMemo(() => getRevealStorageKey(viewerId, roundId), [viewerId, roundId]);

  const snapshot = useSyncExternalStore<RevealSnapshot>(
    subscribeReducedMotion,
    () => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        return 'reduced';
      }

      return isFirstViewForKey(storageKey) ? 'animating' : 'static';
    },
    getServerRevealSnapshot,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // Render and animate normally when localStorage is unavailable.
    }
  }, [storageKey]);

  const reducedMotion = snapshot === 'reduced';
  const revealMode = snapshot === 'animating' ? 'animating' : 'static';

  const otherEntriesCount = useMemo(
    () => entries.filter((entry) => entry.userId !== viewerId).length,
    [entries, viewerId],
  );

  const staggerTimings = useMemo(
    () =>
      computeRevealStagger(otherEntriesCount > 0 ? otherEntriesCount : entries.length, {
        totalMs: REVEAL_TOTAL_BUDGET_MS,
        cardDurationMs: REVEAL_CARD_DURATION_MS,
        reducedMotion,
      }),
    [otherEntriesCount, entries.length, reducedMotion],
  );

  // Order viewer first (already known), followed by friends flipping one by one.
  const orderedEntries = useMemo(() => {
    const viewerItems = entries.filter((e) => e.userId === viewerId);
    const otherItems = entries.filter((e) => e.userId !== viewerId);
    return [...viewerItems, ...otherItems];
  }, [entries, viewerId]);

  let otherIndex = 0;

  return (
    <section
      aria-labelledby="round-reveal-heading"
      data-testid="round-reveal"
      data-reveal-mode={revealMode}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="round-reveal-heading" className="text-sub font-semibold text-papel">
          Notas reveladas
        </h2>
        <p className="text-caption text-encarte">
          {revealMode === 'animating' ? 'Virando o disco' : 'Lado B aberto'}
        </p>
      </div>

      <ul
        aria-label="Notas dos membros na rodada"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {orderedEntries.map((entry) => {
          const isViewer = entry.userId === viewerId;
          const shouldFlip = revealMode === 'animating' && !reducedMotion && !isViewer;
          const timing = !isViewer ? staggerTimings[otherIndex] : null;
          if (!isViewer) {
            otherIndex += 1;
          }

          const cardStyle: CSSProperties | undefined =
            shouldFlip && timing
              ? ({
                  '--flip-delay': `${timing.delayMs}ms`,
                  '--flip-duration': `${timing.durationMs}ms`,
                } as CSSProperties)
              : undefined;

          return (
            <li key={entry.reviewId} className="vinyl-flip-scene">
              <div
                style={cardStyle}
                data-reveal-card={isViewer ? 'viewer' : 'other'}
                data-flip-animated={shouldFlip ? 'true' : 'false'}
                className={[
                  'vinyl-flip-card min-h-[11.5rem] rounded-control border border-linha bg-capa',
                  shouldFlip ? 'vinyl-flip-card--animate' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {/* Face-up Side B: revealed score */}
                <div className="vinyl-flip-face flex h-full min-h-[11.5rem] flex-col justify-between p-4">
                  <Link
                    href={`/u/${entry.username}`}
                    className="group flex min-h-11 items-center gap-2.5 rounded-control"
                  >
                    <Avatar
                      name={entry.displayName}
                      src={entry.avatarUrl}
                      color={entry.avatarColor}
                      size="sm"
                      decorative
                    />
                    <div className="min-w-0">
                      <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                        {entry.displayName}
                        {isViewer ? (
                          <span className="ml-1.5 text-caption font-normal text-agulha">
                            (você)
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-caption text-encarte">@{entry.username}</p>
                    </div>
                  </Link>

                  <div className="flex items-end justify-end pt-2">
                    <Score value={entry.score} size="xl" tone={isViewer ? 'mine' : 'other'} />
                  </div>
                </div>

                {/* Face-down Side A: vinyl record back seen during Y-axis rotation */}
                {shouldFlip ? (
                  <div
                    aria-hidden="true"
                    className="vinyl-flip-face vinyl-flip-face--back absolute inset-0 flex flex-col items-center justify-center rounded-control bg-vinil p-4"
                  >
                    <span className="relative flex h-24 w-24 items-center justify-center rounded-pill border border-linha bg-capa">
                      <span className="h-16 w-16 rounded-pill border border-linha/70" />
                      <span className="absolute h-6 w-6 rounded-pill border border-linha bg-vinil" />
                    </span>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
