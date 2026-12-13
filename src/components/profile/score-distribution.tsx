import type { ScoreDistributionSummary } from '@/lib/domain/score';

interface ScoreDistributionProps {
  distribution: ScoreDistributionSummary;
  tone: 'mine' | 'other';
  ownerLabel: string;
}

export function ScoreDistribution({ distribution, tone, ownerLabel }: ScoreDistributionProps) {
  const barColorClass = tone === 'mine' ? 'bg-agulha' : 'bg-contraponto';

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-caption font-semibold text-papel">Distribuição de notas</h3>
        <span className="text-caption tabular-nums text-encarte">0 a 10</span>
      </div>

      <p className="sr-only">{distribution.summaryText}</p>

      <ol
        aria-label={`Distribuição de notas de ${ownerLabel}`}
        className="grid grid-cols-11 items-end gap-1.5 pt-2 sm:gap-2"
      >
        {distribution.buckets.map((item) => {
          const barHeightPercent = item.count > 0 ? Math.max(12, item.heightPercent) : 0;
          const noun = item.count === 1 ? 'disco' : 'discos';

          return (
            <li
              key={item.bucket}
              title={`Nota ${item.rangeLabel}: ${item.count} ${noun}`}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="sr-only">
                Nota {item.rangeLabel}: {item.count} {noun}
              </span>

              <span
                aria-hidden="true"
                className="text-[0.75rem] leading-none tabular-nums text-encarte"
              >
                {item.count > 0 ? item.count : ''}
              </span>

              <div
                aria-hidden="true"
                className="flex h-20 w-full items-end rounded-t-[2px] bg-linha/40"
              >
                {item.count > 0 ? (
                  <div
                    className={`w-full rounded-t-[2px] ${barColorClass}`}
                    style={{ height: `${barHeightPercent}%` }}
                  />
                ) : null}
              </div>

              <span
                aria-hidden="true"
                className="text-caption leading-none tabular-nums text-encarte"
              >
                {item.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
