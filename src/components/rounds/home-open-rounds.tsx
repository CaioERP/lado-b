import Link from 'next/link';
import { RoundRow } from '@/components/rounds/round-row';
import type { ViewerActiveRoundCard } from '@/lib/data/rounds';
import { splitOpenRounds } from '@/lib/domain/home';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';

interface HomeOpenRoundsProps {
  rounds: readonly ViewerActiveRoundCard[];
  /** `feed`: inside the Amigos tab. `rail`: desktop right column, with a visible heading. */
  variant?: 'feed' | 'rail';
  className?: string;
}

export function isActionableRound(round: ViewerActiveRoundCard): boolean {
  return round.actionState === 'needs_pick' || round.actionState === 'needs_rating';
}

/** Open rounds as slim rows on a Capa surface: up to 3, then "+N rodadas" linking to Grupos. */
export async function HomeOpenRounds({
  rounds,
  variant = 'feed',
  className = '',
}: HomeOpenRoundsProps) {
  if (rounds.length === 0) {
    return null;
  }

  const locale = await getLocale();
  const t = getTranslator(locale, 'home');
  const { visible, hiddenCount } = splitOpenRounds(rounds);
  const primaryIndex = visible.findIndex(isActionableRound);
  const headingId = `home-open-rounds-heading-${variant}`;

  return (
    <section
      aria-label={variant === 'feed' ? t('openRoundsAria') : undefined}
      aria-labelledby={variant === 'rail' ? headingId : undefined}
      data-testid={variant === 'rail' ? 'home-rail-rounds' : 'home-open-rounds'}
      className={['overflow-hidden rounded-control border border-linha bg-capa', className]
        .filter(Boolean)
        .join(' ')}
    >
      {variant === 'rail' ? (
        <h2 id={headingId} className="px-4 pb-0.5 pt-4 text-sub font-semibold text-papel">
          {t('openRoundsAria')}
        </h2>
      ) : null}
      <ul className="divide-y divide-linha">
        {visible.map((round, index) => (
          <RoundRow
            key={round.roundId}
            round={round}
            primary={index === primaryIndex}
            variant={variant}
            locale={locale}
          />
        ))}
      </ul>
      {hiddenCount > 0 ? (
        <Link
          href="/grupos"
          className="flex min-h-11 items-center border-t border-linha px-4 text-caption font-semibold text-encarte transition-colors hover:bg-linha/50 hover:text-papel"
        >
          {t('moreRounds', { count: hiddenCount })}
        </Link>
      ) : null}
    </section>
  );
}
