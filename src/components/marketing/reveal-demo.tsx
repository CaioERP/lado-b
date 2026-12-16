'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Score } from '@/components/ui/score';
import { Surface } from '@/components/ui/surface';
import { computeGroupScore, formatGroupScoreAriaLabel } from '@/lib/domain/group-score';
import {
  computeRevealStagger,
  computeRevealTotalDurationMs,
  resolveRoundScoreTone,
} from '@/lib/domain/round';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface DemoFriendScore {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly color: string;
  readonly score: number;
}

const DEMO_FRIENDS: readonly DemoFriendScore[] = [
  {
    id: 'davi',
    name: 'Davi',
    handle: '@davi',
    color: '#FFB86B',
    score: 4.0,
  },
  {
    id: 'bia',
    name: 'Bia',
    handle: '@bia',
    color: '#7EE0B8',
    score: 8.5,
  },
  {
    id: 'leo',
    name: 'Léo',
    handle: '@leo',
    color: '#B9A6FF',
    score: 9.0,
  },
  {
    id: 'nina',
    name: 'Nina',
    handle: '@nina',
    color: '#F4A6C6',
    score: 9.5,
  },
] as const;

const DEMO_INITIAL_DELAY_MS = 220;
const DEMO_CARD_STEP_MS = 520;
const DEMO_CARD_DURATION_MS = 680;
const DEMO_LAST_CARD_EXTRA_PAUSE_MS = 380;

type DemoPhase = 'static' | 'animating' | 'revealed';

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

function getClientReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getServerReducedMotion(): boolean {
  return false;
}

function DemoVinylCover() {
  return (
    <div
      aria-hidden="true"
      className="h-14 w-14 shrink-0 overflow-hidden rounded-cover border border-linha bg-vinil"
    >
      <svg viewBox="0 0 56 56" className="h-full w-full" fill="none">
        <rect width="56" height="56" fill="#0F0F0E" />
        <rect x="3" y="3" width="50" height="50" fill="#1A1A18" stroke="#2A2A26" />
        <circle cx="28" cy="28" r="19" fill="#0F0F0E" stroke="#2A2A26" strokeWidth="1.5" />
        <circle cx="28" cy="28" r="13" stroke="#6D6B64" strokeWidth="0.9" strokeOpacity="0.65" />
        <circle cx="28" cy="28" r="7" fill="#B9A6FF" />
        <circle cx="28" cy="28" r="2" fill="#0F0F0E" />
      </svg>
    </div>
  );
}

/**
 * Interactive "virar o disco" reveal preview for the public landing page.
 *
 * - Renders the final revealed state in SSR / without JS.
 * - Plays a single staggered Y-axis flip when scrolling into view (IntersectionObserver).
 * - Stays static without animation when `prefers-reduced-motion: reduce` is active.
 */
