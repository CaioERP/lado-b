'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { MemberTagPicker } from '@/components/groups/member-tag-picker';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { addDeezerAlbumToGroupAction } from '@/lib/actions/group';
import type { GroupMemberAvatar } from '@/lib/data/groups';
import { GROUP_ALBUM_NOTE_MAX_LENGTH } from '@/lib/domain/group';
import { useTranslations } from '@/lib/i18n/client';

interface GroupAddAlbumButtonProps {
  groupId: string;
  groupName: string;
  deezerId: number;
  albumTitle: string;
  initiallyInGroup: boolean;
  members?: readonly GroupMemberAvatar[];
}

export function GroupAddAlbumButton({
  groupId,
  groupName,
  deezerId,
  albumTitle,
  initiallyInGroup,
  members = [],
}: GroupAddAlbumButtonProps) {
  const router = useRouter();
  const t = useTranslations('search');
  const tCommon = useTranslations('common');
  const [inGroup, setInGroup] = useState(initiallyInGroup);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [taggedMemberIds, setTaggedMemberIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (inGroup) {
    return (
      <span className="shrink-0 text-caption font-semibold text-contraponto">
        {t('alreadyInGroupNamed', { groupName })}
      </span>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = note.trim();
    if (trimmed.length > GROUP_ALBUM_NOTE_MAX_LENGTH) {
      setError(t('groupNoteTooLong', { max: GROUP_ALBUM_NOTE_MAX_LENGTH }));
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await addDeezerAlbumToGroupAction(
        groupId,
        deezerId,
        trimmed || null,
        taggedMemberIds,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setInGroup(true);
      setOpen(false);
      setNote('');
      setTaggedMemberIds([]);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="shrink-0"
      >
        {t('addCta')}
      </Button>

      <Sheet
        open={open}
        onClose={() => {
          if (!isPending) {
            setOpen(false);
          }
        }}
        title={t('addGroupSheetTitle', { groupName })}
        description={t('addGroupSheetDescription', { albumTitle })}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`group-add-note-${deezerId}`}
              className="block text-caption font-semibold text-papel"
            >
              {t('groupNoteLabel')}
            </label>
            <textarea
              id={`group-add-note-${deezerId}`}
              rows={2}
              maxLength={GROUP_ALBUM_NOTE_MAX_LENGTH}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('groupNotePlaceholder')}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? `group-add-note-error-${deezerId}` : undefined}
              className="w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
            />
            <p className="text-right text-caption tabular-nums text-encarte">
              {note.trim().length}/{GROUP_ALBUM_NOTE_MAX_LENGTH}
            </p>
          </div>

          <MemberTagPicker
            members={members}
            selectedIds={taggedMemberIds}
            onChange={setTaggedMemberIds}
            label={t('whoWillLikeLabel')}
            hint={t('whoWillLikeHint')}
            disabled={isPending}
          />

          {error ? (
            <p
              id={`group-add-note-error-${deezerId}`}
              role="alert"
              className="text-caption text-atrito"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button type="submit" variant="primary" loading={isPending}>
              {t('addAlbumSubmitCta')}
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
