'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { useDiscoveryBatch } from '@/components/discovery/discovery-batch-context';
import { DiscoveryFeature } from '@/components/discovery/discovery-feature';
import {
  DiscoveryNotice,
  type DiscoveryAnswerAction,
  type DiscoveryNoticeState,
} from '@/components/discovery/discovery-notice';
import {
  DiscoveryMoreSection,
  DiscoveryShelfSection,
} from '@/components/discovery/discovery-shelf';
import { Button } from '@/components/ui/button';
import {
  addDiscoveryAlbumToQueueAction,
  loadDiscoveryBatchAction,
  submitDiscoveryFeedbackAction,
  undoDiscoveryFeedbackAction,
} from '@/lib/actions/discovery';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import type { DiscoveryLevel, RankedDiscoveryItem } from '@/lib/domain/discovery';
import { buildDiscoveryView } from '@/lib/domain/discovery-shelves';
import { useTranslations } from '@/lib/i18n/client';

interface DiscoveryBoardProps {
  items: RankedDiscoveryItem[];
  level: DiscoveryLevel;
  computedAt: string;
  coldMetrics?: {
    deezerCalls: number;
    elapsedMs: number;
  };
}

function sameTimestamp(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) {
    return false;
  }
  if (a === b) {
    return true;
  }
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  return Number.isFinite(msA) && Number.isFinite(msB) && msA === msB;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function DiscoveryBoard({ items, level, computedAt, coldMetrics }: DiscoveryBoardProps) {
  const t = useTranslations('discover');
  const { refreshNonce, refreshTargetComputedAt, clearRefreshStatus } = useDiscoveryBatch();

  const [batch, setBatch] = useState<{
    level: DiscoveryLevel;
    items: RankedDiscoveryItem[];
    computedAt: string;
    adoptedRefreshNonce: number;
  }>(() => ({
    level,
    items,
    computedAt,
    adoptedRefreshNonce: refreshNonce,
  }));

  const [loadMorePending, setLoadMorePending] = useState(false);
  const [answeredIds, setAnsweredIds] = useState<number[]>([]);
  const [featuredId, setFeaturedId] = useState<number | null>(null);
  const [notice, setNotice] = useState<DiscoveryNoticeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [, startTransition] = useTransition();

  const actionSeqRef = useRef(0);
  const inFlightAlbumsRef = useRef<Set<number>>(new Set());
  const inFlightPromisesRef = useRef<Set<Promise<void>>>(new Set());
  const undoInFlightRef = useRef(false);

  const rootRef = useRef<HTMLElement>(null);
  const featureSectionRef = useRef<HTMLElement>(null);
  const featureTitleRef = useRef<HTMLAnchorElement>(null);
  const noticeContainerRef = useRef<HTMLDivElement>(null);
  const undoButtonRef = useRef<HTMLButtonElement>(null);
  const loadMoreButtonRef = useRef<HTMLButtonElement>(null);

  // Adopt incoming server props ONLY when level changed or "Novas sugestões" refreshed the
  // snapshot. Ignore revalidatePath updates in between so the active batch stays stable.
  const shouldAdoptRefresh =
    refreshNonce !== batch.adoptedRefreshNonce &&
    sameTimestamp(computedAt, refreshTargetComputedAt);

  if (level !== batch.level || shouldAdoptRefresh) {
    setBatch({
      level,
      items,
      computedAt,
      adoptedRefreshNonce: refreshNonce,
    });
    setAnsweredIds([]);
    setFeaturedId(null);
    setNotice(null);
    setError(null);
  }

  const answeredSet = new Set(answeredIds);
  const view = buildDiscoveryView(batch.items, {
    answeredIds: answeredSet,
    featuredId,
  });

  function focusFeatureTitle(scroll: boolean) {
    window.requestAnimationFrame(() => {
      if (scroll && featureSectionRef.current) {
        featureSectionRef.current.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      }
      if (featureTitleRef.current) {
        featureTitleRef.current.focus({ preventScroll: scroll });
      } else {
        loadMoreButtonRef.current?.focus();
      }
    });
  }

  function handleSelectFromShelf(item: RankedDiscoveryItem) {
    setFeaturedId(item.candidate.deezerAlbumId);
    focusFeatureTitle(true);
  }

  function handleAnswer(
    item: RankedDiscoveryItem,
    action: DiscoveryAnswerAction,
    origin: 'feature' | 'shelf',
  ) {
    const albumId = item.candidate.deezerAlbumId;
    if (inFlightAlbumsRef.current.has(albumId)) {
      return;
    }

    // Compute shelf focus fallback BEFORE removing `albumId` from the current view.
    let nextShelfQueueId: number | null = null;
    if (origin === 'shelf') {
      const orderedShelfIds = [...view.shelves.flatMap((shelf) => shelf.items), ...view.rest].map(
        (entry) => entry.candidate.deezerAlbumId,
      );
      const currentIndex = orderedShelfIds.indexOf(albumId);
      if (currentIndex !== -1 && currentIndex + 1 < orderedShelfIds.length) {
        nextShelfQueueId = orderedShelfIds[currentIndex + 1]!;
      }
    }

    actionSeqRef.current += 1;
    const actionId = actionSeqRef.current;

    inFlightAlbumsRef.current.add(albumId);
    setError(null);
    setAnsweredIds((prev) => (prev.includes(albumId) ? prev : [...prev, albumId]));
    if (origin === 'feature') {
      setFeaturedId(null);
    }

    setNotice({
      id: actionId,
      album: item,
      action,
      origin,
      status: 'pending',
      undoable: false,
    });

    if (origin === 'feature') {
      focusFeatureTitle(false);
    } else {
      window.requestAnimationFrame(() => {
        if (nextShelfQueueId !== null) {
          const nextButton = rootRef.current?.querySelector<HTMLButtonElement>(
            `[data-queue-add-id="${nextShelfQueueId}"]`,
          );
          if (nextButton) {
            nextButton.focus();
            return;
          }
        }
        noticeContainerRef.current?.focus();
      });
    }

    const runAction = new Promise<void>((resolve) => {
      startTransition(async () => {
        try {
          if (action === 'queue') {
            const result = await addDiscoveryAlbumToQueueAction(albumId);
            if (!result.ok) {
              setAnsweredIds((prev) => prev.filter((id) => id !== albumId));
              if (origin === 'feature') {
                setFeaturedId((prev) => prev ?? albumId);
              }
              setNotice((prev) => (prev?.id === actionId ? null : prev));
              setError(result.error);
              return;
            }

            setNotice((prev) => {
              if (!prev || prev.id !== actionId) {
                return prev;
              }
              return {
                ...prev,
                status: 'confirmed',
                undoable: result.added,
                queuedAlbumUuid: result.albumId,
              };
            });

            if (result.added && origin === 'shelf' && nextShelfQueueId === null) {
              window.requestAnimationFrame(() => {
                if (document.activeElement === noticeContainerRef.current) {
                  undoButtonRef.current?.focus();
                }
              });
            }
            return;
          }

          const result = await submitDiscoveryFeedbackAction(
            albumId,
            action,
            item.candidate.deezerArtistId,
          );
          if (!result.ok) {
            setAnsweredIds((prev) => prev.filter((id) => id !== albumId));
            if (origin === 'feature') {
              setFeaturedId((prev) => prev ?? albumId);
            }
            setNotice((prev) => (prev?.id === actionId ? null : prev));
            setError(result.error);
            return;
          }

          setNotice((prev) =>
            prev && prev.id === actionId ? { ...prev, status: 'confirmed', undoable: true } : prev,
          );
        } finally {
          inFlightAlbumsRef.current.delete(albumId);
          resolve();
        }
      });
    });

    inFlightPromisesRef.current.add(runAction);
    void runAction.finally(() => {
      inFlightPromisesRef.current.delete(runAction);
    });
  }

  function handleUndo() {
    if (!notice || notice.status !== 'confirmed' || !notice.undoable || undoInFlightRef.current) {
      return;
    }

    const targetNotice = notice;
    const albumId = targetNotice.album.candidate.deezerAlbumId;

    undoInFlightRef.current = true;
    setIsUndoing(true);
    setError(null);

    startTransition(async () => {
      try {
        const result =
          targetNotice.action === 'queue'
            ? await toggleListenQueueAction(targetNotice.queuedAlbumUuid!, false)
            : await undoDiscoveryFeedbackAction(albumId, targetNotice.action);

        if (!result.ok) {
          setError(result.error);
          return;
        }

        setAnsweredIds((prev) => prev.filter((id) => id !== albumId));
        setNotice((prev) => (prev?.id === targetNotice.id ? null : prev));

        if (targetNotice.origin === 'feature') {
          setFeaturedId(albumId);
          focusFeatureTitle(true);
        } else {
          window.requestAnimationFrame(() => {
            const shelfTarget = rootRef.current?.querySelector<HTMLButtonElement>(
              `[data-shelf-focus-id="${albumId}"]`,
            );
            if (shelfTarget) {
              shelfTarget.focus();
            } else {
              featureTitleRef.current?.focus();
            }
          });
        }
      } finally {
        undoInFlightRef.current = false;
        setIsUndoing(false);
      }
    });
  }

  async function handleLoadMore() {
    if (loadMorePending) {
      return;
    }

    setLoadMorePending(true);
    setError(null);
    try {
      await Promise.all(Array.from(inFlightPromisesRef.current));
      const result = await loadDiscoveryBatchAction(level);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      clearRefreshStatus();
      if (result.data.kind === 'deezer_error') {
        setError(t('deezerError'));
        return;
      }

      if (result.data.kind === 'insufficient_reviews') {
        setBatch({
          level,
          items: [],
          computedAt: batch.computedAt,
          adoptedRefreshNonce: refreshNonce,
        });
        setAnsweredIds([]);
        setFeaturedId(null);
        setNotice(null);
        return;
      }

      const nextData = result.data;
      setBatch({
        level,
        items: nextData.items,
        computedAt: nextData.computedAt,
        adoptedRefreshNonce: refreshNonce,
      });
      setAnsweredIds([]);
      setFeaturedId(null);
      setNotice(null);
    } finally {
      setLoadMorePending(false);
    }
  }

  return (
    <section
      ref={rootRef}
      aria-label={t('suggestionsRegionAria')}
      data-cold-deezer-calls={coldMetrics?.deezerCalls}
      data-cold-elapsed-ms={coldMetrics?.elapsedMs}
      className="space-y-6"
    >
      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      {batch.items.length === 0 ? (
        <div className="space-y-3 border-t border-linha pt-6">
          <p className="max-w-[58ch] text-body text-encarte">
            {level === 'ladob' ? t('emptyLadob') : t('emptyDefault')}
          </p>
          {level === 'ladob' ? (
            <Link
              href="/descobrir?nivel=equilibrado"
              className="inline-flex min-h-11 items-center text-caption font-semibold text-papel underline underline-offset-4 hover:text-agulha"
            >
              {t('switchToBalancedCta')}
            </Link>
          ) : null}
        </div>
      ) : view.featured === null ? (
        <div className="space-y-4 border-t border-linha pt-6">
          <p className="max-w-[58ch] text-body text-encarte">{t('batchFinishedBody')}</p>
          <div>
            <Button
              ref={loadMoreButtonRef}
              type="button"
              variant="secondary"
              loading={loadMorePending}
              onClick={handleLoadMore}
            >
              {t('loadMoreCta')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <DiscoveryFeature
            item={view.featured}
            onQueue={(item) => handleAnswer(item, 'queue', 'feature')}
            onKnown={(item) => handleAnswer(item, 'known', 'feature')}
            onDislike={(item) => handleAnswer(item, 'dislike', 'feature')}
            sectionRef={featureSectionRef}
            titleRef={featureTitleRef}
          />

          {view.shelves.map((shelf) => (
            <DiscoveryShelfSection
              key={shelf.key}
              shelf={shelf}
              onSelect={handleSelectFromShelf}
              onQueue={(item) => handleAnswer(item, 'queue', 'shelf')}
            />
          ))}

          <DiscoveryMoreSection
            items={view.rest}
            onSelect={handleSelectFromShelf}
            onQueue={(item) => handleAnswer(item, 'queue', 'shelf')}
          />
        </>
      )}

      <DiscoveryNotice
        notice={notice}
        isUndoing={isUndoing}
        onUndo={handleUndo}
        containerRef={noticeContainerRef}
        undoButtonRef={undoButtonRef}
      />
    </section>
  );
}
