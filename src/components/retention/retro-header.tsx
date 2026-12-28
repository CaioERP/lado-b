import Link from 'next/link';
import { ShareCardButton } from '@/components/cards/share-card-button';
import {
  buildCardDownloadFilename,
  buildRetroHref,
  formatRetroPeriodTabLabel,
  RETRO_PERIODS,
  type RetroNeighbors,
  type RetroPeriod,
} from '@/lib/domain/retention';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

type RetroHeaderProps = (
  | {
      mode: 'personal';
      basePath: string;
    }
  | {
      mode: 'group';
      basePath: string;
      groupId: string;
      groupName: string;
    }
) & {
  period: RetroPeriod;
  periodLabel: string;
  emKey: string | null;
  isCurrent: boolean;
  neighbors: RetroNeighbors;
  showShare: boolean;
  locale: Locale;
};

function ChevronIcon({ direction }: { direction: 'prev' | 'next' }) {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d={direction === 'prev' ? 'M10 3.5L5.5 8L10 12.5' : 'M6 3.5L10.5 8L6 12.5'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RetroHeader(props: RetroHeaderProps) {
  const { mode, basePath, period, periodLabel, emKey, isCurrent, neighbors, showShare, locale } =
    props;
  const t = getTranslator(locale, 'retrospective');

  const cardParams = new URLSearchParams({ periodo: period });
  if (!isCurrent && emKey) {
    cardParams.set('em', emKey);
  }
  if (mode === 'group') {
    cardParams.set('grupo', props.groupId);
  }
  const cardUrl = `/api/cards/retrospectiva?${cardParams.toString()}`;

  const filenameSlug =
    mode === 'group'
      ? `${props.groupName}-${period}${!isCurrent && emKey ? `-${emKey}` : ''}`
      : `${period}${!isCurrent && emKey ? `-${emKey}` : ''}`;
  const cardFilename = buildCardDownloadFilename('retrospectiva', filenameSlug);

  const prevHref = neighbors.prev ? buildRetroHref(basePath, { period, em: neighbors.prev }) : null;
  const nextHref = neighbors.next
    ? buildRetroHref(basePath, {
        period,
        em: neighbors.nextIsCurrent ? null : neighbors.next,
      })
    : null;

  return (
    <header className="space-y-4">
      {mode === 'group' ? (
        <Link
          href={`/grupos/${props.groupId}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
        >
          <span aria-hidden="true">‹</span>
          <span className="sr-only">{t('backToGroupSr')} </span>
          <span>{props.groupName}</span>
        </Link>
      ) : (
        <Link
          href="/perfil"
          className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
        >
          <span aria-hidden="true">‹</span>
          <span>{t('backToProfile')}</span>
        </Link>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display-condensed text-headline text-papel">
          {mode === 'group' ? t('headingGroupTitle') : t('headingPersonal')}
        </h1>

        {showShare ? (
          <ShareCardButton
            cardUrl={cardUrl}
            filename={cardFilename}
            shareTitle={
              mode === 'group'
                ? t('shareTitleGroup', { groupName: props.groupName, period: periodLabel })
                : t('shareTitlePersonal', { period: periodLabel })
            }
            shareText={t('shareText', { period: periodLabel })}
            compactOnMobile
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
              href={buildRetroHref(basePath, { period: p })}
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

      {period !== 'tudo' ? (
        <nav
          aria-label={t('periodStepNavAria')}
          className="flex items-center justify-between gap-3 border-b border-linha pb-2"
        >
          {prevHref ? (
            <Link
              href={prevHref}
              aria-label={t('periodPrevAria')}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-borda-controle text-papel transition-colors hover:border-papel hover:bg-capa"
            >
              <ChevronIcon direction="prev" />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={t('periodPrevAria')}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-linha text-encarte/40"
            >
              <ChevronIcon direction="prev" />
            </span>
          )}

          <span className="text-caption font-semibold text-papel">{periodLabel}</span>

          {nextHref ? (
            <Link
              href={nextHref}
              aria-label={t('periodNextAria')}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-borda-controle text-papel transition-colors hover:border-papel hover:bg-capa"
            >
              <ChevronIcon direction="next" />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={t('periodNextAria')}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-linha text-encarte/40"
            >
              <ChevronIcon direction="next" />
            </span>
          )}
        </nav>
      ) : null}
    </header>
  );
}
