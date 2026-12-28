import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import type { GroupMemberItem } from '@/lib/data/groups';
import type { RoundPickerSummary } from '@/lib/data/rounds';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface NextPickerSectionProps {
  /** Null when the current picker's profile no longer exists. */
  currentPicker: Pick<RoundPickerSummary, 'id' | 'username' | 'displayName'> | null;
  nextPicker: Pick<
    GroupMemberItem,
    'userId' | 'username' | 'displayName' | 'avatarUrl' | 'avatarColor'
  >;
  viewerId: string;
  locale: Locale;
}

/** Indicações tab: who picks the round album after the current picker. */
export function NextPickerSection({
  currentPicker,
  nextPicker,
  viewerId,
  locale,
}: NextPickerSectionProps) {
  const t = getTranslator(locale, 'groups');

  // Without vars the placeholders stay in the message, so each one can become a link.
  const message =
    nextPicker.userId === viewerId
      ? t('nextPickerYou')
      : currentPicker?.id === viewerId
        ? t('nextPickerAfterYou')
        : t('nextPickerOther');

  return (
    <section
      aria-label={t('nextPickerAria')}
      data-testid="next-picker"
      className="flex items-center gap-3"
    >
      <Avatar
        name={nextPicker.displayName}
        src={nextPicker.avatarUrl}
        color={nextPicker.avatarColor}
        size="sm"
        decorative
      />
      <p className="min-w-0 flex-1 break-words text-caption text-encarte">
        {message.split(/(\{current\}|\{next\})/).map((part) => {
          if (part === '{current}') {
            return (
              <MemberName
                key={part}
                name={currentPicker?.displayName ?? t('fallbackPicker')}
                username={currentPicker?.username ?? null}
              />
            );
          }
          if (part === '{next}') {
            return (
              <MemberName key={part} name={nextPicker.displayName} username={nextPicker.username} />
            );
          }
          return part;
        })}
      </p>
    </section>
  );
}

function MemberName({ name, username }: { name: string; username: string | null }) {
  if (!username) {
    return name;
  }

  // The inline padding grows the touch target to 44px without changing the line height.
  return (
    <Link
      href={`/u/${username}`}
      className="rounded-control py-4 font-semibold text-papel underline decoration-encarte/60 underline-offset-4 transition-colors hover:text-agulha"
    >
      {name}
    </Link>
  );
}
