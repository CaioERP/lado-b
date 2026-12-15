'use client';

import { formatScore, formatScoreAriaLabel, SCORE_EMPTY_SYMBOL } from '@/lib/domain/score';
import { useLocale } from '@/lib/i18n/client';

export type ScoreSize = 'sm' | 'md' | 'lg' | 'xl';
export type ScoreTone = 'mine' | 'other' | 'contraponto' | 'conflict';

export interface ScoreProps {
  value: number | null;
  size?: ScoreSize;
  tone?: ScoreTone;
  emptySymbol?: string;
  className?: string;
}

const sizeClasses: Record<ScoreSize, string> = {
  sm: 'text-sub',
  md: 'text-headline',
  lg: 'text-score-lg',
  xl: 'text-score-xl',
};

const toneClasses: Record<ScoreTone, string> = {
  mine: 'text-agulha',
  other: 'text-papel',
  contraponto: 'text-contraponto',
  conflict: 'text-atrito',
};

export function Score({
  value,
  size = 'md',
  tone = 'other',
  emptySymbol = SCORE_EMPTY_SYMBOL,
  className = '',
}: ScoreProps) {
  const locale = useLocale();
  const displayValue = value === null ? emptySymbol : formatScore(value);
  const ariaLabel = formatScoreAriaLabel(value, locale);
  const colorClass = value === null ? 'text-encarte' : toneClasses[tone];

  return (
    <span
      className={[
        'display-condensed inline-block align-baseline',
        sizeClasses[size],
        colorClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="sr-only">{ariaLabel}</span>
      <span aria-hidden="true">{displayValue}</span>
    </span>
  );
}
