import { getInitials, resolveAvatarColor } from '@/lib/ui/avatar';

/** `hero` is the profile header avatar: 96px on the phone, 124px on desktop. */
export type AvatarSize = 'sm' | 'md' | 'lg' | 'hero';

export interface AvatarProps {
  name: string;
  src?: string | null;
  color?: string | null;
  size?: AvatarSize;
  decorative?: boolean;
  className?: string;
}

const sizeClasses: Record<AvatarSize, string> = {
  sm: 'h-7 w-7 text-[0.75rem]',
  md: 'h-10 w-10 text-caption',
  lg: 'h-14 w-14 text-sub',
  hero: 'h-24 w-24 text-headline lg:h-[7.75rem] lg:w-[7.75rem] lg:text-[2.375rem]',
};

export function Avatar({
  name,
  src,
  color,
  size = 'md',
  decorative = false,
  className = '',
}: AvatarProps) {
  const normalizedSrc = src?.trim() || null;
  const baseClass = [
    'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-pill select-none',
    sizeClasses[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (normalizedSrc) {
    return (
      <span className={baseClass} aria-hidden={decorative || undefined}>
        <img
          src={normalizedSrc}
          alt={decorative ? '' : name}
          loading="lazy"
          decoding="async"
          className="block h-full w-full object-cover"
        />
      </span>
    );
  }

  const backgroundColor = resolveAvatarColor(color, name);
  const initials = getInitials(name);

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={`${baseClass} font-semibold leading-none text-vinil`}
      style={{ backgroundColor }}
    >
      {initials}
    </span>
  );
}
