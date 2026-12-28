import { getCoverPlaceholderTone } from '@/lib/ui/cover';
import { coverSrcSet } from '@/lib/ui/cover-image';

export type CoverSize = 'xs' | 'sm' | 'md' | 'lg' | 'full';

type CoverBaseProps = {
  src?: string | null;
  alt: string;
  seed?: string;
  loading?: 'lazy' | 'eager';
  className?: string;
};

export type CoverProps =
  | (CoverBaseProps & {
      size?: Exclude<CoverSize, 'full'>;
      sizes?: never;
    })
  | (CoverBaseProps & {
      size: 'full';
      sizes: string;
    });

const sizeClasses: Record<CoverSize, string> = {
  xs: 'h-10 w-10',
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-28 w-28 sm:h-36 sm:w-36',
  full: 'w-full aspect-square',
};

const fixedSizes: Record<Exclude<CoverSize, 'full'>, string> = {
  xs: '40px',
  sm: '48px',
  md: '64px',
  lg: '(min-width: 640px) 144px, 112px',
};

export function Cover({
  src,
  alt,
  size = 'md',
  sizes,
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
    const srcSet = coverSrcSet(normalizedSrc);
    const resolvedSizes = size === 'full' ? sizes : fixedSizes[size];

    return (
      <div className={frameClass}>
        <img
          sizes={srcSet ? resolvedSizes : undefined}
          srcSet={srcSet}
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
