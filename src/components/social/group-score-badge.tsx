'use client';

import { useEffect, useState } from 'react';
import { formatRatedProgress } from '@/lib/domain/group';
import { formatGroupScoreAriaLabel, type GroupScoreSummary } from '@/lib/domain/group-score';
import { POLEMICA_STDDEV_THRESHOLD } from '@/lib/domain/round';
import { formatScore } from '@/lib/domain/score';
import { useLocale, useTranslations } from '@/lib/i18n/client';

const GROUP_SCORE_COUNTUP_MS = 650;

export interface GroupScoreBadgeProps {
  groupScore: GroupScoreSummary;
  variant: 'prominent' | 'compact';
  /** Optional secondary label shown in the metadata row (e.g. "média do grupo"). */
  subtitle?: string;
  /** Whether to show the inline "Polêmica" / "Controversy" pill on the prominent variant (default true). */
  showPolemicaBadge?: boolean;
  /** Smoothly counts up the displayed score from 0.0 on entrance (prominent variant, respects reduced motion). */
  animateCountUp?: boolean;
  className?: string;
}

/**
 * Compact or prominent "Nota do grupo" / "Group score" badge rendered ONLY when every current
 * member of the group has a visible review for the album. Uses Contraponto (#B9A6FF) for the
 * joint group score and Atrito (#FF8A65) when the existing polêmica threshold is met.
 */
export function GroupScoreBadge({
  groupScore,
  variant,
  subtitle,
  showPolemicaBadge = true,
  animateCountUp = false,
  className = '',
}: GroupScoreBadgeProps) {
  const locale = useLocale();
  const t = useTranslations('social');
  const [animatedFormatted, setAnimatedFormatted] = useState<string | null>(null);

  useEffect(() => {
    if (!animateCountUp || variant !== 'prominent' || groupScore.score === null) {
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (
      prefersReduced ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      return;
    }

    const targetScore = groupScore.score;
    const finalLabel = groupScore.formatted;
    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / GROUP_SCORE_COUNTUP_MS);
      // Cubic ease-out for a weighty settle onto the final group score.
      const eased = 1 - Math.pow(1 - progress, 3);

      if (progress >= 1) {
        setAnimatedFormatted(finalLabel);
        return;
      }

      const current = Math.round(targetScore * eased * 10) / 10;
      setAnimatedFormatted(formatScore(current));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [animateCountUp, groupScore.formatted, groupScore.score, variant]);

  const displayedScore =
    animateCountUp && variant === 'prominent' && animatedFormatted !== null
      ? animatedFormatted
      : groupScore.formatted;
  const ariaLabel = formatGroupScoreAriaLabel(groupScore.score, locale);
  const stdDevText =
    groupScore.stdDev !== null && Number.isFinite(groupScore.stdDev) && groupScore.stdDev >= 0
      ? groupScore.stdDev + 1e-9 >= POLEMICA_STDDEV_THRESHOLD
        ? t('stdDevDivided')
        : groupScore.stdDev < 1.0
          ? t('stdDevSimilar')
          : t('stdDevMixed')
      : null;

  if (variant === 'compact') {
    return (
      <div
        data-testid="group-score-badge"
        data-group-score={groupScore.formatted}
        className={[
          'inline-flex shrink-0 flex-col items-end rounded-control border border-contraponto/35 bg-capa px-2.5 py-1 text-right',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <span className="display-condensed text-sub text-contraponto">
          <span className="sr-only">{ariaLabel}</span>
          <span aria-hidden="true">{groupScore.formatted}</span>
        </span>
        <span className="text-[0.6875rem] font-semibold leading-tight text-encarte">
          {t('groupScoreLabel')}
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="group-score-badge"
      data-group-score={groupScore.formatted}
      className={[
        'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-contraponto/35 bg-capa px-4 py-3.5',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="display-condensed text-score-lg shrink-0 text-contraponto">
        <span className="sr-only">{ariaLabel}</span>
        <span aria-hidden="true">{displayedScore}</span>
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body font-semibold text-papel">{t('groupScoreLabel')}</span>
          {showPolemicaBadge && groupScore.isControversial ? (
            <span
              data-testid="group-score-polemica"
              className="inline-flex items-center rounded-pill border border-atrito/40 bg-vinil px-2.5 py-0.5 text-[0.75rem] font-semibold leading-none text-atrito"
            >
              {t('polemicaBadge')}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption tabular-nums text-encarte">
          {subtitle ? (
            <>
              <span>{subtitle}</span>
              <span aria-hidden="true">·</span>
            </>
          ) : null}
          <span>{formatRatedProgress(groupScore.ratedCount, groupScore.memberCount, locale)}</span>
          {stdDevText ? (
            <>
              <span aria-hidden="true">·</span>
              <span className={groupScore.isControversial ? 'text-atrito' : 'text-papel/90'}>
                {stdDevText}
              </span>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
