import Link from 'next/link';
import { MatchNumber } from '@/components/match/match-number';
import type { MatchSummary } from '@/lib/data/match';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMeanAbsDiff,
} from '@/lib/domain/match';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface ProfileMatchCardProps {
  matchSummary: MatchSummary;
  username: string;
  locale: Locale;
  headingId: string;
  className?: string;
}

/** "Match com você" (Contraponto lilac: it is about someone else) with the comparison link. */
export function ProfileMatchCard({
  matchSummary,
  username,
  locale,
  headingId,
  className = '',
}: ProfileMatchCardProps) {
  const t = getTranslator(locale, 'profile');
  const meanDiffLabel = formatMeanAbsDiff(matchSummary.meanAbsDiff, locale);

  return (
    <section
      aria-labelledby={headingId}
      data-testid="profile-match"
      className={[
        'flex flex-wrap items-center justify-between gap-4 border-t border-linha pt-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex min-w-0 items-baseline gap-4">
        <MatchNumber
          value={
            matchSummary.finalMatch !== null
              ? matchSummary.finalMatch
              : matchSummary.genreAffinityOnly
                ? matchSummary.sGenero
                : null
          }
          size="lg"
          mode={matchSummary.finalMatch !== null ? 'match' : 'genre'}
        />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-body font-semibold text-papel">
              {matchSummary.finalMatch !== null
                ? t('matchWithYouHeading')
                : matchSummary.genreAffinityOnly
                  ? t('genreAffinityHeading')
                  : t('matchWithYouHeading')}
            </h2>
            {matchSummary.confidence ? (
              <span className="rounded-pill border border-contraponto/40 px-2 py-0.5 text-[0.75rem] font-semibold text-contraponto">
                {formatConfidenceLabel(matchSummary.confidence, locale)}
              </span>
            ) : null}
          </div>

          <p className="text-caption tabular-nums text-encarte">
            {matchSummary.finalMatch !== null && meanDiffLabel
              ? `${formatCommonAlbumsCount(matchSummary.commonCount, locale)} — ${meanDiffLabel}`
              : formatCommonAlbumsCount(matchSummary.commonCount, locale)}
          </p>
        </div>
      </div>

      <Link
        href={`/match/${username}`}
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
      >
        {t('viewComparisonCta')}
      </Link>
    </section>
  );
}
