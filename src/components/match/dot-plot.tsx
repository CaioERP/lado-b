import {
  computeDotPlotLayout,
  formatDecimalPtBr,
  type DotPlotInputPoint,
} from '@/lib/domain/match';
import { formatScore } from '@/lib/domain/score';
import { getInitials } from '@/lib/ui/avatar';

export interface DotPlotProps {
  points: readonly DotPlotInputPoint[];
  mean: number | null;
  stdDev: number | null;
  groupName: string;
}

const AXIS_TICKS = [0, 2, 4, 6, 8, 10] as const;
const DOT_STEP_PX = 34;

/**
 * Accessible 0–10 group score dot plot.
 * Viewer dot is rendered in Agulha (#D7F75B); other group members in Contraponto (#B9A6FF)
 * with an avatar-colored ring and initials. Includes a screen-reader text and list alternative.
 */
export function DotPlot({ points, mean, stdDev, groupName }: DotPlotProps) {
  const layout = computeDotPlotLayout(points, mean, stdDev);
  const plotHeightPx = Math.max(56, layout.maxStack * DOT_STEP_PX + 24);

  return (
    <div className="space-y-3" data-testid="group-dot-plot">
      {/* Screen-reader text & structured list alternative */}
      <p className="sr-only">{layout.summaryText}</p>
      <ul className="sr-only" aria-label={`Notas de ${groupName} na escala de 0 a 10`}>
        {layout.points.map((point) => (
          <li key={point.id}>
            {point.isViewer ? `${point.displayName} (você)` : point.displayName}: nota{' '}
            {formatScore(point.score).replace('.', ',')} de 10
          </li>
        ))}
      </ul>

      {/* Visual dot plot */}
      <div aria-hidden="true" className="px-4 pt-3">
        <div className="relative w-full" style={{ height: `${plotHeightPx}px` }}>
          {/* Base 0–10 axis line */}
          <div className="absolute inset-x-0 bottom-0 h-px bg-linha" />

          {/* Subtle tick marks along the axis */}
          {AXIS_TICKS.map((tick) => (
            <div
              key={tick}
              className="absolute bottom-0 h-2 w-px -translate-x-1/2 bg-linha"
              style={{ left: `${tick * 10}%` }}
            />
          ))}

          {/* Group mean vertical indicator */}
          {layout.meanPercent !== null && mean !== null ? (
            <div
              className="absolute bottom-0 top-0 w-px -translate-x-1/2 bg-contraponto/70"
              style={{ left: `${layout.meanPercent}%` }}
            >
              <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[0.6875rem] font-semibold tabular-nums text-contraponto">
                média {formatDecimalPtBr(mean)}
              </span>
            </div>
          ) : null}

          {/* Member dots */}
          {layout.points.map((point) => {
            const bottomPx = 10 + point.stackIndex * DOT_STEP_PX;
            const initials = getInitials(point.displayName);
            const scoreLabel = formatScore(point.score).replace('.', ',');
            const tooltip = point.isViewer
              ? `${point.displayName} (você): ${scoreLabel}`
              : `${point.displayName}: ${scoreLabel}`;

            return (
              <div
                key={point.id}
                title={tooltip}
                className="absolute -translate-x-1/2"
                style={{
                  left: `${point.xPercent}%`,
                  bottom: `${bottomPx}px`,
                }}
              >
                {point.isViewer ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-pill bg-agulha text-[0.6875rem] font-bold leading-none text-vinil ring-2 ring-vinil">
                    {initials}
                  </span>
                ) : (
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-pill bg-contraponto text-[0.6875rem] font-bold leading-none text-vinil ring-2"
                    style={{ boxShadow: `0 0 0 2px ${point.avatarColor}` }}
                  >
                    {initials}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Axis numeric labels */}
        <div className="relative mt-2 h-4 w-full">
          {AXIS_TICKS.map((tick) => (
            <span
              key={tick}
              className="absolute -translate-x-1/2 text-[0.75rem] leading-none tabular-nums text-encarte"
              style={{ left: `${tick * 10}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
      </div>

      {/* Compact visual legend */}
      <div aria-hidden="true" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-caption text-encarte">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-pill bg-agulha" />
          <span>Sua nota</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-pill bg-contraponto" />
          <span>Amigos do grupo</span>
        </span>
        {mean !== null ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-px bg-contraponto" />
            <span>Média</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
