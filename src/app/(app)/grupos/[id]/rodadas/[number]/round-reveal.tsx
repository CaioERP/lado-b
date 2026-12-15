'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { GroupScoreBadge } from '@/components/social/group-score-badge';
import { PolemicaBlock } from '@/components/social/polemica-block';
import { ReviewSocialBar } from '@/components/social/review-social-bar';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import type { GroupScoreSummary } from '@/lib/domain/group-score';
import { formatReviewDatePtBr, type ReviewQuickTag, formatReviewTag } from '@/lib/domain/review';
import {
  computeRevealStagger,
  computeRevealTotalDurationMs,
  getRevealStorageKey,
  resolveRoundScoreTone,
  REVEAL_CARD_DURATION_MS,
  REVEAL_CARD_STEP_MS,
  REVEAL_FINALE_DELAY_MS,
  sortRevealEntriesAscending,
  type RevealTimingItem,
} from '@/lib/domain/round';
import type { PolemicaData, ReviewSocialData } from '@/lib/domain/social';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { useLocale, useTranslations } from '@/lib/i18n/client';

export interface RoundRevealEntry {
  reviewId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  body: string | null;
  favoriteTrackTitle: string | null;
  tags: readonly ReviewQuickTag[];
  createdAt: string;
  social: ReviewSocialData;
}

interface RoundRevealProps {
  roundId: string;
  roundNumber: number;
  groupId: string;
  albumId?: string;
  viewerId: string;
  canModerate: boolean;
  entries: readonly RoundRevealEntry[];
  mean: number | null;
  ratingCount: number;
  groupScoreSummary: GroupScoreSummary | null;
  roundPolemica: PolemicaData | null;
  afterReveal?: ReactNode;
}

type RevealPreference = 'static' | 'unseen' | 'reduced';
type RevealPhase = 'ready' | 'animating' | 'done';

/**
 * Keeps the first-view decision stable during a single visit while localStorage is updated
 * once the reveal starts/finishes so subsequent reloads render statically.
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

function persistRevealSeen(storageKey: string): void {
  try {
    window.localStorage.setItem(storageKey, '1');
  } catch {
    // Render and animate normally when localStorage is unavailable.
  }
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

// Server HTML must never spoil the reveal: render face-down cards (no list, no group score)
// until the client knows whether this viewer already saw it or prefers reduced motion.
function getServerRevealPreference(): RevealPreference {
  return 'unseen';
}

/**
 * Principle 2 (docs/DESIGN.md): "virar o disco" — hidden scores flip one by one
 * along the Y axis in ascending score order (400ms flip, 380ms stagger), starting
 * when visible (IntersectionObserver) or on tap ("Virar o disco"), with "Virar tudo"
 * to skip. Once the last card finishes, the cards give way to the single unified review
 * list and "Nota do grupo" + polêmica enter last as the finale.
 */
