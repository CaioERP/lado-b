'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { useTranslations } from '@/lib/i18n/client';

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

export function SkeletonRegion({ label, className = '', children }: SkeletonRegionProps) {
  const t = useTranslations('common');
  const resolvedLabel = label ?? t('loading');

  return (
    <section aria-busy="true" aria-label={resolvedLabel} className={className || undefined}>
      <span role="status" className="sr-only">
        {resolvedLabel}
      </span>
      {children}
    </section>
  );
}
