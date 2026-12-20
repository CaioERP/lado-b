import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Surface } from '@/components/ui/surface';
import type { GroupCardStatus, GroupListCardModel } from '@/lib/domain/groups-list';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { GroupCardHero } from './group-card-hero';

interface GroupListCardProps {
  card: GroupListCardModel;
  locale: Locale;
  singleCard?: boolean;
}

type GroupsTranslator = ReturnType<typeof getTranslator<'groups'>>;

const PRIMARY_ACTION_CLASS =
  'relative z-20 inline-flex min-h-11 shrink-0 items-center justify-center rounded-control bg-agulha px-3.5 text-caption font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80';
const NEUTRAL_ACTION_CLASS =
  'relative z-20 inline-flex min-h-11 shrink-0 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 text-caption font-semibold leading-none text-papel transition-colors hover:bg-linha';

/**
 * Group card for `/grupos`:
 * - Hero cover with group name over dark gradient (stretched link for the whole card)
 * - Single-line round/activity status
 * - Per-member progress bar on open rounds (Agulha = you, Contraponto = others, Linha = pending)
 * - Member avatars (up to 4 + "+N") + direct action link (separate sibling, never `<a>` inside `<a>`)
 */
export function GroupListCard({ card, locale, singleCard = false }: GroupListCardProps) {
  const t = getTranslator(locale, 'groups');
  const visibleAvatars = card.memberAvatars.slice(0, 4);
  const overflowCount = Math.max(0, card.memberCount - visibleAvatars.length);

  return (
    <li className="min-w-0">
      <Surface
        as="article"
        padding="none"
        data-testid="group-card"
        data-group-id={card.groupId}
        data-group-status={card.status.kind}
        className="relative flex h-full flex-col transition-colors hover:border-borda-controle/80"
      >
        <GroupCardHero
          groupName={card.name}
          href={card.href}
          coverCandidates={card.coverCandidates}
          singleCard={singleCard}
        />

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div className="space-y-2.5">
            <StatusLine status={card.status} t={t} />

            {card.progress ? (
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={card.progress.memberCount}
                aria-valuenow={card.progress.ratedCount}
                aria-label={card.progress.ariaLabel}
                data-testid="group-card-progress"
                className="flex h-1.5 w-full gap-1"
              >
                {card.progress.segments.map((tone, idx) => (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className={[
                      'h-full flex-1 rounded-cover',
                      tone === 'viewer'
                        ? 'bg-agulha'
                        : tone === 'other'
                          ? 'bg-contraponto'
                          : 'bg-linha',
                    ].join(' ')}
                  />
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center -space-x-2" aria-hidden="true">
              {visibleAvatars.map((member) => (
                <Avatar
                  key={member.id}
                  name={member.displayName}
                  src={member.avatarUrl}
                  color={member.avatarColor}
                  size="sm"
                  decorative
                  className="ring-2 ring-capa"
                />
              ))}
              {overflowCount > 0 ? (
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-vinil text-[0.75rem] font-semibold tabular-nums text-encarte ring-2 ring-capa">
                  +{overflowCount}
                </span>
              ) : null}
            </div>

            {card.action ? (
              <Link
                href={card.action.href}
                data-testid="group-card-action"
                data-primary={card.action.isPrimary ? 'true' : 'false'}
                className={card.action.isPrimary ? PRIMARY_ACTION_CLASS : NEUTRAL_ACTION_CLASS}
              >
                {card.action.kind === 'pick' ? t('listPickAction') : t('listRateAction')}
              </Link>
            ) : null}
          </div>
        </div>
      </Surface>
    </li>
  );
}

function StatusLine({ status, t }: { status: GroupCardStatus; t: GroupsTranslator }) {
  switch (status.kind) {
    case 'needs_pick':
      return (
        <p className="truncate text-caption tabular-nums text-agulha">
          <strong className="font-semibold">{t('listStatusYourPick')}</strong>
          {status.deadlineLabel ? ` · ${status.deadlineLabel}` : null}
        </p>
      );

    case 'needs_rating':
      return (
        <p className="truncate text-caption tabular-nums text-encarte">
          {t('listStatusNeedsRatingPrefix', { number: status.roundNumber })}
          <strong className="font-semibold text-papel">{status.albumTitle}</strong>
          {t('listStatusNeedsRatingSuffix')}
        </p>
      );

    case 'already_rated':
      return (
        <p className="truncate text-caption tabular-nums text-encarte">
          {t('listStatusAlreadyRated', {
            number: status.roundNumber,
            rated: status.ratedCount,
            members: status.memberCount,
          })}
        </p>
      );

    case 'awaiting_other_pick':
      return (
        <p className="truncate text-caption text-encarte">
          {status.pickerName
            ? t('listStatusWaitingPick', { name: status.pickerName })
            : t('listStatusWaitingPickFallback')}
        </p>
      );

    case 'last_revealed':
      return (
        <p className="truncate text-caption tabular-nums text-encarte">
          {status.groupScoreFormatted
            ? t('listStatusLastRoundWithScore', {
                title: status.albumTitle,
                score: status.groupScoreFormatted,
              })
            : t('listStatusLastRound', { title: status.albumTitle })}
        </p>
      );

    case 'indications_only':
      return (
        <p className="truncate text-caption tabular-nums text-encarte">
          {t('listStatusIndications', { count: status.albumCount })}
        </p>
      );

    case 'no_rounds':
      return <p className="truncate text-caption text-encarte">{t('listStatusNoRounds')}</p>;
  }
}
