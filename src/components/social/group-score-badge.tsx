'use client';

import { formatRatedProgress } from '@/lib/domain/group';
import { formatGroupScoreAriaLabel, type GroupScoreSummary } from '@/lib/domain/group-score';
import { classifyScoreSpread, type ScoreSpread } from '@/lib/domain/score-spread';
import { useLocale, useTranslations } from '@/lib/i18n/client';

const SOCIAL_SPREAD_KEYS: Record<ScoreSpread, 'stdDevSimilar' | 'stdDevMixed' | 'stdDevDivided'> = {
  similar: 'stdDevSimilar',
  mixed: 'stdDevMixed',
  divided: 'stdDevDivided',
};

export interface GroupScoreBadgeProps {
  groupScore: GroupScoreSummary;
  variant: 'prominent' | 'compact';
  /** Optional secondary label shown in the metadata row (e.g. "média do grupo"). */
  subtitle?: string;
  /** Whether to show the inline "Polêmica" / "Controversy" pill on the prominent variant (default true). */
  showPolemicaBadge?: boolean;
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
  className = '',
}: GroupScoreBadgeProps) {
  const locale = useLocale();
  const t = useTranslations('social');

  const ariaLabel = formatGroupScoreAriaLabel(groupScore.score, locale);
  const spread = classifyScoreSpread(groupScore.stdDev, groupScore.ratedCount);
  const stdDevText = spread ? t(SOCIAL_SPREAD_KEYS[spread]) : null;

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
        <span aria-hidden="true">{groupScore.formatted}</span>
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
