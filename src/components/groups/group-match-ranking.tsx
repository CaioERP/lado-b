import Link from 'next/link';
import { MatchNumber } from '@/components/match/match-number';
import { Avatar } from '@/components/ui/avatar';
import type { GroupMatchRankingItem } from '@/lib/data/match';
import type { MatchConfidence } from '@/lib/domain/match';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface GroupMatchRankingProps {
  ranking: GroupMatchRankingItem[];
  viewerId: string;
  locale: Locale;
}

/** Match block of the Ranking tab: the viewer's matches, then every pair in the group. */
export function GroupMatchRanking({ ranking, viewerId, locale }: GroupMatchRankingProps) {
  const t = getTranslator(locale, 'groups');

  function formatConfidence(confidence: MatchConfidence): string {
    switch (confidence) {
      case 'preliminar':
        return t('confidencePreliminar');
      case 'confiavel':
        return t('confidenceConfiavel');
      case 'solido':
        return t('confidenceSolido');
    }
  }

  if (ranking.length === 0) {
    return <p className="max-w-[56ch] py-2 text-body text-encarte">{t('matchEmpty')}</p>;
  }

  const viewerPairs = ranking.filter(
    (pair) => pair.userA.id === viewerId || pair.userB.id === viewerId,
  );

  return (
    <div className="space-y-6">
      {viewerPairs.length > 0 ? (
        <div className="space-y-2.5">
          <h3 className="text-caption font-semibold text-papel">{t('yourMatchesHeading')}</h3>
          <ul aria-label={t('yourMatchesHeading')} className="flex flex-wrap gap-2">
            {viewerPairs.map((pair) => {
              const other = pair.userA.id === viewerId ? pair.userB : pair.userA;
              return (
                <li key={`${pair.userA.id}-${pair.userB.id}`}>
                  <Link
                    href={`/match/${other.username}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-linha bg-capa px-3 py-1.5 transition-colors hover:border-agulha"
                  >
                    <Avatar
                      name={other.displayName}
                      src={other.avatarUrl}
                      color={other.avatarColor}
                      size="sm"
                      decorative
                    />
                    <span className="text-caption font-semibold text-papel">
                      {other.displayName}
                    </span>
                    <MatchNumber value={pair.finalMatch} size="sm" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-caption font-semibold text-encarte">{t('allPairsHeading')}</h3>

        <ol aria-label={t('matchRankingAria')} className="divide-y divide-linha">
          {ranking.map((pair, index) => {
            const includesViewer = pair.userA.id === viewerId || pair.userB.id === viewerId;
            const firstPerson = pair.userB.id === viewerId ? pair.userB : pair.userA;
            const secondPerson = pair.userB.id === viewerId ? pair.userA : pair.userB;

            const rowInner = (
              <>
                <span className="w-6 shrink-0 text-right text-caption font-semibold tabular-nums text-encarte">
                  {index + 1}
                </span>

                <div className="flex shrink-0 items-center -space-x-2" aria-hidden="true">
                  <Avatar
                    name={firstPerson.displayName}
                    src={firstPerson.avatarUrl}
                    color={firstPerson.avatarColor}
                    size="sm"
                    decorative
                    className="ring-2 ring-vinil"
                  />
                  <Avatar
                    name={secondPerson.displayName}
                    src={secondPerson.avatarUrl}
                    color={secondPerson.avatarColor}
                    size="sm"
                    decorative
                    className="ring-2 ring-vinil"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-papel">
                    {t('pairNames', {
                      first: firstPerson.displayName,
                      second: secondPerson.displayName,
                    })}
                    {includesViewer ? (
                      <span className="ml-2 inline-flex rounded-pill border border-agulha/40 px-2 py-0.5 align-middle text-[0.6875rem] font-semibold text-agulha">
                        {t('youBadge')}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-caption tabular-nums text-encarte">
                    {formatConfidence(pair.confidence)} —{' '}
                    {t('commonAlbumsCount', { count: pair.commonCount })}
                  </p>
                </div>

                <MatchNumber value={pair.finalMatch} size="md" className="shrink-0" />
              </>
            );

            return (
              <li
                key={`${pair.userA.id}-${pair.userB.id}`}
                className={includesViewer ? 'border-l-2 border-agulha pl-2.5' : undefined}
              >
                {includesViewer ? (
                  <Link
                    href={`/match/${secondPerson.username}`}
                    className="group -mx-2 flex min-h-14 items-center gap-3 rounded-control px-2 py-3 transition-colors hover:bg-capa/70 active:bg-capa"
                  >
                    {rowInner}
                  </Link>
                ) : (
                  <div className="flex min-h-14 items-center gap-3 py-3">{rowInner}</div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
