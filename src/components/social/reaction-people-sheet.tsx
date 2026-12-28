'use client';

import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { List } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { getReactionLabel, REACTIONS, type ReviewReactionSummary } from '@/lib/domain/social';
import { useLocale, useTranslations } from '@/lib/i18n/client';

export interface ReactionPeopleSheetProps {
  open: boolean;
  onClose: () => void;
  reactions: readonly ReviewReactionSummary[];
  viewerId: string;
}

export function ReactionPeopleSheet({
  open,
  onClose,
  reactions,
  viewerId,
}: ReactionPeopleSheetProps) {
  const locale = useLocale();
  const t = useTranslations('social');

  const reactionMap = new Map(reactions.map((item) => [item.kind, item]));
  const usedSections = REACTIONS.map((def) => ({
    def,
    summary: reactionMap.get(def.kind),
  })).filter(
    (entry): entry is { def: (typeof REACTIONS)[number]; summary: ReviewReactionSummary } =>
      Boolean(entry.summary && entry.summary.count > 0),
  );

  return (
    <Sheet open={open} onClose={onClose} title={t('reactionPeopleSheetTitle')}>
      <div className="space-y-5 pt-1" data-testid="reaction-people-sheet">
        {usedSections.map(({ def, summary }) => {
          const label = getReactionLabel(def.kind, locale);

          return (
            <section
              key={def.kind}
              aria-label={`${label} (${summary.count})`}
              className="space-y-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="flex items-center gap-2 text-caption font-semibold text-papel">
                  <span aria-hidden="true" className="text-[1.0625rem] leading-none">
                    {def.emoji}
                  </span>
                  <span>{label}</span>
                </h3>
                <span className="text-caption tabular-nums text-encarte">
                  {t('reactionPeopleCount', { count: summary.count })}
                </span>
              </div>

              {summary.people.length > 0 ? (
                <List aria-label={label}>
                  {summary.people.map((person) => {
                    const isViewer = person.id === viewerId;
                    const avatar = (
                      <Avatar
                        name={person.displayName}
                        src={person.avatarUrl}
                        color={person.avatarColor}
                        size="sm"
                        decorative
                      />
                    );

                    // Fallback viewer without a loaded profile: named "you", with no page to open.
                    if (!person.username) {
                      return (
                        <li key={person.id} className="py-1">
                          <div className="flex min-h-11 items-center gap-3 py-1.5">
                            {avatar}
                            <span className="min-w-0 flex-1 truncate text-body font-medium text-papel">
                              {person.displayName}
                            </span>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li key={person.id} className="py-1">
                        <Link
                          href={`/u/${person.username}`}
                          onClick={onClose}
                          className="group flex min-h-11 items-center gap-3 rounded-control py-1.5"
                        >
                          {avatar}
                          <span className="min-w-0 flex-1 truncate text-body font-medium text-papel group-hover:text-agulha">
                            {person.displayName}
                            {isViewer ? (
                              <span className="ml-1.5 text-caption font-normal text-agulha">
                                {t('reactionPeopleYouSuffix')}
                              </span>
                            ) : null}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </List>
              ) : null}
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}
