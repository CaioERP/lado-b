import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { List } from '@/components/ui/list-row';
import type { SeasonAwardWinner } from '@/lib/data/retention';
import { buildGroupTabHref } from '@/lib/domain/group-page';
import {
  getAwardMeta,
  type AwardKey,
  type SeasonQuarter,
  type SeasonSpec,
} from '@/lib/domain/retention';
import { formatAverageScore, formatDecimal } from '@/lib/domain/score';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface GroupAwardsSectionProps {
  groupId: string;
  viewerId: string;
  selectedSeason: SeasonSpec;
  availableSeasons: SeasonSpec[];
  awards: SeasonAwardWinner[];
}

export async function GroupAwardsSection({
  groupId,
  viewerId,
  selectedSeason,
  availableSeasons,
  awards,
}: GroupAwardsSectionProps) {
  const locale = await getLocale();
  const t = getTranslator(locale, 'groups');

  function getQuarterRange(quarter: SeasonQuarter): string {
    switch (quarter) {
      case 1:
        return t('seasonQuarter1Range');
      case 2:
        return t('seasonQuarter2Range');
      case 3:
        return t('seasonQuarter3Range');
      case 4:
        return t('seasonQuarter4Range');
    }
  }

  function formatLocalizedSeasonLabel(season: SeasonSpec): string {
    return t('seasonLabel', { quarter: season.quarter, year: season.year });
  }

  function formatLocalizedSeasonShort(season: SeasonSpec): string {
    return t('seasonShortLabel', { quarter: season.quarter, year: season.year });
  }

  function getLocalizedAwardText(key: AwardKey): { title: string; explanation: string } {
    switch (key) {
      case 'mao_aberta':
        return { title: t('awardMaoAbertaTitle'), explanation: t('awardMaoAbertaDesc') };
      case 'ouvido_exigente':
        return { title: t('awardOuvidoExigenteTitle'), explanation: t('awardOuvidoExigenteDesc') };
      case 'do_contra':
        return { title: t('awardDoContraTitle'), explanation: t('awardDoContraDesc') };
      case 'mais_pontual':
        return { title: t('awardMaisPontualTitle'), explanation: t('awardMaisPontualDesc') };
      case 'profeta':
        return { title: t('awardProfetaTitle'), explanation: t('awardProfetaDesc') };
      case 'maratonista':
        return { title: t('awardMaratonistaTitle'), explanation: t('awardMaratonistaDesc') };
    }
  }

  function formatLocalizedDuration(hours: number): string {
    const safe = Math.max(0, hours);
    if (safe < 1) {
      const mins = Math.max(1, Math.round(safe * 60));
      return t('awardDurationMinutes', { count: mins });
    }
    if (safe < 48) {
      const rounded = Math.round(safe * 10) / 10;
      return t('awardDurationHours', {
        value: Number.isInteger(rounded) ? String(rounded) : formatDecimal(rounded),
      });
    }
    const days = Math.round((safe / 24) * 10) / 10;
    return t('awardDurationDays', { value: formatDecimal(days) });
  }

  function formatLocalizedAwardMetric(
    key: AwardKey,
    metricValue: number,
    sampleCount: number,
  ): string {
    const safeCount = Math.max(0, Math.trunc(sampleCount));
    switch (key) {
      case 'mao_aberta':
      case 'ouvido_exigente':
        return t('awardMetricAvgAlbums', {
          count: safeCount,
          avg: formatAverageScore(metricValue),
        });
      case 'do_contra':
        return t('awardMetricDiffAlbums', {
          count: safeCount,
          diff: formatDecimal(metricValue),
        });
      case 'mais_pontual':
        return t('awardMetricFastRounds', {
          count: safeCount,
          duration: formatLocalizedDuration(metricValue),
        });
      case 'profeta':
        return t('awardMetricAvgRounds', {
          count: safeCount,
          avg: formatAverageScore(metricValue),
        });
      case 'maratonista':
        return t('awardMetricRatedAlbums', { count: safeCount });
    }
  }

  const selectedSeasonLabel = formatLocalizedSeasonLabel(selectedSeason);

  return (
    <section aria-label={t('awardsSectionAria')} className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="display-condensed text-title text-papel">{selectedSeasonLabel}</h3>
            <p className="text-caption text-encarte">
              {t('seasonRangeSubtitle', {
                range: getQuarterRange(selectedSeason.quarter),
                year: selectedSeason.year,
              })}
            </p>
          </div>
        </div>

        <nav aria-label={t('seasonPickerAria')} className="flex flex-wrap gap-2">
          {availableSeasons.map((season) => {
            const isActive = season.key === selectedSeason.key;
            return (
              <Link
                key={season.key}
                href={buildGroupTabHref(groupId, 'ranking', {
                  temporada: season.key,
                  anchor: 'premios',
                })}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'inline-flex min-h-11 items-center rounded-pill border px-3.5 py-2 text-caption font-semibold tabular-nums transition-colors',
                  isActive
                    ? 'border-agulha bg-capa text-agulha'
                    : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
                ].join(' ')}
              >
                {formatLocalizedSeasonShort(season)}
              </Link>
            );
          })}
        </nav>
      </div>

      {awards.length === 0 ? (
        <div className="space-y-3 border-t border-linha pt-5">
          <p className="max-w-[58ch] text-body text-encarte">
            {t('awardsEmpty', { season: selectedSeasonLabel })}
          </p>
          <Link
            href={`/buscar?grupo=${groupId}`}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-caption font-semibold text-papel transition-colors hover:bg-linha"
          >
            {t('addAlbumToGroupCta')}
          </Link>
        </div>
      ) : (
        <List aria-label={t('awardsWinnersAria', { season: selectedSeasonLabel })}>
          {awards.map((award) => {
            const meta = getAwardMeta(award.awardKey);
            const localizedText = getLocalizedAwardText(award.awardKey);
            const isViewer = award.winner.userId === viewerId;
            const metricText = formatLocalizedAwardMetric(
              award.awardKey,
              award.metricValue,
              award.sampleCount,
            );

            const accentClass = isViewer
              ? 'text-agulha'
              : meta.accent === 'atrito'
                ? 'text-atrito'
                : meta.accent === 'contraponto'
                  ? 'text-contraponto'
                  : 'text-papel';

            return (
              <li
                key={award.awardKey}
                className={[
                  'flex flex-wrap items-center justify-between gap-4 py-4',
                  isViewer ? 'border-l-2 border-agulha pl-3' : '',
                ].join(' ')}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h4 className={`display-condensed text-sub ${accentClass}`}>
                      {localizedText.title}
                    </h4>
                    <span className="text-caption tabular-nums text-encarte">{metricText}</span>
                  </div>
                  <p className="text-caption text-encarte">{localizedText.explanation}</p>
                </div>

                <Link
                  href={`/u/${award.winner.username}`}
                  className="group inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-control px-1.5 py-1 transition-colors hover:bg-capa"
                >
                  <Avatar
                    name={award.winner.displayName}
                    src={award.winner.avatarUrl}
                    color={award.winner.avatarColor}
                    size="sm"
                    decorative
                  />
                  <div className="min-w-0 text-left">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {award.winner.displayName}
                      {isViewer ? (
                        <span className="ml-1.5 text-caption font-normal text-agulha">
                          {t('youParen')}
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-caption text-encarte">@{award.winner.username}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </List>
      )}
    </section>
  );
}
