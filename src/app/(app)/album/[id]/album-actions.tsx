'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { List } from '@/components/ui/list-row';
import { Sheet } from '@/components/ui/sheet';
import { addAlbumToGroupAction } from '@/lib/actions/group';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import { pinTopAlbumAction, unpinTopAlbumAction } from '@/lib/actions/top-albums';
import type { ViewerGroupAlbumOption } from '@/lib/data/groups';
import {
  formatMemberCount,
  GROUP_ALBUM_NOTE_MAX_LENGTH,
  validateGroupAlbumNote,
} from '@/lib/domain/group';

interface AlbumActionsProps {
  albumId: string;
  albumTitle: string;
  initialInQueue: boolean;
  hasReview: boolean;
  initialPinnedPosition: number | null;
  initialGroups: ViewerGroupAlbumOption[];
}

export function AlbumActions({
  albumId,
  albumTitle,
  initialInQueue,
  hasReview,
  initialPinnedPosition,
  initialGroups,
}: AlbumActionsProps) {
  const router = useRouter();
  const [inQueue, setInQueue] = useState(initialInQueue);
  const [pinnedPosition, setPinnedPosition] = useState<number | null>(initialPinnedPosition);
  const [groups, setGroups] = useState<ViewerGroupAlbumOption[]>(initialGroups);
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
    () => initialGroups.find((g) => !g.hasAlbum)?.id ?? null,
  );
  const [groupNote, setGroupNote] = useState('');
  const [groupError, setGroupError] = useState<string | null>(null);
  const [groupNotice, setGroupNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isQueuePending, startQueueTransition] = useTransition();
  const [isTopPending, startTopTransition] = useTransition();
  const [isGroupPending, startGroupTransition] = useTransition();

  function handleQueueToggle() {
    setError(null);
    setNotice(null);
    const next = !inQueue;
    setInQueue(next);

    startQueueTransition(async () => {
      const result = await toggleListenQueueAction(albumId, next);
      if (!result.ok) {
        setInQueue(!next);
        setError(result.error);
        return;
      }

      setNotice(result.inQueue ? 'Adicionado à sua fila' : 'Removido da sua fila');
    });
  }

  function handleTopToggle() {
    setError(null);
    setNotice(null);
    const currentlyPinned = pinnedPosition !== null;

    startTopTransition(async () => {
      if (currentlyPinned) {
        const result = await unpinTopAlbumAction(albumId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPinnedPosition(null);
        setNotice('Removido do seu Top 4');
      } else {
        const result = await pinTopAlbumAction(albumId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setPinnedPosition(result.position);
        setNotice('Fixado no seu Top 4');
      }
    });
  }

  function handleOpenGroupSheet() {
    setGroupError(null);
    setGroupNotice(null);
    const firstAvailable = groups.find((g) => !g.hasAlbum)?.id ?? null;
    setSelectedGroupId(firstAvailable);
    setGroupNote('');
    setGroupSheetOpen(true);
  }

  function handleAddToGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGroupId) {
      return;
    }

    const noteValidation = validateGroupAlbumNote(groupNote);
    if (!noteValidation.ok) {
      setGroupError(noteValidation.error);
      return;
    }

    setGroupError(null);
    setGroupNotice(null);
    const targetGroup = groups.find((g) => g.id === selectedGroupId);

    startGroupTransition(async () => {
      const result = await addAlbumToGroupAction(selectedGroupId, albumId, noteValidation.value);
      if (!result.ok) {
        setGroupError(result.error);
        return;
      }

      const nextGroups = groups.map((g) =>
        g.id === selectedGroupId ? { ...g, hasAlbum: true } : g,
      );
      setGroups(nextGroups);
      setSelectedGroupId(nextGroups.find((g) => !g.hasAlbum)?.id ?? null);
      setGroupNote('');
      setGroupNotice(
        targetGroup
          ? `Disco adicionado a ${targetGroup.name}`
          : 'Disco adicionado ao grupo',
      );
      router.refresh();
    });
  }

  const isPinned = pinnedPosition !== null;
  const hasAvailableGroup = groups.some((g) => !g.hasAlbum);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="secondary"
          aria-pressed={inQueue}
          loading={isQueuePending}
          onClick={handleQueueToggle}
          className={inQueue ? 'border-agulha/60 text-agulha' : ''}
        >
          {inQueue ? 'Na sua fila' : 'Quero ouvir'}
        </Button>

        {hasReview ? (
          <Button
            type="button"
            variant="secondary"
            aria-pressed={isPinned}
            loading={isTopPending}
            onClick={handleTopToggle}
            className={isPinned ? 'border-agulha/60 text-agulha' : ''}
          >
            {isPinned ? `No seu Top 4 (#${pinnedPosition})` : 'Fixar no Top 4'}
          </Button>
        ) : null}

        <Button type="button" variant="secondary" onClick={handleOpenGroupSheet}>
          Adicionar a um grupo
        </Button>
      </div>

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

      <Sheet
        open={groupSheetOpen}
        onClose={() => {
          if (!isGroupPending) {
            setGroupSheetOpen(false);
          }
        }}
        title="Adicionar a um grupo"
        description={`Escolha em qual grupo compartilhar "${albumTitle}".`}
      >
        {groups.length === 0 ? (
          <div className="space-y-4">
            <p className="text-body text-encarte">
              Você ainda não participa de nenhum grupo. Crie um para compartilhar discos com amigos.
            </p>
            <Link
              href="/grupos"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold text-vinil transition-colors hover:bg-agulha/90"
            >
              Ir para grupos
            </Link>
          </div>
        ) : (
          <form onSubmit={handleAddToGroup} className="space-y-4">
            <List aria-label="Seus grupos">
              {groups.map((group) => {
                const isSelected = selectedGroupId === group.id;
                return (
                  <li key={group.id} className="py-2.5">
                    {group.hasAlbum ? (
                      <div className="flex min-h-11 items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-semibold text-papel">
                            {group.name}
                          </p>
                          <p className="text-caption tabular-nums text-encarte">
                            {formatMemberCount(group.memberCount)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-caption font-semibold text-contraponto">
                            Já está no grupo
                          </span>
                          <Link
                            href={`/grupos/${group.id}`}
                            className="inline-flex min-h-11 items-center px-1.5 text-caption text-encarte underline underline-offset-4 hover:text-papel"
                          >
                            Abrir
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control px-1 transition-colors hover:bg-vinil/50">
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                          <input
                            type="radio"
                            name="target-group"
                            value={group.id}
                            checked={isSelected}
                            onChange={() => setSelectedGroupId(group.id)}
                            className="h-4 w-4 accent-agulha"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body font-semibold text-papel">
                              {group.name}
                            </span>
                            <span className="block text-caption tabular-nums text-encarte">
                              {formatMemberCount(group.memberCount)}
                            </span>
                          </span>
                        </span>
                      </label>
                    )}
                  </li>
                );
              })}
            </List>

            {hasAvailableGroup ? (
              <div className="space-y-1.5 border-t border-linha pt-4">
                <label
                  htmlFor="album-group-note"
                  className="block text-caption font-semibold text-papel"
                >
                  Nota para o grupo (opcional)
                </label>
                <textarea
                  id="album-group-note"
                  rows={2}
                  maxLength={GROUP_ALBUM_NOTE_MAX_LENGTH}
                  value={groupNote}
                  onChange={(event) => setGroupNote(event.target.value)}
                  placeholder="Ex.: Ouçam a faixa 4 no fone"
                  aria-invalid={Boolean(groupError) || undefined}
                  aria-describedby={groupError ? 'album-group-note-error' : undefined}
                  className="w-full rounded-control border border-borda-controle bg-vinil px-3.5 py-2.5 text-body text-papel placeholder:text-encarte focus:border-agulha"
                />
                <p className="text-right text-caption tabular-nums text-encarte">
                  {groupNote.trim().length}/{GROUP_ALBUM_NOTE_MAX_LENGTH}
                </p>
              </div>
            ) : null}

            {groupNotice ? (
              <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
                {groupNotice}
              </p>
            ) : null}

            {groupError ? (
              <p id="album-group-note-error" role="alert" className="text-caption text-atrito">
                {groupError}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="ghost"
                disabled={isGroupPending}
                onClick={() => setGroupSheetOpen(false)}
              >
                Fechar
              </Button>
              {hasAvailableGroup ? (
                <Button
                  type="submit"
                  variant="primary"
                  loading={isGroupPending}
                  disabled={!selectedGroupId}
                >
                  Adicionar ao grupo
                </Button>
              ) : null}
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}
