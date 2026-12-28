import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import { Score } from '@/components/ui/score';
import type { RetroRoundResult } from '@/lib/data/retention';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RetroRoundsGridProps {
  groupId: string;
  rounds: readonly RetroRoundResult[];
  locale: Locale;
}

export function RetroRoundsGrid({ groupId, rounds, locale }: RetroRoundsGridProps) {
  if (rounds.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'retrospective');

  return (
    <section
      aria-labelledby="retro-rounds-heading"
      data-testid="retro-rounds-grid"
      className="space-y-4 border-t border-linha pt-6"
    >
      <h2 id="retro-rounds-heading" className="text-sub font-semibold text-papel">
        {t('closedRoundsHeading')}
      </h2>

      <ul
        aria-label={t('closedRoundsListAria')}
        className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4"
      >
        {rounds.map((round) => (
          <li key={round.roundId} className="min-w-0">
            <Link
              href={`/grupos/${groupId}/rodadas/${round.number}`}
              className="group block min-w-0 rounded-control"
            >
              <Cover
                src={round.coverUrl}
                alt=""
                size="full"
                sizes="(min-width: 640px) 160px, calc(50vw - 26px)"
                seed={`${round.artist}-${round.title}`}
                className="transition-opacity group-hover:opacity-90"
              />

              <div className="mt-1.5">
                {round.averageScore !== null ? (
                  <Score value={Math.round(round.averageScore * 10) / 10} size="sm" tone="other" />
                ) : (
                  <p className="text-caption font-semibold text-encarte">{t('noScores')}</p>
                )}
              </div>

              <p className="mt-0.5 line-clamp-2 text-caption font-semibold leading-snug text-papel transition-colors group-hover:text-agulha">
                {round.title}
              </p>

              {round.pickerDisplayName ? (
                <p className="truncate text-caption text-encarte">
                  {t('byPicker', { name: round.pickerDisplayName })}
                </p>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