export function RevealDemo() {
  const locale = useLocale();
  const t = useTranslations('landing');
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getClientReducedMotion,
    getServerReducedMotion,
  );

  const [phase, setPhase] = useState<DemoPhase>('static');
  const [replayNonce, setReplayNonce] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hasAutoPlayedRef = useRef(false);

  const groupScore = useMemo(
    () =>
      computeGroupScore(
        DEMO_FRIENDS.map((friend) => friend.id),
        DEMO_FRIENDS.map((friend) => ({ userId: friend.id, score: friend.score })),
      ),
    [],
  );

  const timings = useMemo(
    () =>
      computeRevealStagger(DEMO_FRIENDS.length, {
        initialDelayMs: DEMO_INITIAL_DELAY_MS,
        stepMs: DEMO_CARD_STEP_MS,
        cardDurationMs: DEMO_CARD_DURATION_MS,
        lastCardExtraPauseMs: DEMO_LAST_CARD_EXTRA_PAUSE_MS,
        reducedMotion,
      }),
    [reducedMotion],
  );

  const totalFlipMs = useMemo(() => computeRevealTotalDurationMs(timings), [timings]);

  const startFlip = useCallback(() => {
    if (reducedMotion) {
      setPhase('revealed');
      return;
    }
    setReplayNonce((count) => count + 1);
    setPhase('animating');
  }, [reducedMotion]);

  useEffect(() => {
    if (reducedMotion || hasAutoPlayedRef.current) {
      return;
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.35)) {
          hasAutoPlayedRef.current = true;
          observer.disconnect();
          startFlip();
        }
      },
      { threshold: [0, 0.35, 0.6] },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [reducedMotion, startFlip]);

  useEffect(() => {
    if (phase !== 'animating') {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setPhase('revealed');
    }, totalFlipMs + 80);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [phase, replayNonce, totalFlipMs]);

  const effectivePhase: DemoPhase = reducedMotion ? 'static' : phase;
  const isAnimating = effectivePhase === 'animating';

  return (
    <div ref={containerRef}>
      <Surface
        as="section"
        padding="md"
        aria-labelledby="landing-demo-heading"
        data-testid="landing-reveal-demo"
        data-reveal-state={effectivePhase}
        data-reduced-motion={reducedMotion ? 'true' : 'false'}
        className="space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <DemoVinylCover />
            <div className="min-w-0 space-y-0.5">
              <h2 id="landing-demo-heading" className="display-condensed text-title text-papel">
                Clube da Esquina
              </h2>
              <p className="text-caption text-encarte">Milton Nascimento e Lô Borges</p>
              <p className="text-caption tabular-nums text-encarte">{t('demoRoundMeta')}</p>
            </div>
          </div>

          {!reducedMotion ? (
            <Button
              type="button"
              variant="secondary"
              onClick={startFlip}
              className="shrink-0 bg-vinil px-3 text-caption"
            >
              {t('demoFlipAgain')}
            </Button>
          ) : null}
        </div>

        <ul
          aria-label={t('demoCardsAria')}
          className="grid grid-cols-2 gap-3"
          data-testid="landing-reveal-cards"
        >
          {DEMO_FRIENDS.map((friend, index) => {
            const tone = resolveRoundScoreTone({
              score: friend.score,
              mean: groupScore.exactMean,
              ratingCount: groupScore.ratedCount,
              isViewer: false,
            });
            const cardScoreTone = tone === 'other' ? 'contraponto' : tone;
            const isClimax = index === DEMO_FRIENDS.length - 1;
            const timing = timings[index];
            const cardStyle: CSSProperties | undefined =
              isAnimating && timing
                ? ({
                    '--flip-delay': `${timing.delayMs}ms`,
                    '--flip-duration': `${timing.durationMs}ms`,
                  } as CSSProperties)
                : undefined;

            return (
              <li
                key={`${friend.id}-${replayNonce}`}
                data-demo-friend={friend.id}
                data-score-tone={tone}
                className="vinyl-flip-scene"
              >
                <div
                  style={cardStyle}
                  data-flip-animated={isAnimating ? 'true' : 'false'}
                  className={[
                    'vinyl-flip-card min-h-[9.5rem] rounded-control border bg-vinil',
                    tone === 'conflict'
                      ? 'border-atrito/60'
                      : isClimax
                        ? 'border-contraponto/55'
                        : 'border-linha',
                    isAnimating ? 'vinyl-flip-card--animate' : '',
                    isAnimating && isClimax ? 'vinyl-flip-card--climax' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="vinyl-flip-face relative flex h-full min-h-[9.5rem] flex-col justify-between overflow-hidden rounded-control p-3.5">
                    {isClimax ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-0.5 bg-contraponto"
                      />
                    ) : null}

                    <div className="flex items-center gap-2.5">
                      <Avatar name={friend.name} color={friend.color} size="sm" decorative />
                      <div className="min-w-0">
                        <p className="truncate text-body font-semibold text-papel">{friend.name}</p>
                        <p className="truncate text-caption text-encarte">{friend.handle}</p>
                      </div>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-3">
                      {tone === 'conflict' ? (
                        <span className="text-caption font-semibold text-atrito">
                          {t('demoConflictBadge')}
                        </span>
                      ) : (
                        <span aria-hidden="true" />
                      )}
                      <Score
                        value={friend.score}
                        size="md"
                        tone={cardScoreTone}
                        className="shrink-0 text-[2.75rem] sm:text-[3.25rem]"
                      />
                    </div>
                  </div>

                  {isAnimating ? (
                    <div
                      aria-hidden="true"
                      className={[
                        'vinyl-flip-face vinyl-flip-face--back absolute inset-0 flex items-center justify-center rounded-control border bg-vinil p-4',
                        isClimax ? 'border-contraponto/55' : 'border-borda-controle/60',
                      ].join(' ')}
                    >
                      <div className="relative flex h-20 w-20 items-center justify-center">
                        {isClimax ? (
                          <span className="vinyl-flip-climax-pulse absolute -inset-1 rounded-pill border border-contraponto/70" />
                        ) : null}
                        <svg viewBox="0 0 96 96" className="h-full w-full" fill="none">
                          <circle
                            cx="48"
                            cy="48"
                            r="45"
                            fill="#141412"
                            stroke="#2A2A26"
                            strokeWidth="1.5"
                          />
                          <circle cx="48" cy="48" r="37" stroke="#2A2A26" strokeWidth="1" />
                          <circle
                            cx="48"
                            cy="48"
                            r="29"
                            stroke="#6D6B64"
                            strokeOpacity="0.32"
                            strokeWidth="0.9"
                          />
                          <circle
                            cx="48"
                            cy="48"
                            r="16"
                            fill="#1A1A18"
                            stroke={isClimax ? '#B9A6FF' : '#6D6B64'}
                            strokeOpacity={isClimax ? '0.8' : '0.45'}
                            strokeWidth="1.2"
                          />
                          <circle cx="48" cy="48" r="4" fill="#0F0F0E" stroke="#2A2A26" />
                        </svg>
                      </div>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>

        {groupScore.score !== null ? (
          <div
            data-testid="landing-reveal-group-score"
            className="flex items-center justify-between gap-3 border-t border-linha pt-4"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-body font-semibold text-papel">{t('demoGroupScoreLabel')}</p>
              <p className="text-caption text-encarte">{t('demoGroupScoreSummary')}</p>
            </div>

            <span className="display-condensed inline-block shrink-0 text-headline text-contraponto">
              <span className="sr-only">{formatGroupScoreAriaLabel(groupScore.score, locale)}</span>
              <span aria-hidden="true">{groupScore.formatted}</span>
            </span>
          </div>
        ) : null}
      </Surface>
    </div>
  );
}
