import Link from 'next/link';
import { Cover } from '@/components/ui/cover';
import type { ViewerActiveRoundCard } from '@/lib/data/rounds';
import { formatRoundClosesLabel, formatTimeLeftPtBr } from '@/lib/domain/round';
import { isPickerDeadlineExpired } from '@/lib/domain/round-status';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RoundRowProps {
  round: ViewerActiveRoundCard;
  /** The single lime button of the screen goes to the first round that needs the viewer. */
  primary: boolean;
  variant: 'feed' | 'rail';
  locale: Locale;
}

/** One open round as a slim row: small cover, title, deadline and progress, and the action. */
export function RoundRow({ round, primary, variant, locale }: RoundRowProps) {
  const t = getTranslator(locale, 'home');
  const roundHref = `/grupos/${round.groupId}/rodadas/${round.roundNumber}`;

  let deadlineLabel: string | null;
  if (round.actionState === 'needs_pick') {
    deadlineLabel = isPickerDeadlineExpired(round.pickerDeadline)
      ? t('pickerDeadlineExpired')
      : t('pickerDeadlineIn', {
          time: formatTimeLeftPtBr(round.pickerDeadline, undefined, locale),
        });
  } else {
    deadlineLabel = round.closesAt
      ? formatRoundClosesLabel(round.closesAt, undefined, locale)
      : null;
  }

  const cta =
    round.actionState === 'needs_pick'
      ? {
          href: `/buscar?grupo=${round.groupId}&rodada=${round.roundId}`,
          label: t('pickAlbumCta'),
        }
      : round.actionState === 'needs_rating'
        ? { href: `${roundHref}?avaliar=1`, label: t('rateRoundCta') }
        : { href: roundHref, label: t('checkRoundCta') };

  const ctaClass = [
    'relative z-10 inline-flex min-h-11 shrink-0 items-center justify-center rounded-control px-3.5 text-caption font-semibold leading-none transition-colors',
    primary
      ? 'bg-agulha text-vinil hover:bg-agulha/90 active:bg-agulha/80'
      : 'border border-borda-controle bg-vinil text-papel hover:bg-linha',
  ].join(' ');

  return (
    <li
      data-testid="home-round-row"
      data-round-state={round.actionState}
      data-round-id={round.roundId}
      className={[
        'relative flex items-center gap-3 px-4 py-3',
        variant === 'rail' ? 'flex-wrap' : '',
      ].join(' ')}
    >
      <Cover
        src={round.album?.coverUrl ?? null}
        alt=""
        size="xs"
        seed={round.album ? `${round.album.artist}-${round.album.title}` : round.groupName}
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-semibold text-papel">
          {/* The whole row opens the round; the action button sits above this overlay. */}
          <Link
            href={roundHref}
            className="rounded-control after:absolute after:inset-0 after:content-[''] hover:text-agulha"
          >
            {t('roundRowTitle', {
              number: round.roundNumber,
              title: round.album ? round.album.title : round.groupName,
            })}
          </Link>
        </p>
        <p className="truncate text-caption tabular-nums text-encarte">
          {round.actionState === 'needs_pick' ? (
            <>
              {t('roundRowYourTurn')}
              {deadlineLabel ? ` · ${deadlineLabel}` : null}
            </>
          ) : (
            <>
              {deadlineLabel ? `${deadlineLabel} · ` : null}
              {t('roundRowProgress', { rated: round.ratedCount, members: round.memberCount })}
              <span className="sr-only"> {t('roundRowRatedSr')}</span>
              {round.album ? ` · ${round.groupName}` : null}
            </>
          )}
        </p>
      </div>

      <div className={variant === 'rail' ? 'basis-full pl-[3.25rem]' : 'shrink-0'}>
        <Link href={cta.href} className={ctaClass}>
          {cta.label}
        </Link>
      </div>
    </li>
  );
}
