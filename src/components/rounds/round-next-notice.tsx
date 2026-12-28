import Link from 'next/link';
import type { NextRoundNotice } from '@/lib/domain/round';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface RoundNextNoticeProps {
  notice: NextRoundNotice | null;
  groupId: string;
  locale?: Locale;
}

/**
 * Compact single-line notice below a closed round's header pointing to the next round
 * (or predicted next picker when the next round row has not been created yet).
 */
export function RoundNextNotice({
  notice,
  groupId,
  locale = DEFAULT_LOCALE,
}: RoundNextNoticeProps) {
  if (!notice) {
    return null;
  }

  const t = getTranslator(locale, 'rounds');

  let leadText: string;
  let actionLabel: string | null = null;
  let href: string | null = null;

  switch (notice.kind) {
    case 'your_turn':
      leadText = t('nextRoundYourTurnLead', { number: notice.roundNumber });
      actionLabel = t('nextRoundYourTurnAction');
      href = `/grupos/${groupId}/rodadas/${notice.roundNumber}`;
      break;
    case 'other_turn':
      leadText = t('nextRoundOtherTurnLead', { name: notice.pickerName });
      actionLabel = t('nextRoundViewAction', { number: notice.roundNumber });
      href = `/grupos/${groupId}/rodadas/${notice.roundNumber}`;
      break;
    case 'waiting_pick':
      leadText = t('nextRoundWaitingPickLead');
      actionLabel = t('nextRoundViewAction', { number: notice.roundNumber });
      href = `/grupos/${groupId}/rodadas/${notice.roundNumber}`;
      break;
    case 'started':
      leadText = t('nextRoundStartedLead', { number: notice.roundNumber });
      actionLabel = t('nextRoundViewAction', { number: notice.roundNumber });
      href = `/grupos/${groupId}/rodadas/${notice.roundNumber}`;
      break;
    case 'predicted':
      leadText = notice.isViewer
        ? t('nextRoundPredictedSelf')
        : t('nextRoundPredictedOther', { name: notice.pickerName });
      break;
  }

  return (
    <div
      data-testid="round-next-notice"
      className={
        href
          ? 'border-y border-linha py-1 text-caption'
          : 'border-y border-linha py-2.5 text-caption'
      }
    >
      <p className="min-w-0 text-encarte">
        <span>{leadText}</span>
        {actionLabel && href ? (
          <>
            <span aria-hidden="true" className="mx-1.5 text-encarte/60">
              ·
            </span>
            <Link
              href={href}
              className="inline-flex min-h-11 items-center font-semibold text-papel underline underline-offset-4 transition-colors hover:text-agulha"
            >
              {actionLabel}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
