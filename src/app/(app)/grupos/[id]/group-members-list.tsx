'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import {
  leaveGroupAction,
  removeMemberAction,
  setMemberRoleAction,
  transferOwnershipAction,
} from '@/lib/actions/group';
import type { GroupMemberItem } from '@/lib/data/groups';
import {
  canChangeMemberRole,
  canRemoveMember,
  canTransferOwnership,
  getRoleLabel,
  type GroupRole,
} from '@/lib/domain/group';
import { useLocale, useTranslations } from '@/lib/i18n/client';

interface GroupMembersListProps {
  groupId: string;
  groupName: string;
  viewerId: string;
  viewerRole: GroupRole;
  members: GroupMemberItem[];
}

type MemberActionDialog =
  | { kind: 'remove'; member: GroupMemberItem }
  | { kind: 'role'; member: GroupMemberItem; nextRole: 'admin' | 'member' }
  | { kind: 'transfer'; member: GroupMemberItem }
  | { kind: 'leave' };

export function GroupMembersList({
  groupId,
  groupName,
  viewerId,
  viewerRole,
  members,
}: GroupMembersListProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('groups');
  const tCommon = useTranslations('common');
  const [dialog, setDialog] = useState<MemberActionDialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const otherMembers = members.filter((m) => m.userId !== viewerId);
  const oldestRemainingMember =
    [...otherMembers].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))[0] ?? null;

  function closeDialog() {
    if (!isPending) {
      setDialog(null);
    }
  }

  function handleConfirm() {
    if (!dialog) {
      return;
    }

    setError(null);
    setNotice(null);

    startTransition(async () => {
      if (dialog.kind === 'leave') {
        const result = await leaveGroupAction(groupId);
        if (!result.ok) {
          setError(result.error);
          setDialog(null);
          return;
        }
        setDialog(null);
        router.replace('/grupos');
        router.refresh();
        return;
      }

      if (dialog.kind === 'remove') {
        const result = await removeMemberAction(groupId, dialog.member.userId);
        if (!result.ok) {
          setError(result.error);
          setDialog(null);
          return;
        }
        setNotice(t('memberRemovedNotice', { name: dialog.member.displayName }));
        setDialog(null);
        router.refresh();
        return;
      }

      if (dialog.kind === 'role') {
        const result = await setMemberRoleAction(groupId, dialog.member.userId, dialog.nextRole);
        if (!result.ok) {
          setError(result.error);
          setDialog(null);
          return;
        }
        setNotice(
          dialog.nextRole === 'admin'
            ? t('memberNowAdminNotice', { name: dialog.member.displayName })
            : t('memberNowMemberNotice', { name: dialog.member.displayName }),
        );
        setDialog(null);
        router.refresh();
        return;
      }

      if (dialog.kind === 'transfer') {
        const result = await transferOwnershipAction(groupId, dialog.member.userId);
        if (!result.ok) {
          setError(result.error);
          setDialog(null);
          return;
        }
        setNotice(t('ownershipTransferredNotice', { name: dialog.member.displayName }));
        setDialog(null);
        router.refresh();
      }
    });
  }

  let sheetTitle = '';
  let sheetDescription = '';
  let sheetConfirmLabel = '';
  let sheetConfirmVariant: 'primary' | 'danger' = 'primary';

  if (dialog?.kind === 'remove') {
    sheetTitle = t('removeMemberSheetTitle', { name: dialog.member.displayName });
    sheetDescription = t('removeMemberSheetDesc', {
      name: dialog.member.displayName,
      groupName,
    });
    sheetConfirmLabel = t('removeMemberConfirm');
    sheetConfirmVariant = 'danger';
  } else if (dialog?.kind === 'role') {
    sheetTitle =
      dialog.nextRole === 'admin'
        ? t('makeAdminSheetTitle', { name: dialog.member.displayName })
        : t('removeAdminSheetTitle', { name: dialog.member.displayName });
    sheetDescription =
      dialog.nextRole === 'admin'
        ? t('makeAdminSheetDesc')
        : t('removeAdminSheetDesc', { name: dialog.member.displayName });
    sheetConfirmLabel = dialog.nextRole === 'admin' ? t('makeAdminButton') : t('removeAdminButton');
    sheetConfirmVariant = 'primary';
  } else if (dialog?.kind === 'transfer') {
    sheetTitle = t('transferOwnerSheetTitle', { name: dialog.member.displayName });
    sheetDescription = t('transferOwnerSheetDesc', {
      name: dialog.member.displayName,
      groupName,
    });
    sheetConfirmLabel = t('transferOwnerButton');
    sheetConfirmVariant = 'primary';
  } else if (dialog?.kind === 'leave') {
    sheetTitle = t('leaveGroupSheetTitle', { groupName });
    if (viewerRole === 'owner' && oldestRemainingMember) {
      sheetDescription = t('leaveGroupOwnerTransferDesc', {
        name: oldestRemainingMember.displayName,
      });
    } else if (viewerRole === 'owner') {
      sheetDescription = t('leaveGroupOwnerLastDesc');
    } else {
      sheetDescription = t('leaveGroupMemberDesc');
    }
    sheetConfirmLabel = t('leaveGroupButton');
    sheetConfirmVariant = 'danger';
  }

  return (
    <section aria-label={t('membersSectionAria')} className="space-y-6">
      {notice ? (
        <p role="status" aria-live="polite" className="text-caption text-agulha">
          {notice}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <List aria-label={t('membersListAria')}>
        {members.map((member) => {
          const isSelf = member.userId === viewerId;
          const allowRoleChange = canChangeMemberRole(viewerRole, member.role, isSelf);
          const allowTransfer = canTransferOwnership(viewerRole, member.role, isSelf);
          const allowRemove = canRemoveMember(viewerRole, member.role, isSelf);
          const hasActions = allowRoleChange || allowTransfer || allowRemove;

          return (
            <li key={member.userId} className="space-y-2 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href={`/u/${member.username}`}
                  className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control"
                >
                  <Avatar
                    name={member.displayName}
                    src={member.avatarUrl}
                    color={member.avatarColor}
                    size="md"
                    decorative
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {member.displayName}
                      {isSelf ? (
                        <span className="ml-1.5 text-caption font-normal text-encarte">
                          {t('youParen')}
                        </span>
                      ) : null}
                    </p>
                    <p className="truncate text-caption text-encarte">@{member.username}</p>
                  </div>
                </Link>

                {member.role !== 'member' ? (
                  <span className="shrink-0 rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                    {getRoleLabel(member.role, locale)}
                  </span>
                ) : null}
              </div>

              {hasActions ? (
                <div className="flex flex-wrap items-center gap-2 pl-[3.25rem]">
                  {allowRoleChange ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setDialog({
                          kind: 'role',
                          member,
                          nextRole: member.role === 'admin' ? 'member' : 'admin',
                        });
                      }}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-borda-controle bg-capa px-3 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                    >
                      {member.role === 'admin' ? t('removeAdminButton') : t('makeAdminButton')}
                    </button>
                  ) : null}

                  {allowTransfer ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setDialog({ kind: 'transfer', member });
                      }}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-borda-controle bg-capa px-3 text-caption font-semibold text-papel transition-colors hover:bg-linha"
                    >
                      {t('transferOwnerButton')}
                    </button>
                  ) : null}

                  {allowRemove ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setDialog({ kind: 'remove', member });
                      }}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-3 text-caption font-semibold text-atrito transition-colors hover:bg-capa"
                    >
                      {tCommon('remove')}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </List>

      <div className="border-t border-linha pt-5">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setError(null);
            setDialog({ kind: 'leave' });
          }}
          className="text-atrito hover:bg-capa hover:text-atrito"
        >
          {t('leaveGroupButton')}
        </Button>
      </div>

      <Sheet
        open={Boolean(dialog)}
        onClose={closeDialog}
        title={sheetTitle}
        description={sheetDescription}
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" disabled={isPending} onClick={closeDialog}>
            {tCommon('cancel')}
          </Button>
          <Button
            type="button"
            variant={sheetConfirmVariant}
            loading={isPending}
            onClick={handleConfirm}
          >
            {sheetConfirmLabel}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
