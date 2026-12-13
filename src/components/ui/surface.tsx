import type { HTMLAttributes } from 'react';

export type SurfaceElement = 'div' | 'section' | 'article';
export type SurfacePadding = 'none' | 'sm' | 'md' | 'lg';

export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: SurfaceElement;
  padding?: SurfacePadding;
}

const paddingClasses: Record<SurfacePadding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function Surface({
  as: Component = 'div',
  padding = 'md',
  className = '',
  ...props
}: SurfaceProps) {
  return (
    <Component
      className={['rounded-control border border-linha bg-capa', paddingClasses[padding], className]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}
