import {
  formatScoreDistributionBucketRange,
  formatScoreDistributionSummary,
  type ScoreDistributionSummary,
} from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface ScoreDistributionProps {
  distribution: ScoreDistributionSummary;
  tone: 'mine' | 'other';
  ownerLabel: string;
}

export async function ScoreDistribution({
  distribution,
  tone,
  ownerLabel,
}: ScoreDistributionProps) {
  const locale = await getLocale();
  const t = getTranslator(locale, 'profile');
  const barColorClass = tone === 'mine' ? 'bg-agulha' : 'bg-contraponto';
  const summaryText = formatScoreDistributionSummary(
    distribution.buckets,
    distribution.totalCount,
    locale,
  );

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-caption font-semibold text-papel">{t('scoreDistHeading')}</h3>
        <span className="text-caption tabular-nums text-encarte">{t('scoreDistRangeHeader')}</span>
      </div>

      <p className="sr-only">{summaryText}</p>

      <ol
        aria-label={t('scoreDistListAria', { name: ownerLabel })}
        className="grid grid-cols-11 items-end gap-1.5 pt-2 sm:gap-2"
      >
        {distribution.buckets.map((item) => {
          const barHeightPercent = item.count > 0 ? Math.max(12, item.heightPercent) : 0;
          const rangeLabel = formatScoreDistributionBucketRange(item.bucket, locale);
          const itemLabel = t('scoreDistBucketItem', { range: rangeLabel, count: item.count });

          return (
            <li key={item.bucket} title={itemLabel} className="flex flex-col items-center gap-1.5">
              <span className="sr-only">{itemLabel}</span>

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
