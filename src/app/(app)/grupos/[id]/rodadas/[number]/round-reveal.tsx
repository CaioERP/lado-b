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
  REVEAL_INITIAL_DELAY_MS,
  REVEAL_LAST_CARD_EXTRA_PAUSE_MS,
  REVEAL_LIST_DELAY_MS,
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
type RevealPhase = 'ready' | 'animating' | 'finale' | 'done';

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

function VinylDiscBack({ isClimax, isAnimating }: { isClimax: boolean; isAnimating: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={[
        'vinyl-flip-face vinyl-flip-face--back absolute inset-0 flex flex-col items-center justify-center rounded-control border bg-vinil p-4',
        isClimax && isAnimating ? 'border-contraponto/55' : 'border-borda-controle/60',
      ].join(' ')}
    >
      <div className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
        {isClimax && isAnimating ? (
          <span className="vinyl-flip-climax-pulse absolute -inset-1.5 rounded-pill border border-contraponto/70" />
        ) : null}
        <svg viewBox="0 0 112 112" className="h-full w-full" fill="none">
          <circle cx="56" cy="56" r="53" fill="#141412" stroke="#2A2A26" strokeWidth="1.5" />
          <circle cx="56" cy="56" r="45" stroke="#2A2A26" strokeWidth="1" />
          <circle cx="56" cy="56" r="37" stroke="#6D6B64" strokeOpacity="0.32" strokeWidth="0.9" />
          <circle cx="56" cy="56" r="29" stroke="#2A2A26" strokeWidth="1" />
          <circle
            cx="56"
            cy="56"
            r="19"
            fill="#1A1A18"
            stroke={isClimax && isAnimating ? '#B9A6FF' : '#6D6B64'}
            strokeOpacity={isClimax && isAnimating ? '0.8' : '0.45'}
            strokeWidth="1.25"
          />
          <circle cx="56" cy="56" r="5" fill="#0F0F0E" stroke="#2A2A26" strokeWidth="1.2" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Principle 2 (docs/DESIGN.md): "virar o disco" — hidden scores flip one by one
 * along the Y axis in ascending score order with suspenseful pacing and an extra beat
 * before the highest card. Revealed cards stay on screen as the scoreboard result,
 * followed by the group-score/polêmica finale directly below them and then the full
 * reviews list underneath. First view auto-plays once visible; later visits render
 * statically with a "Ver de novo" replay control.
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

  const scoreExtremes = useMemo(() => {
    if (orderedEntries.length < 2) {
      return { min: null as number | null, max: null as number | null };
    }
    const min = orderedEntries[0]!.score;
    const max = orderedEntries[orderedEntries.length - 1]!.score;
    if (max <= min) {
      return { min: null, max: null };
    }
    return { min, max };
  }, [orderedEntries]);

  const climaxReviewId = useMemo(() => {
    if (otherEntriesCount < 2) {
      return null;
    }
    for (let i = orderedEntries.length - 1; i >= 0; i -= 1) {
      const entry = orderedEntries[i];
      if (entry && entry.userId !== viewerId) {
        return entry.reviewId;
      }
    }
    return null;
  }, [orderedEntries, otherEntriesCount, viewerId]);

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
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [animateFinale, setAnimateFinale] = useState(false);
  const [animateList, setAnimateList] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const sectionRef = useRef<HTMLElement | null>(null);
  const cardsRef = useRef<HTMLUListElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const finaleRef = useRef<HTMLDivElement | null>(null);

  const reducedMotion = preference === 'reduced';
  const hasFinale = Boolean(groupScoreSummary || roundPolemica);

  const effectivePhase: RevealPhase =
    reducedMotion || otherEntriesCount === 0
      ? 'done'
      : preference === 'unseen' || isReplaying
        ? phase
        : 'done';

  const revealMode =
    effectivePhase === 'done' ? 'static' : effectivePhase === 'ready' ? 'ready' : 'animating';

  const staggerTimings = useMemo(
    () =>
      computeRevealStagger(otherEntriesCount, {
        initialDelayMs: REVEAL_INITIAL_DELAY_MS,
        stepMs: REVEAL_CARD_STEP_MS,
        cardDurationMs: REVEAL_CARD_DURATION_MS,
        lastCardExtraPauseMs: REVEAL_LAST_CARD_EXTRA_PAUSE_MS,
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
    setAnimateFinale(false);
    setAnimateList(false);
    setPhase((current) => (current === 'ready' ? 'animating' : current));
  }, [storageKey]);

  const skipReveal = useCallback(() => {
    persistRevealSeen(storageKey);
    setAnimateFinale(false);
    setAnimateList(false);
    setIsReplaying(false);
    setPhase('done');
    setLiveAnnouncement(buildRevealAnnouncement());
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        headingRef.current?.focus();
      });
    }
  }, [buildRevealAnnouncement, storageKey]);

  const replayReveal = useCallback(() => {
    if (reducedMotion || otherEntriesCount === 0) {
      return;
    }
    persistRevealSeen(storageKey);
    setAnimateFinale(false);
    setAnimateList(false);
    setReplayNonce((count) => count + 1);
    setIsReplaying(true);
    setPhase('animating');
    cardsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [otherEntriesCount, reducedMotion, storageKey]);

  // Persist seen state for reduced-motion or single-rating views too.
  useEffect(() => {
    if (preference !== 'unseen') {
      persistRevealSeen(storageKey);
    }
  }, [preference, storageKey]);

  // Start the flip sequence automatically when the reveal cards enter the viewport.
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

  // Step 1 -> Step 2: once the last card finishes flipping, hold a beat and bring in the finale
  // (or go straight to 'done' when the round has no finale yet).
  useEffect(() => {
    if (effectivePhase !== 'animating') {
      return;
    }

    const totalFlipMs = computeRevealTotalDurationMs(staggerTimings);
    const timeoutId = window.setTimeout(() => {
      if (hasFinale) {
        setAnimateFinale(true);
        setPhase('finale');
      } else {
        setAnimateList(true);
        setIsReplaying(false);
        setPhase('done');
        setLiveAnnouncement(buildRevealAnnouncement());
      }
    }, totalFlipMs + REVEAL_FINALE_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [buildRevealAnnouncement, effectivePhase, hasFinale, replayNonce, staggerTimings]);

  // Step 2 -> Step 3: after the finale lands and finishes counting up, reveal the full reviews list below.
  useEffect(() => {
    if (effectivePhase !== 'finale') {
      return;
    }

    // On phones the finale sits below 2-column cards: bring the group score into view so the
    // count-up is actually seen.
    finaleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const timeoutId = window.setTimeout(() => {
      setAnimateList(true);
      setIsReplaying(false);
      setPhase('done');
      setLiveAnnouncement(buildRevealAnnouncement());
    }, REVEAL_LIST_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [buildRevealAnnouncement, effectivePhase, replayNonce]);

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
    effectivePhase === 'animating' || effectivePhase === 'finale'
      ? t('statusAnimating')
      : effectivePhase === 'ready'
        ? t('statusReady')
        : t('statusDone');

  const showFinale = (effectivePhase === 'finale' || effectivePhase === 'done') && hasFinale;
  const showReviewsList = effectivePhase === 'done';
  const canReplay = effectivePhase === 'done' && !reducedMotion && otherEntriesCount > 0;
  const useThreeColumnsDesktop = orderedEntries.length === 3 || orderedEntries.length >= 5;

  return (
    <div className="space-y-8">
      <section
        ref={sectionRef}
        aria-labelledby="round-reveal-heading"
        data-testid="round-reveal"
        data-reveal-mode={revealMode}
        data-reduced-motion={reducedMotion ? 'true' : 'false'}
        className="space-y-6"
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
          ) : effectivePhase === 'animating' || effectivePhase === 'finale' ? (
            <Button variant="secondary" onClick={skipReveal} className="px-3.5 py-2 text-caption">
              {t('skipButton')}
            </Button>
          ) : canReplay ? (
            <Button variant="secondary" onClick={replayReveal} className="px-3.5 py-2 text-caption">
              {t('replayButton')}
            </Button>
          ) : null}
        </div>

        {/* Scoreboard cards: flip face-up in ascending score order and remain on screen as the result */}
        <ul
          ref={cardsRef}
          aria-label={t('cardsListAria')}
          data-testid="round-reveal-cards"
          className={[
            'grid grid-cols-2 gap-3 sm:gap-3.5',
            useThreeColumnsDesktop ? 'sm:grid-cols-3' : 'sm:grid-cols-2',
          ].join(' ')}
        >
          {orderedEntries.map((entry) => {
            const isViewer = entry.userId === viewerId;
            const isAnimatingCard = effectivePhase === 'animating' && !reducedMotion && !isViewer;
            const isFaceDownCard = effectivePhase === 'ready' && !reducedMotion && !isViewer;
            const isClimaxCard = entry.reviewId === climaxReviewId;
            const timing = timingByReviewId.get(entry.reviewId) ?? null;

            const tone = resolveRoundScoreTone({
              score: entry.score,
              mean,
              ratingCount,
              isViewer,
            });
            const cardScoreTone = tone === 'other' ? 'contraponto' : tone;

            const isHighest = scoreExtremes.max !== null && entry.score === scoreExtremes.max;
            const isLowest = scoreExtremes.min !== null && entry.score === scoreExtremes.min;

            const cardBorderClass = isHighest
              ? isViewer
                ? 'border-agulha/55'
                : tone === 'conflict'
                  ? 'border-atrito/65'
                  : 'border-contraponto/55'
              : tone === 'conflict'
                ? 'border-atrito/50'
                : isViewer
                  ? 'border-agulha/35'
                  : 'border-linha';

            const highlightAccentBarClass = isViewer
              ? 'bg-agulha'
              : tone === 'conflict'
                ? 'bg-atrito'
                : 'bg-contraponto';

            const highestLabelColorClass = isViewer
              ? 'text-agulha'
              : tone === 'conflict'
                ? 'text-atrito'
                : 'text-contraponto';

            const lowestLabelColorClass = tone === 'conflict' ? 'text-atrito' : 'text-encarte';

            const cardStyle: CSSProperties | undefined =
              isAnimatingCard && timing
                ? ({
                    '--flip-delay': `${timing.delayMs}ms`,
                    '--flip-duration': `${timing.durationMs}ms`,
                    '--climax-land-delay': `${timing.delayMs + Math.round(timing.durationMs * 0.55)}ms`,
                  } as CSSProperties)
                : undefined;

            return (
              <li
                key={`${entry.reviewId}-${replayNonce}`}
                data-reveal-score={entry.score}
                data-score-tone={tone}
                data-reveal-highlight={isHighest ? 'highest' : isLowest ? 'lowest' : undefined}
                className="vinyl-flip-scene"
              >
                <div
                  style={cardStyle}
                  data-reveal-card={isViewer ? 'viewer' : 'other'}
                  data-flip-animated={isAnimatingCard ? 'true' : 'false'}
                  className={[
                    'vinyl-flip-card min-h-[10.5rem] rounded-control border bg-capa sm:min-h-[12.5rem]',
                    cardBorderClass,
                    isAnimatingCard ? 'vinyl-flip-card--animate' : '',
                    isAnimatingCard && isClimaxCard ? 'vinyl-flip-card--climax' : '',
                    isFaceDownCard ? 'vinyl-flip-card--facedown' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {/* Face-up Side B: revealed score (always accessible in the DOM for screen readers) */}
                  <div className="vinyl-flip-face relative flex h-full min-h-[10.5rem] flex-col justify-between overflow-hidden rounded-control p-3.5 sm:min-h-[12.5rem] sm:p-4">
                    {isHighest ? (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-0.5 ${highlightAccentBarClass}`}
                      />
                    ) : null}

                    {isAnimatingCard && isClimaxCard ? (
                      <span
                        aria-hidden="true"
                        className={[
                          'vinyl-flip-climax-sheen absolute inset-0 rounded-control border-2',
                          isViewer
                            ? 'border-agulha'
                            : tone === 'conflict'
                              ? 'border-atrito'
                              : 'border-contraponto',
                        ].join(' ')}
                      />
                    ) : null}

                    <Link
                      href={`/u/${entry.username}`}
                      className="group flex min-h-11 items-center gap-2.5 rounded-control"
                    >
                      <Avatar
                        name={entry.displayName}
                        src={entry.avatarUrl}
                        color={entry.avatarColor}
                        size="sm"
                        className="h-8 w-8 sm:h-10 sm:w-10"
                        decorative
                      />
                      <div className="min-w-0">
                        <p className="truncate text-body font-semibold leading-snug text-papel group-hover:text-agulha">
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

                    <div className="flex items-end justify-between gap-2 pt-3">
                      <div className="min-w-0 pb-1">
                        {isHighest ? (
                          <span
                            className={`block text-caption font-semibold leading-tight ${highestLabelColorClass}`}
                          >
                            {t('highestScoreLabel')}
                          </span>
                        ) : isLowest ? (
                          <span
                            className={`block text-caption font-medium leading-tight ${lowestLabelColorClass}`}
                          >
                            {t('lowestScoreLabel')}
                          </span>
                        ) : null}
                      </div>

                      <Score
                        value={entry.score}
                        size="lg"
                        tone={cardScoreTone}
                        className="shrink-0 text-[3.25rem] sm:text-score-lg"
                      />
                    </div>
                  </div>

                  {/* Face-down Side A: vinyl record back seen before and during Y-axis rotation */}
                  {isAnimatingCard || isFaceDownCard ? (
                    <VinylDiscBack isClimax={isClimaxCard} isAnimating={isAnimatingCard} />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        {/* Finale: "Nota do grupo" / "Group score" + polêmica enter right below the revealed cards */}
        {showFinale ? (
          <div
            ref={finaleRef}
            data-testid="round-reveal-finale"
            className={[
              'space-y-4 border-t border-linha pt-6',
              animateFinale && !reducedMotion ? 'round-reveal-finale--enter' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {groupScoreSummary ? (
              <GroupScoreBadge
                key={`finale-score-${replayNonce}`}
                groupScore={groupScoreSummary}
                variant="prominent"
                showPolemicaBadge={false}
                animateCountUp={animateFinale && !reducedMotion}
                className="border-contraponto/50 px-5 py-4"
              />
            ) : null}

            {roundPolemica ? (
              <PolemicaBlock polemica={roundPolemica} groupId={groupId} variant="round" />
            ) : null}
          </div>
        ) : null}

        {/* Full reviews list (bodies, tags, favorite tracks, reactions & comments) enters below */}
        {showReviewsList ? (
          <div
            className={[
              'space-y-2 border-t border-linha pt-6',
              animateList && !reducedMotion ? 'round-reveal-list--enter' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <p className="text-caption font-semibold text-encarte">{t('reviewsSubheading')}</p>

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
          </div>
        ) : null}
      </section>

      {effectivePhase === 'done' ? afterReveal : null}
    </div>
  );
}
