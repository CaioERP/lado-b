import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import type { GroupMemberItem } from '@/lib/data/groups';
import type { GroupRoundListItem } from '@/lib/data/rounds';
import { buildPickerOrder, type PickerOrderStatus } from '@/lib/domain/group-page';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface GroupPickerOrderProps {
  members: readonly GroupMemberItem[];
  currentRound: GroupRoundListItem | null;
  viewerId: string;
  locale: Locale;
}

type GroupsTranslator = ReturnType<typeof getTranslator<'groups'>>;

function formatStatusLabel(status: PickerOrderStatus, t: GroupsTranslator): string | null {
  switch (status) {
    case 'picking':
      return t('pickerOrderPicking');
    case 'picked':
      return t('pickerOrderPicked');
    case 'next':
      return t('pickerOrderUpNext');
    case null:
      return null;
  }
}

/**
 * Collapsible round-picking rotation order visible to every member on the Rounds tab when
 * rounds are enabled and the group has at least two members.
 */
export function GroupPickerOrder({
  members,
  currentRound,
  viewerId,
  locale,
}: GroupPickerOrderProps) {
  const order = buildPickerOrder(
    members,
    currentRound
      ? {
          state: currentRound.state,
          pickerId: currentRound.picker?.id ?? null,
          pickerRotationOrder: currentRound.pickerRotationOrder,
        }
      : null,
  );

  if (order.length < 2) {
    return null;
  }

  const t = getTranslator(locale, 'groups');
  const nextEntry = order.find((entry) => entry.status === 'next') ?? null;
  const nextSummary = nextEntry
    ? nextEntry.member.userId === viewerId
      ? t('pickerOrderNextYou')
      : t('pickerOrderNext', { name: nextEntry.member.displayName })
    : null;

  return (
    <details data-testid="group-picker-order" className="group border-b border-linha pb-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-control py-2 text-caption transition-colors hover:text-papel [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <span className="font-semibold text-papel">{t('pickerOrderHeading')}</span>
          {nextSummary ? <span className="text-encarte">{nextSummary}</span> : null}
        </span>
        <span
          aria-hidden="true"
          className="shrink-0 text-body text-encarte transition-transform motion-reduce:transition-none group-open:rotate-180"
        >
          ▾
        </span>
      </summary>

      <ol
        aria-label={t('pickerOrderHeading')}
        className="divide-y divide-linha border-t border-linha"
      >
        {order.map(({ member, position, status }) => {
          const isSelf = member.userId === viewerId;
          const statusLabel = formatStatusLabel(status, t);
          const statusClass =
            status === 'picking'
              ? 'font-semibold text-papel'
              : status === 'next'
                ? 'font-semibold text-contraponto'
                : 'text-encarte';

          return (
            <li key={member.userId} className="flex min-h-11 items-center gap-3 py-1.5">
              <span className="w-5 shrink-0 text-right text-caption font-semibold tabular-nums text-encarte">
                {position}
              </span>

              <Link
                href={`/u/${member.username}`}
                className="group/member flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-control"
              >
                <Avatar
                  name={member.displayName}
                  src={member.avatarUrl}
                  color={member.avatarColor}
                  size="sm"
                  decorative
                />
                <span className="truncate text-body font-semibold text-papel transition-colors group-hover/member:text-agulha">
                  {member.displayName}
                </span>
              </Link>

              {isSelf ? (
                <span className="shrink-0 text-caption font-semibold text-agulha">
                  {t('pickerOrderYou')}
                </span>
              ) : null}

              {statusLabel ? (
                <span className={`shrink-0 text-caption ${statusClass}`}>{statusLabel}</span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