export function RoundReveal({
  roundId,
  roundNumber,
  groupId,
  albumId,
  viewerId,
  canModerate,
  entries,
  mean,
  ratingCount,
  groupScoreSummary,
  roundPolemica,
  afterReveal,
}: RoundRevealProps) {
  const locale = useLocale();
  const t = useTranslations('reveal');
  const storageKey = useMemo(() => getRevealStorageKey(viewerId, roundId), [viewerId, roundId]);

  const orderedEntries = useMemo(() => sortRevealEntriesAscending(entries), [entries]);

  const otherEntriesCount = useMemo(
    () => orderedEntries.filter((entry) => entry.userId !== viewerId).length,
    [orderedEntries, viewerId],
  );

  const preference = useSyncExternalStore<RevealPreference>(
    subscribeReducedMotion,
    () => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReduced) {
        return 'reduced';
      }

      if (otherEntriesCount === 0) {
        return 'static';
      }

      return isFirstViewForKey(storageKey) ? 'unseen' : 'static';
    },
    getServerRevealPreference,
  );

  const [phase, setPhase] = useState<RevealPhase>('ready');
  const [justFinishedReveal, setJustFinishedReveal] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const sectionRef = useRef<HTMLElement | null>(null);
  const cardsRef = useRef<HTMLUListElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  const reducedMotion = preference === 'reduced';
  const effectivePhase: RevealPhase = preference === 'unseen' ? phase : 'done';
  const revealMode = effectivePhase === 'done' ? 'static' : effectivePhase;

  const staggerTimings = useMemo(
    () =>
      computeRevealStagger(otherEntriesCount, {
        stepMs: REVEAL_CARD_STEP_MS,
        cardDurationMs: REVEAL_CARD_DURATION_MS,
        reducedMotion,
      }),
    [otherEntriesCount, reducedMotion],
  );

  const timingByReviewId = useMemo(() => {
    const map = new Map<string, RevealTimingItem>();
    let idx = 0;
    for (const entry of orderedEntries) {
      if (entry.userId !== viewerId) {
        const timing = staggerTimings[idx];
        if (timing) {
          map.set(entry.reviewId, timing);
        }
        idx += 1;
      }
    }
    return map;
  }, [orderedEntries, staggerTimings, viewerId]);

  const buildRevealAnnouncement = useCallback(() => {
    const countLabel = t('announcementScoresCount', { count: orderedEntries.length });
    if (groupScoreSummary) {
      return t('announcementWithGroupScore', {
        countLabel,
        score: groupScoreSummary.formatted,
      });
    }
    return t('announcementPlain', { countLabel });
  }, [orderedEntries.length, groupScoreSummary, t]);

  const startReveal = useCallback(() => {
    persistRevealSeen(storageKey);
    setPhase((current) => (current === 'ready' ? 'animating' : current));
  }, [storageKey]);

  const skipReveal = useCallback(() => {
    persistRevealSeen(storageKey);
    setJustFinishedReveal(false);
    setPhase('done');
    setLiveAnnouncement(buildRevealAnnouncement());
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        headingRef.current?.focus();
      });
    }
  }, [buildRevealAnnouncement, storageKey]);

  // Persist seen state for reduced-motion or single-rating views too.
  useEffect(() => {
    if (preference !== 'unseen') {
      persistRevealSeen(storageKey);
    }
  }, [preference, storageKey]);

  // Start the flip sequence automatically when the reveal section enters the viewport.
  useEffect(() => {
    if (effectivePhase !== 'ready') {
      return;
    }

    // Observe the cards themselves so the flip starts when most of them are on screen
    // (the highest score flips last and must not happen below the fold).
    const node = cardsRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      const fallbackId = window.setTimeout(startReveal, 0);
      return () => {
        window.clearTimeout(fallbackId);
      };
    }

    const observer = new IntersectionObserver(
      (observerEntries) => {
        if (
          observerEntries.some(
            (item) =>
              item.isIntersecting &&
              (item.intersectionRatio >= 0.5 ||
                item.intersectionRect.height >= window.innerHeight * 0.6),
          )
        ) {
          observer.disconnect();
          startReveal();
        }
      },
      { threshold: [0, 0.25, 0.5, 0.75] },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [effectivePhase, startReveal]);

  // Transition to final unified list + finale right after the last card finishes flipping.
  useEffect(() => {
    if (effectivePhase !== 'animating') {
      return;
    }

    const totalFlipMs = computeRevealTotalDurationMs(staggerTimings);
    const timeoutId = window.setTimeout(() => {
      setJustFinishedReveal(true);
      setPhase('done');
      setLiveAnnouncement(buildRevealAnnouncement());
    }, totalFlipMs + REVEAL_FINALE_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [buildRevealAnnouncement, effectivePhase, staggerTimings]);

  // If navigated via a review deep-link (#review-<id>), scroll to it once the list is mounted.
  useEffect(() => {
    if (effectivePhase !== 'done' || typeof window === 'undefined') {
      return;
    }
    const hash = window.location.hash;
    if (!hash.startsWith('#review-')) {
      return;
    }
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }
  }, [effectivePhase, reducedMotion]);

  const statusText =
    effectivePhase === 'animating'
      ? t('statusAnimating')
      : effectivePhase === 'ready'
        ? t('statusReady')
        : t('statusDone');

  return (
    <div className="space-y-8">
      <section
        ref={sectionRef}
        aria-labelledby="round-reveal-heading"
        data-testid="round-reveal"
        data-reveal-mode={revealMode}
        data-reduced-motion={reducedMotion ? 'true' : 'false'}
        className="space-y-4"
      >
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="round-reveal-heading"
              ref={headingRef}
              tabIndex={-1}
              className="text-sub font-semibold text-papel focus:outline-none"
            >
              {effectivePhase === 'done' ? t('headingDone') : t('headingRevealing')}
            </h2>
            <p data-testid="round-reveal-status" className="text-caption text-encarte">
              {statusText}
            </p>
          </div>

          {effectivePhase === 'ready' ? (
            <Button variant="primary" onClick={startReveal} className="px-3.5 py-2 text-caption">
              {t('startButton')}
            </Button>
          ) : effectivePhase === 'animating' ? (
            <Button variant="secondary" onClick={skipReveal} className="px-3.5 py-2 text-caption">
              {t('skipButton')}
            </Button>
          ) : null}
        </div>

        {effectivePhase !== 'done' ? (
          <ul
            ref={cardsRef}
            aria-label={t('cardsListAria')}
            data-testid="round-reveal-cards"
            className="grid grid-cols-2 gap-3"
          >
            {orderedEntries.map((entry) => {
              const isViewer = entry.userId === viewerId;
              const isAnimatingCard = effectivePhase === 'animating' && !reducedMotion && !isViewer;
              const isFaceDownCard = effectivePhase === 'ready' && !reducedMotion && !isViewer;
              const timing = timingByReviewId.get(entry.reviewId) ?? null;

              const tone = resolveRoundScoreTone({
                score: entry.score,
                mean,
                ratingCount,
                isViewer,
              });

              const cardStyle: CSSProperties | undefined =
                isAnimatingCard && timing
                  ? ({
                      '--flip-delay': `${timing.delayMs}ms`,
                      '--flip-duration': `${timing.durationMs}ms`,
                    } as CSSProperties)
                  : undefined;

              return (
                <li
                  key={entry.reviewId}
                  data-reveal-score={entry.score}
                  data-score-tone={tone}
                  className="vinyl-flip-scene"
                >
                  <div
                    style={cardStyle}
                    data-reveal-card={isViewer ? 'viewer' : 'other'}
                    data-flip-animated={isAnimatingCard ? 'true' : 'false'}
                    className={[
                      'vinyl-flip-card min-h-[8.5rem] rounded-control border border-linha bg-capa sm:min-h-[11.5rem]',
                      isAnimatingCard ? 'vinyl-flip-card--animate' : '',
                      isFaceDownCard ? 'vinyl-flip-card--facedown' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {/* Face-up Side B: revealed score (always accessible in the DOM for screen readers) */}
                    <div className="vinyl-flip-face flex h-full min-h-[8.5rem] flex-col justify-between p-3 sm:min-h-[11.5rem] sm:p-4">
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
                                {t('youParen')}
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-caption text-encarte">@{entry.username}</p>
                        </div>
                      </Link>

                      <div className="flex items-end justify-end pt-2">
                        <Score
                          value={entry.score}
                          size="lg"
                          tone={tone}
                          className="sm:text-score-xl"
                        />
                      </div>
                    </div>

                    {/* Face-down Side A: vinyl record back seen during Y-axis rotation */}
                    {isAnimatingCard || isFaceDownCard ? (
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
        ) : (
          <List
            aria-label={t('reviewsListAria', { number: roundNumber })}
            data-testid="round-reviews-list"
          >
            {orderedEntries.map((review) => {
              const isViewer = review.userId === viewerId;
              const tone = resolveRoundScoreTone({
                score: review.score,
                mean,
                ratingCount,
                isViewer,
              });

              return (
                <li
                  key={review.reviewId}
                  id={`review-${review.reviewId}`}
                  data-review-score={review.score}
                  data-score-tone={tone}
                  className="space-y-2.5 py-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      href={`/u/${review.username}`}
                      className="group flex min-h-11 min-w-0 items-center gap-3 rounded-control"
                    >
                      <Avatar
                        name={review.displayName}
                        src={review.avatarUrl}
                        color={review.avatarColor}
                        size="sm"
                        decorative
                      />
                      <div className="min-w-0">
                        <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                          {review.displayName}
                          {isViewer ? (
                            <span className="ml-1.5 text-caption font-normal text-agulha">
                              {t('youParen')}
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-caption text-encarte">@{review.username}</p>
                        <p className="text-caption text-encarte/80">
                          {formatReviewDatePtBr(review.createdAt, undefined, locale)}
                        </p>
                      </div>
                    </Link>

                    <Score value={review.score} size="md" tone={tone} className="shrink-0" />
                  </div>

                  {review.favoriteTrackTitle ? (
                    <p className="text-caption text-encarte">
                      {t('favoriteTrackLabel')}{' '}
                      <span className="text-papel">
                        {formatTrackDisplayTitle(review.favoriteTrackTitle)}
                      </span>
                    </p>
                  ) : null}

                  {review.tags.length > 0 ? (
                    <ul aria-label={t('tagsAria')} className="flex flex-wrap gap-1.5">
                      {review.tags.map((tag) => (
                        <li
                          key={tag}
                          className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                        >
                          {formatReviewTag(tag, locale)}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {review.body ? (
                    <p className="max-w-[65ch] whitespace-pre-line text-body text-papel/90">
                      {review.body}
                    </p>
                  ) : null}

                  <ReviewSocialBar
                    key={`${groupId}-${review.reviewId}`}
                    groupId={groupId}
                    reviewId={review.reviewId}
                    viewerId={viewerId}
                    canModerate={canModerate}
                    albumId={albumId}
                    roundNumber={roundNumber}
                    initialSocial={review.social}
                  />
                </li>
              );
            })}
          </List>
        )}
      </section>

      {/* Finale: "Nota do grupo" / "Group score" + polêmica enter LAST, only after the final card flips */}
      {effectivePhase === 'done' && (groupScoreSummary || roundPolemica) ? (
        <div
          data-testid="round-reveal-finale"
          className={[
            'space-y-4 border-t border-linha pt-6',
            justFinishedReveal && !reducedMotion ? 'round-reveal-finale--enter' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {groupScoreSummary ? (
            <GroupScoreBadge
              groupScore={groupScoreSummary}
              variant="prominent"
              showPolemicaBadge={false}
            />
          ) : null}

          {roundPolemica ? (
            <PolemicaBlock polemica={roundPolemica} groupId={groupId} variant="round" />
          ) : null}
        </div>
      ) : null}

      {effectivePhase === 'done' ? afterReveal : null}
    </div>
  );
}
