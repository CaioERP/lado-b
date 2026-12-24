import { getCoverPlaceholderTone } from '@/lib/ui/cover';

export type CoverSize = 'xs' | 'sm' | 'md' | 'lg' | 'full';

export interface CoverProps {
  src?: string | null;
  alt: string;
  size?: CoverSize;
  seed?: string;
  loading?: 'lazy' | 'eager';
  className?: string;
}

const sizeClasses: Record<CoverSize, string> = {
  xs: 'h-10 w-10',
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-28 w-28 sm:h-36 sm:w-36',
  full: 'w-full aspect-square',
};

export function Cover({
  src,
  alt,
  size = 'md',
  seed,
  loading = 'lazy',
  className = '',
}: CoverProps) {
  const normalizedSrc = src?.trim() || null;
  const frameClass = [
    'relative aspect-square shrink-0 overflow-hidden rounded-cover bg-capa',
    sizeClasses[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (normalizedSrc) {
    return (
      <div className={frameClass}>
        <img
          src={normalizedSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          className="block h-full w-full object-cover"
        />
      </div>
    );
  }

  const tone = getCoverPlaceholderTone(seed ?? alt);
  const isDecorative = alt.trim() === '';

  return (
    <div
      role={isDecorative ? undefined : 'img'}
      aria-label={isDecorative ? undefined : alt}
      aria-hidden={isDecorative || undefined}
      className={frameClass}
      style={{ backgroundColor: tone.background }}
    >
      <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="block h-full w-full">
        <circle cx="32" cy="32" r="22" stroke={tone.groove} strokeWidth="1.5" />
        <circle cx="32" cy="32" r="14" stroke={tone.groove} strokeWidth="1" />
        <circle cx="32" cy="32" r="5" fill={tone.center} />
        <circle cx="32" cy="32" r="1.75" fill={tone.background} />
      </svg>
    </div>
  );
}
