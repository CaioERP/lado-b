'use client';

import { useMemo } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { computeFaceRulerLayout, type FaceRulerInputPoint } from '@/lib/domain/round';
import { formatScore } from '@/lib/domain/score';
import { useLocale, useTranslations } from '@/lib/i18n/client';

export interface FaceRulerProps {
  points: readonly FaceRulerInputPoint[];
  mean: number | null;
  stdDev: number | null;
  groupName: string;
}

const FACE_STEP_PX = 32;

/**
 * Dynamic relevant-range score ruler showing each rater's avatar at their score position,
 * an Agulha ring on the signed-in viewer, and a vertical Contraponto line on the group mean.
 * Each face has an accessible label ("Nina, 9.0") alongside a screen-reader list alternative.
 */
export function FaceRuler({ points, mean, stdDev, groupName }: FaceRulerProps) {
  const locale = useLocale();
  const t = useTranslations('rounds');

  const layout = useMemo(
    () => computeFaceRulerLayout(points, mean, stdDev, locale),
    [points, mean, stdDev, locale],
  );

  const sortedForList = useMemo(
    () => [...layout.points].sort((a, b) => b.score - a.score),
    [layout.points],
  );

  if (layout.points.length === 0) {
    return null;
  }

  const plotHeightPx = Math.max(48, layout.maxStack * FACE_STEP_PX + 16);
  const span = layout.axisMax - layout.axisMin;

  return (
    <div data-testid="round-face-ruler" className="space-y-1.5">
      {/* Screen-reader summary & ordered list alternative */}
      <p className="sr-only">{layout.summaryText}</p>
      <ul className="sr-only" aria-label={t('faceRulerListAria', { group: groupName })}>
        {sortedForList.map((point) => {
          const scoreLabel = formatScore(point.score);
          const itemText = point.isViewer
            ? t('faceRulerViewerItemLabel', { name: point.displayName, score: scoreLabel })
            : t('faceRulerItemLabel', { name: point.displayName, score: scoreLabel });
          return <li key={point.id}>{itemText}</li>;
        })}
      </ul>

      {/* Visual ruler */}
      <div role="group" aria-label={t('faceRulerAria')} className="px-3.5 pt-2">
        <div className="relative w-full" style={{ height: `${plotHeightPx}px` }}>
          {/* Axis line */}
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px bg-linha" />

          {/* Tick marks */}
          {layout.ticks.map((tick) => {
            const leftPct = span > 0 ? ((tick - layout.axisMin) / span) * 100 : 0;
            return (
              <div
                key={tick}
                aria-hidden="true"
                className="absolute bottom-0 h-1.5 w-px -translate-x-1/2 bg-linha"
                style={{ left: `${leftPct}%` }}
              />
            );
          })}

          {/* Contraponto vertical mean marker */}
          {layout.meanPercent !== null ? (
            <div
              aria-hidden="true"
              data-testid="face-ruler-mean-line"
              className="absolute bottom-0 top-0 w-0.5 -translate-x-1/2 bg-contraponto/80"
              style={{ left: `${layout.meanPercent}%` }}
            />
          ) : null}

          {/* Member avatars */}
          {layout.points.map((point) => {
            const bottomPx = 8 + point.stackIndex * FACE_STEP_PX;
            const scoreLabel = formatScore(point.score);
            const accessibleLabel = point.isViewer
              ? t('faceRulerViewerItemLabel', { name: point.displayName, score: scoreLabel })
              : t('faceRulerItemLabel', { name: point.displayName, score: scoreLabel });

            return (
              <div
                key={point.id}
                role="img"
                aria-label={accessibleLabel}
                title={accessibleLabel}
                data-ruler-score={point.score}
                data-ruler-viewer={point.isViewer ? 'true' : undefined}
                className={['absolute -translate-x-1/2', point.isViewer ? 'z-10' : 'z-0'].join(' ')}
                style={{
                  left: `${point.xPercent}%`,
                  bottom: `${bottomPx}px`,
                }}
              >
                <Avatar
                  name={point.displayName}
                  src={point.avatarUrl}
                  color={point.avatarColor}
                  size="sm"
                  decorative
                  className={
                    point.isViewer
                      ? 'ring-2 ring-agulha ring-offset-2 ring-offset-capa'
                      : 'ring-2 ring-capa'
                  }
                />
              </div>
            );
          })}
        </div>

        {/* Numeric axis labels */}
        <div aria-hidden="true" className="relative mt-2 h-4 w-full">
          {layout.ticks.map((tick) => {
            const leftPct = span > 0 ? ((tick - layout.axisMin) / span) * 100 : 0;
            return (
              <span
                key={tick}
                className="absolute -translate-x-1/2 text-[0.75rem] leading-none tabular-nums text-encarte"
                style={{ left: `${leftPct}%` }}
              >
                {tick}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
