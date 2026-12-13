import type { HTMLAttributes, ReactNode } from 'react';

export type SkeletonRadius = 'text' | 'cover' | 'control' | 'pill';
export type SkeletonTone = 'capa' | 'linha';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  rounded?: SkeletonRadius;
  tone?: SkeletonTone;
}

const radiusClasses: Record<SkeletonRadius, string> = {
  text: 'rounded',
  cover: 'rounded-cover',
  control: 'rounded-control',
  pill: 'rounded-pill',
};

const toneClasses: Record<SkeletonTone, string> = {
  capa: 'bg-capa',
  linha: 'bg-linha/70',
};

export function Skeleton({
  rounded = 'text',
  tone = 'capa',
  className = '',
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={['motion-safe:animate-pulse', radiusClasses[rounded], toneClasses[tone], className]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}

export interface SkeletonRegionProps {
  label?: string;
  className?: string;
  children: ReactNode;
}

export function SkeletonRegion({
  label = 'Carregando…',
  className = '',
  children,
}: SkeletonRegionProps) {
  return (
    <section aria-busy="true" aria-label={label} className={className || undefined}>
      <span role="status" className="sr-only">
        {label}
      </span>
      {children}
    </section>
  );
}
