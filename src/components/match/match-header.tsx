import Link from 'next/link';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { MatchNumber } from '@/components/match/match-number';
import { Avatar } from '@/components/ui/avatar';
import type { MatchSummary } from '@/lib/data/match';
import {
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMeanAbsDiff,
  getMatchPhraseKey,
  MATCH_MIN_COMMON_ALBUMS,
} from '@/lib/domain/match';
import { buildCardDownloadFilename } from '@/lib/domain/retention';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface MatchHeaderProps {
  viewer: {
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string | null;
  };
  target: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string | null;
  };
  summary: MatchSummary;
  maxClashDiff: number | null;
  locale: Locale;
}

export function MatchHeader({ viewer, target, summary, maxClashDiff, locale }: MatchHeaderProps) {
  const t = getTranslator(locale, 'match');
  const hasFullMatch = summary.finalMatch !== null && summary.confidence !== null;
  const hasGenreAffinityOnly =
    !hasFullMatch && summary.genreAffinityOnly && summary.sGenero !== null;
  const missingToUnlock = Math.max(0, MATCH_MIN_COMMON_ALBUMS - summary.commonCount);
  const phraseKey = hasFullMatch ? getMatchPhraseKey(summary.finalMatch, maxClashDiff) : null;
  const meanDiffLabel = formatMeanAbsDiff(summary.meanAbsDiff, locale);

  return (
    <div className="space-y-4">
      <Link
        href={`/u/${target.username}`}
        className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
      >
        <span aria-hidden="true">‹</span>
        <span className="sr-only">{t('backToProfileSr')} </span>
        <span>{target.displayName}</span>
      </Link>

      <header className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3.5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex shrink-0 items-center -space-x-2.5" aria-hidden="true">
              <Avatar
                name={viewer.displayName}
                src={viewer.avatarUrl}
                color={viewer.avatarColor}
                size="md"
                decorative
                className="ring-2 ring-vinil"
              />
              <Avatar
                name={target.displayName}
                src={target.avatarUrl}
                color={target.avatarColor}
                size="md"
                decorative
                className="ring-2 ring-vinil"
              />
            </div>

            <h1 className="display-condensed min-w-0 truncate text-title text-papel sm:text-headline">
              {t('youAndUser', { name: target.displayName })}
            </h1>
          </div>

          {hasFullMatch || hasGenreAffinityOnly ? (
            <ShareCardButton
              cardUrl={`/api/cards/match/${target.username}`}
              filename={buildCardDownloadFilename('match', target.username)}
              shareTitle={t('shareTitle', { name: target.displayName })}
              shareText={t('shareText', { name: target.displayName })}
              compactOnMobile
            />
          ) : null}
        </div>

        {hasFullMatch ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <MatchNumber value={summary.finalMatch} size="lg" mode="match" />

              <div className="min-w-0 flex-1 space-y-1">
                {phraseKey ? (
                  <p className="text-body font-semibold text-papel">{t(phraseKey)}</p>
                ) : null}

                <details className="group">
                  <summary className="inline-flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-1.5 text-caption text-encarte transition-colors hover:text-papel">
                    <span className="tabular-nums">
                      {formatCommonAlbumsCount(summary.commonCount, locale)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="underline decoration-encarte/60 underline-offset-4 group-hover:decoration-papel">
                      {t('howItWorksSummary')}
                    </span>
                  </summary>

                  <div className="mt-2 max-w-[62ch] space-y-2 border-l-2 border-linha pl-3.5 text-caption text-encarte">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex rounded-pill border border-contraponto/40 px-2.5 py-0.5 text-caption font-semibold text-contraponto">
                        {formatConfidenceLabel(summary.confidence!, locale)}
                      </span>
                      {meanDiffLabel ? (
                        <span className="text-papel/90">
                          {t('meanDiffSentence', { diff: meanDiffLabel })}
                        </span>
                      ) : null}
                    </div>
                    <p>{t('howItWorksBody')}</p>
                  </div>
                </details>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="display-condensed text-headline text-contraponto">
              {t('missingAlbumsHeading', { count: missingToUnlock })}
            </p>
            <p className="max-w-[58ch] text-body text-encarte">{t('missingAlbumsSubtitle')}</p>

            {/* Decorative progress bar: the heading and count already state the overlap. */}
            <div aria-hidden="true" className="grid max-w-sm grid-cols-3 gap-2 pt-0.5">
              {[0, 1, 2].map((index) => (
                <span
                  key={index}
                  className={[
                    'h-1.5 rounded-pill',
                    index < summary.commonCount ? 'bg-contraponto' : 'bg-linha',
                  ].join(' ')}
                />
              ))}
            </div>

            {hasGenreAffinityOnly ? (
              <div className="flex flex-wrap items-baseline gap-3 pt-1">
                <MatchNumber value={summary.sGenero} size="md" mode="genre" />
                <span className="text-caption font-semibold text-contraponto">
                  {t('genreAffinityLabel')}
                </span>
              </div>
            ) : null}

            <details className="group">
              <summary className="inline-flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-1.5 text-caption text-encarte transition-colors hover:text-papel">
                <span className="tabular-nums">
                  {formatCommonAlbumsCount(summary.commonCount, locale)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="underline decoration-encarte/60 underline-offset-4 group-hover:decoration-papel">
                  {t('howItWorksSummary')}
                </span>
              </summary>
              <p className="mt-2 max-w-[62ch] border-l-2 border-linha pl-3.5 text-caption text-encarte">
                {t('howItWorksBody')}
              </p>
            </details>
          </div>
        )}
      </header>
    </div>
  );
}
