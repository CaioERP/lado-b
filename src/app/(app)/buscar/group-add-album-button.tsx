'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { addDeezerAlbumToGroupAction } from '@/lib/actions/group';
import {
  GROUP_ALBUM_NOTE_MAX_LENGTH,
  validateGroupAlbumNote,
} from '@/lib/domain/group';

interface GroupAddAlbumButtonProps {
  groupId: string;
  groupName: string;
  deezerId: number;
  albumTitle: string;
  initiallyInGroup: boolean;
}

export function GroupAddAlbumButton({
  groupId,
  groupName,
  deezerId,
  albumTitle,
  initiallyInGroup,
}: GroupAddAlbumButtonProps) {
  const router = useRouter();
  const [inGroup, setInGroup] = useState(initiallyInGroup);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (inGroup) {
    return (
      <span className="shrink-0 text-caption font-semibold text-contraponto">
        Já está no grupo {groupName}
      </span>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateGroupAlbumNote(note);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await addDeezerAlbumToGroupAction(groupId, deezerId, validation.value);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setInGroup(true);
      setOpen(false);
      setNote('');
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
        Adicionar
      </Button>

      <Sheet
        open={open}
        onClose={() => {
          if (!isPending) {
            setOpen(false);
          }
        }}
        title={`Adicionar a ${groupName}`}
        description={`Compartilhar "${albumTitle}" com os membros do grupo.`}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`group-add-note-${deezerId}`}
              className="block text-caption font-semibold text-papel"
            >
              Nota para o grupo (opcional)
            </label>
            <textarea
              id={`group-add-note-${deezerId}`}
              rows={2}
              maxLength={GROUP_ALBUM_NOTE_MAX_LENGTH}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ex.: Vale ouvir inteiro sem pular faixa"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? `group-add-note-error-${deezerId}` : undefined}
              className="w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
            />
            <p className="text-right text-caption tabular-nums text-encarte">
              {note.trim().length}/{GROUP_ALBUM_NOTE_MAX_LENGTH}
            </p>
          </div>

          {error ? (
            <p id={`group-add-note-error-${deezerId}`} role="alert" className="text-caption text-atrito">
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
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={isPending}>
              Adicionar disco
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
