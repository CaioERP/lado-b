'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Sheet } from '@/components/ui/sheet';
import { removeAlbumFromGroupAction } from '@/lib/actions/group';
import type { GroupAlbumItem } from '@/lib/data/groups';
import {
  canRemoveGroupAlbum,
  formatRatedProgress,
  type GroupRole,
} from '@/lib/domain/group';
import { formatScore } from '@/lib/domain/score';

interface GroupAlbumsListProps {
  groupId: string;
  viewerId: string;
  viewerRole: GroupRole;
  initialAlbums: GroupAlbumItem[];
  openRoundAlbumId?: string | null;
  openRoundNumber?: number | null;
}

export function GroupAlbumsList({
  groupId,
  viewerId,
  viewerRole,
  initialAlbums,
  openRoundAlbumId = null,
  openRoundNumber = null,
}: GroupAlbumsListProps) {
  const router = useRouter();
  const [albums, setAlbums] = useState(initialAlbums);
  const [albumToRemove, setAlbumToRemove] = useState<GroupAlbumItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleConfirmRemove() {
    if (!albumToRemove) {
      return;
    }

    const target = albumToRemove;
    setError(null);
    setNotice(null);

    startTransition(async () => {
      const result = await removeAlbumFromGroupAction(groupId, target.albumId);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setAlbums((prev) => prev.filter((item) => item.albumId !== target.albumId));
      setAlbumToRemove(null);
      setNotice(`"${target.title}" removido do grupo`);
      router.refresh();
    });
  }

  if (albums.length === 0) {
    return (
      <section className="space-y-4 py-6">
        <p className="max-w-[54ch] text-body text-encarte">
          Nenhum disco no grupo ainda. Adicione o primeiro para começar a comparar notas.
        </p>
        <Link
          href={`/buscar?grupo=${groupId}`}
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold text-papel transition-colors hover:bg-linha"
        >
          Buscar discos
        </Link>
      </section>
    );
  }

  return (
    <section aria-label="Álbuns do grupo" className="space-y-3">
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

      <List aria-label="Discos do grupo">
        {albums.map((album) => {
          const canRemove = canRemoveGroupAlbum(viewerRole, album.addedBy, viewerId);
          const roundedAverage =
            album.averageScore !== null ? Math.round(album.averageScore * 10) / 10 : null;
          const isBlindOpenRoundAlbum =
            openRoundAlbumId !== null &&
            album.albumId === openRoundAlbumId &&
            album.viewerScore === null;

          return (
            <li key={album.albumId} className="space-y-2 py-4">
              <div className="flex items-start gap-3">
                <Link
                  href={`/album/${album.albumId}`}
                  className="group flex min-w-0 flex-1 items-start gap-3 rounded-control"
                >
                  <Cover
                    src={album.coverUrl}
                    alt={`Capa de ${album.title}`}
                    size="md"
                    seed={`${album.artist}-${album.title}`}
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                      {album.title}
                    </p>
                    <p className="truncate text-caption text-encarte">{album.artist}</p>
                    <p className="pt-1 text-caption tabular-nums text-encarte">
                      {isBlindOpenRoundAlbum
                        ? openRoundNumber
                          ? `Rodada ${openRoundNumber} aberta · notas ocultas`
                          : 'Rodada aberta · notas ocultas'
                        : formatRatedProgress(album.ratedCount, album.memberCount)}
                    </p>
                  </div>
                </Link>

                <div className="flex shrink-0 items-start gap-4 pl-2 text-right">
                  {album.viewerScore !== null ? (
                    <div className="flex flex-col items-end">
                      <Score value={album.viewerScore} size="sm" tone="mine" />
                      <span className="text-[0.75rem] text-encarte">sua nota</span>
                    </div>
                  ) : null}

                  {roundedAverage !== null ? (
                    <div className="flex flex-col items-end">
                      <span className="display-condensed text-sub text-contraponto">
                        <span className="sr-only">
                          Média do grupo {formatScore(roundedAverage)} de 10
                        </span>
                        <span aria-hidden="true">{formatScore(roundedAverage)}</span>
                      </span>
                      <span className="text-[0.75rem] text-encarte">média</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {album.note ? (
                <p className="pl-[4.75rem] text-caption text-papel/85">
                  {album.addedByDisplayName ? (
                    <span className="font-semibold text-papel">{album.addedByDisplayName}: </span>
                  ) : null}
                  {album.note}
                </p>
              ) : null}

              {canRemove ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setAlbumToRemove(album);
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2.5 text-caption text-encarte transition-colors hover:bg-capa hover:text-atrito"
                  >
                    Remover
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </List>

      <Sheet
        open={Boolean(albumToRemove)}
        onClose={() => {
          if (!isPending) {
            setAlbumToRemove(null);
          }
        }}
        title="Remover disco do grupo?"
        description={
          albumToRemove
            ? `"${albumToRemove.title}" sairá da lista do grupo. As avaliações individuais de cada membro continuam salvas nos perfis.`
            : undefined
        }
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => setAlbumToRemove(null)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={isPending}
            onClick={handleConfirmRemove}
          >
            Remover disco
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
