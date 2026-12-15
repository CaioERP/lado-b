import { formatMatchAriaLabel, formatMatchPercent } from '@/lib/domain/match';
import { getLocale } from '@/lib/i18n/server';

export type MatchNumberSize = 'sm' | 'md' | 'lg' | 'xl';

export interface MatchNumberProps {
  value: number | null;
  size?: MatchNumberSize;
  mode?: 'match' | 'genre';
  className?: string;
}

const sizeClasses: Record<MatchNumberSize, string> = {
  sm: 'text-sub',
  md: 'text-headline',
  lg: 'text-score-lg',
  xl: 'text-score-xl',
};

/**
 * Displays a taste match or genre-affinity percentage in Contraponto purple (#B9A6FF)
 * using Archivo condensed, with an accessible localized label.
 */
export async function MatchNumber({
  value,
  size = 'md',
  mode = 'match',
  className = '',
}: MatchNumberProps) {
  const locale = await getLocale();
  const displayValue = formatMatchPercent(value);
  const ariaLabel = formatMatchAriaLabel(value, mode, locale);
  const colorClass = value === null ? 'text-encarte' : 'text-contraponto';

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
