import Link from 'next/link';
import { ShareCardButton } from '@/components/cards/share-card-button';
import { MatchNumber } from '@/components/match/match-number';
import { ScoreDistribution } from '@/components/profile/score-distribution';
import { PolemicaBlock } from '@/components/social/polemica-block';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import type { GroupRetrospectiveData, PersonalRetrospectiveData } from '@/lib/data/retention';
import {
  buildCardDownloadFilename,
  formatRetroPeriodLabel,
  formatRetroPeriodTabLabel,
  RETRO_PERIODS,
  type RetroPeriod,
} from '@/lib/domain/retention';
import { formatAverageScore } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';

type RetrospectiveViewProps =
  | {
      mode: 'personal';
      basePath: string;
      ownerLabel: string;
      period: RetroPeriod;
      data: PersonalRetrospectiveData;
    }
  | {
      mode: 'group';
      basePath: string;
      groupId: string;
      groupName: string;
      period: RetroPeriod;
      data: GroupRetrospectiveData;
    };

export async function RetrospectiveView(props: RetrospectiveViewProps) {
  const { mode, basePath, period, data } = props;
  const locale = await getLocale();
  const t = getTranslator(locale, 'retrospective');
  const periodLabel = formatRetroPeriodLabel(period, undefined, locale);
  const periodLabelForSentence =
    period === 'mes' && locale === 'en' ? periodLabel : periodLabel.toLowerCase();
  const scoreTone = mode === 'personal' ? 'mine' : 'contraponto';
  const distTone = mode === 'personal' ? 'mine' : 'other';
  const ownerLabel = mode === 'personal' ? props.ownerLabel : props.groupName;

  const cardUrl =
    mode === 'group'
      ? `/api/cards/retrospectiva?periodo=${period}&grupo=${props.groupId}`
      : `/api/cards/retrospectiva?periodo=${period}`;

  const cardFilename = buildCardDownloadFilename(
    'retrospectiva',
    mode === 'group' ? `${props.groupName}-${period}` : period,
  );

  const reviewCountLabel =
    mode === 'personal'
      ? t('personalReviewCountLabel', { count: data.reviewCount })
      : t('groupReviewCountLabel', { count: data.reviewCount });

  return (
    <TranslationsProvider namespaces={['cards', 'social']}>
      <div className="space-y-8">
        <header className="space-y-4">
          {mode === 'group' ? (
            <Link
              href={`/grupos/${props.groupId}`}
              className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
            >
              {t('backToGroup', { groupName: props.groupName })}
            </Link>
          ) : (
            <Link
              href="/perfil"
              className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
            >
              {t('backToProfile')}
            </Link>
          )}

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="display-condensed text-headline text-papel">
                {mode === 'group'
                  ? t('headingGroup', { groupName: props.groupName })
                  : t('headingPersonal')}
              </h1>
              <p className="text-body text-encarte">{periodLabel}</p>
            </div>

            {data.reviewCount > 0 ? (
              <ShareCardButton
                cardUrl={cardUrl}
                filename={cardFilename}
                shareTitle={
                  mode === 'group'
                    ? t('shareTitleGroup', { groupName: props.groupName, period: periodLabel })
                    : t('shareTitlePersonal', { period: periodLabel })
                }
                shareText={t('shareText', { period: periodLabel })}
              />
            ) : null}
          </div>

          <nav
            aria-label={t('periodNavAria')}
            className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-linha [scrollbar-width:none] sm:gap-2 [&>a]:shrink-0"
          >
            {RETRO_PERIODS.map((p) => {
              const isActive = p === period;
              return (
                <Link
                  key={p}
                  href={`${basePath}?periodo=${p}`}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
                    isActive
                      ? 'border-agulha text-papel'
                      : 'border-transparent text-encarte hover:text-papel',
                  ].join(' ')}
                >
                  {formatRetroPeriodTabLabel(p, locale)}
                </Link>
              );
            })}
          </nav>
        </header>

        {data.reviewCount === 0 ? (
          <section className="space-y-4 py-4">
            <h2 className="text-sub font-semibold text-papel">{t('emptyHeading')}</h2>
            <p className="max-w-[58ch] text-body text-encarte">
              {mode === 'personal'
                ? t('emptyPersonal', { period: periodLabelForSentence })
                : t('emptyGroup', { groupName: props.groupName, period: periodLabelForSentence })}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={mode === 'group' ? `/buscar?grupo=${props.groupId}` : '/buscar'}
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
              >
                {mode === 'group' ? t('emptyCtaGroup') : t('emptyCtaPersonal')}
              </Link>
              {period !== 'tudo' ? (
                <Link
                  href={`${basePath}?periodo=tudo`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
                >
                  {t('viewAllTimeCta')}
                </Link>
              ) : null}
            </div>
          </section>
        ) : (
          <>
            {/* Headline stats + ScoreDistribution */}
            <section aria-labelledby="retro-summary-heading" className="space-y-5">
              <h2 id="retro-summary-heading" className="sr-only">
                {t('summaryHeadingSr')}
              </h2>

              <div className="flex flex-wrap items-baseline gap-x-10 gap-y-3">
                <div>
                  <p className="display-condensed text-score-lg tabular-nums text-papel">
                    {data.reviewCount}
                  </p>
                  <p className="text-caption text-encarte">{reviewCountLabel}</p>
                </div>

                <div>
                  <Score
                    value={
                      data.averageScore !== null ? Math.round(data.averageScore * 10) / 10 : null
                    }
                    size="lg"
                    tone={scoreTone}
                  />
                  <p className="text-caption text-encarte">
                    {mode === 'personal' ? t('yourAverageLabel') : t('groupAverageLabel')}
                  </p>
                </div>
              </div>

              <ScoreDistribution
                distribution={data.distribution}
                tone={distTone}
                ownerLabel={ownerLabel}
              />
            </section>

            {/* Best & Worst albums */}
            {data.bestAlbum || data.worstAlbum ? (
              <section
                aria-labelledby="retro-highlights-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <h2 id="retro-highlights-heading" className="text-sub font-semibold text-papel">
                  {t('extremesHeading')}
                </h2>

                <List aria-label={t('extremesListAria')}>
                  {data.bestAlbum ? (
                    <ListRow
                      href={`/album/${data.bestAlbum.albumId}`}
                      leading={
                        <Cover
                          src={data.bestAlbum.coverUrl}
                          alt=""
                          size="sm"
                          seed={`${data.bestAlbum.artist}-${data.bestAlbum.title}`}
                        />
                      }
                      trailing={
                        <Score
                          value={Math.round(data.bestAlbum.score * 10) / 10}
                          size="md"
                          tone={scoreTone}
                        />
                      }
                    >
                      <p className="text-caption font-semibold text-agulha">
                        {t('bestAlbumLabel')}
                      </p>
                      <p className="truncate text-body font-semibold text-papel">
                        {data.bestAlbum.title}
                      </p>
                      <p className="truncate text-caption text-encarte">
                        {data.bestAlbum.artist}
                        {data.bestAlbum.ratingCount !== null
                          ? ` · ${t('ratingCountInline', { count: data.bestAlbum.ratingCount })}`
                          : ''}
                      </p>
                    </ListRow>
                  ) : null}

                  {data.worstAlbum ? (
                    <ListRow
                      href={`/album/${data.worstAlbum.albumId}`}
                      leading={
                        <Cover
                          src={data.worstAlbum.coverUrl}
                          alt=""
                          size="sm"
                          seed={`${data.worstAlbum.artist}-${data.worstAlbum.title}`}
                        />
                      }
                      trailing={
                        <Score
                          value={Math.round(data.worstAlbum.score * 10) / 10}
                          size="md"
                          tone="conflict"
                        />
                      }
                    >
                      <p className="text-caption font-semibold text-atrito">
                        {t('worstAlbumLabel')}
                      </p>
                      <p className="truncate text-body font-semibold text-papel">
                        {data.worstAlbum.title}
                      </p>
                      <p className="truncate text-caption text-encarte">
                        {data.worstAlbum.artist}
                        {data.worstAlbum.ratingCount !== null
                          ? ` · ${t('ratingCountInline', { count: data.worstAlbum.ratingCount })}`
                          : ''}
                      </p>
                    </ListRow>
                  ) : null}
                </List>
              </section>
            ) : null}

            {/* Personal: top match in period */}
            {mode === 'personal' && data.topMatch ? (
              <section
                aria-labelledby="retro-match-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <h2 id="retro-match-heading" className="text-sub font-semibold text-papel">
                  {t('topMatchHeading')}
                </h2>

                <List aria-label={t('topMatchListAria')}>
                  <ListRow
                    href={`/match/${data.topMatch.username}`}
                    leading={
                      <Avatar
                        name={data.topMatch.displayName}
                        src={data.topMatch.avatarUrl}
                        color={data.topMatch.avatarColor}
                        size="md"
                        decorative
                      />
                    }
                    trailing={<MatchNumber value={data.topMatch.finalMatch} size="md" />}
                  >
                    <p className="truncate text-body font-semibold text-papel">
                      {data.topMatch.displayName}
                    </p>
                    <p className="truncate text-caption text-encarte">
                      @{data.topMatch.username} ·{' '}
                      {t('topMatchSharedInPeriod', { count: data.topMatch.sharedInPeriod })}
                    </p>
                  </ListRow>
                </List>
              </section>
            ) : null}

            {/* Group: most active member, polêmica, and round results */}
            {mode === 'group' && data.mostActiveMember ? (
              <section
                aria-labelledby="retro-active-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <h2 id="retro-active-heading" className="text-sub font-semibold text-papel">
                  {t('mostActiveHeading')}
                </h2>

                <List aria-label={t('mostActiveListAria')}>
                  <ListRow
                    href={`/u/${data.mostActiveMember.username}`}
                    leading={
                      <Avatar
                        name={data.mostActiveMember.displayName}
                        src={data.mostActiveMember.avatarUrl}
                        color={data.mostActiveMember.avatarColor}
                        size="md"
                        decorative
                      />
                    }
                    trailing={
                      <div className="text-right">
                        <p className="display-condensed text-title tabular-nums text-contraponto">
                          {data.mostActiveMember.reviewCount}
                        </p>
                        <p className="text-[0.75rem] text-encarte">
                          {t('avgInline', {
                            score: formatAverageScore(data.mostActiveMember.avgScore),
                          })}
                        </p>
                      </div>
                    }
                  >
                    <p className="truncate text-body font-semibold text-papel">
                      {data.mostActiveMember.displayName}
                    </p>
                    <p className="truncate text-caption text-encarte">
                      @{data.mostActiveMember.username}
                    </p>
                  </ListRow>
                </List>
              </section>
            ) : null}

            {mode === 'group' && data.polemica ? (
              <section
                aria-labelledby="retro-polemica-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <h2 id="retro-polemica-heading" className="text-sub font-semibold text-papel">
                  {t('polemicaHeading')}
                </h2>
                <PolemicaBlock polemica={data.polemica} groupId={props.groupId} variant="group" />
              </section>
            ) : null}

            {mode === 'group' && data.roundResults.length > 0 ? (
              <section
                aria-labelledby="retro-rounds-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <h2 id="retro-rounds-heading" className="text-sub font-semibold text-papel">
                  {t('closedRoundsHeading')}
                </h2>

                <List aria-label={t('closedRoundsListAria')}>
                  {data.roundResults.map((round) => (
                    <ListRow
                      key={round.roundId}
                      href={`/grupos/${props.groupId}/rodadas/${round.number}`}
                      leading={
                        <Cover
                          src={round.coverUrl}
                          alt=""
                          size="sm"
                          seed={`${round.artist}-${round.title}`}
                        />
                      }
                      trailing={
                        round.averageScore !== null ? (
                          <Score
                            value={Math.round(round.averageScore * 10) / 10}
                            size="md"
                            tone="contraponto"
                          />
                        ) : null
                      }
                    >
                      <p className="text-caption font-semibold tabular-nums text-encarte">
                        {t('roundNumberLabel', { number: round.number })}
                      </p>
                      <p className="truncate text-body font-semibold text-papel">{round.title}</p>
                      <p className="truncate text-caption text-encarte">
                        {round.artist}
                        {round.pickerDisplayName
                          ? ` · ${t('pickedByInline', { name: round.pickerDisplayName })}`
                          : ''}
                      </p>
                    </ListRow>
                  ))}
                </List>
              </section>
            ) : null}

            {/* Top genres */}
            {data.topGenres.length > 0 ? (
              <section
                aria-labelledby="retro-genres-heading"
                className="space-y-3 border-t border-linha pt-6"
              >
                <h2 id="retro-genres-heading" className="text-sub font-semibold text-papel">
                  {t('topGenresHeading')}
                </h2>

                <List aria-label={t('topGenresListAria')}>
                  {data.topGenres.map((genre) => (
                    <li
                      key={genre.genreId}
                      className="flex items-baseline justify-between gap-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-body font-semibold text-papel">{genre.name}</p>
                        <p className="text-caption tabular-nums text-encarte">
                          {t('genreAlbumCount', { count: genre.albumCount })}
                        </p>
                      </div>
                      <p className="shrink-0 text-caption font-semibold tabular-nums text-encarte">
                        {t('avgInline', { score: formatAverageScore(genre.avgScore) })}
                      </p>
                    </li>
                  ))}
                </List>
              </section>
            ) : null}
          </>
        )}
      </div>
    </TranslationsProvider>
  );
}
