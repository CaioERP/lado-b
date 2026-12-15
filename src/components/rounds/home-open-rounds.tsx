import Link from 'next/link';
import { RoundHowItWorks } from '@/components/rounds/round-how-it-works';
import { Cover } from '@/components/ui/cover';
import { Surface } from '@/components/ui/surface';
import type { ViewerActiveRoundCard } from '@/lib/data/rounds';
import {
  formatRoundClosesLabel,
  formatRoundProgressLabel,
  formatTimeLeftPtBr,
  isPickerDeadlineExpired,
} from '@/lib/domain/round';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface HomeOpenRoundsProps {
  rounds: readonly ViewerActiveRoundCard[];
}

export async function HomeOpenRounds({ rounds }: HomeOpenRoundsProps) {
  if (rounds.length === 0) {
    return null;
  }

  const locale = await getLocale();
  const t = getTranslator(locale, 'home');

  const firstActionableIndex = rounds.findIndex(
    (round) => round.actionState === 'needs_pick' || round.actionState === 'needs_rating',
  );

  return (
    <section aria-label={t('openRoundsAria')} data-testid="home-open-rounds" className="space-y-3">
      {rounds.map((round, index) => {
        const usePrimaryTone = index === firstActionableIndex;

        const deadlineLabel =
          round.actionState === 'needs_pick'
            ? isPickerDeadlineExpired(round.pickerDeadline)
              ? t('pickerDeadlineExpired')
              : t('pickerDeadlineIn', {
                  time: formatTimeLeftPtBr(round.pickerDeadline, undefined, locale),
                })
            : round.closesAt
              ? formatRoundClosesLabel(round.closesAt, undefined, locale)
              : null;

        const ctaClass = usePrimaryTone
          ? 'inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80'
          : 'inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha';

        return (
          <Surface
            key={round.roundId}
            as="article"
            data-testid="home-round-card"
            data-round-state={round.actionState}
            data-round-id={round.roundId}
            className="space-y-3.5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="display-condensed text-title text-papel">
                {t('roundCardTitle', { number: round.roundNumber, groupName: round.groupName })}
              </h2>
              {deadlineLabel ? (
                <span className="text-caption tabular-nums text-encarte">{deadlineLabel}</span>
              ) : null}
            </div>

            {round.actionState === 'needs_pick' ? (
              <div className="space-y-3">
                <p className="text-body text-papel">{t('yourTurnToPick')}</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href={`/buscar?grupo=${round.groupId}&rodada=${round.roundId}`}
                    className={ctaClass}
                  >
                    {t('pickAlbumCta')}
                  </Link>
                </div>
              </div>
            ) : round.album ? (
              <div className="space-y-3.5">
                <Link
                  href={`/grupos/${round.groupId}/rodadas/${round.roundNumber}`}
                  className="group flex items-start gap-3.5 rounded-control"
                >
                  <Cover
                    src={round.album.coverUrl}
                    alt=""
                    size="md"
                    seed={`${round.album.artist}-${round.album.title}`}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {round.album.title}
                    </p>
                    <p className="truncate text-caption text-encarte">{round.album.artist}</p>
                    <p className="pt-1 text-caption font-semibold tabular-nums text-papel">
                      {formatRoundProgressLabel(round.ratedCount, round.memberCount, locale)}
                    </p>
                  </div>
                </Link>

                <div className="flex flex-wrap items-center gap-2.5">
                  {round.actionState === 'needs_rating' ? (
                    <Link
                      href={`/grupos/${round.groupId}/rodadas/${round.roundNumber}?avaliar=1`}
                      className={ctaClass}
                    >
                      {t('rateRoundCta')}
                    </Link>
                  ) : (
                    <Link
                      href={`/grupos/${round.groupId}/rodadas/${round.roundNumber}`}
                      className={ctaClass}
                    >
                      {t('checkRoundCta')}
                    </Link>
                  )}
                </div>
              </div>
            ) : null}

            {index === 0 ? <RoundHowItWorks /> : null}
          </Surface>
        );
      })}
    </section>
  );
}
