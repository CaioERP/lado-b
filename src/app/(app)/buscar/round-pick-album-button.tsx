'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { pickDeezerAlbumForRoundAction } from '@/lib/actions/round';

interface RoundPickAlbumButtonProps {
  groupId: string;
  groupName: string;
  roundId: string;
  roundNumber: number;
  deezerId: number;
  albumTitle: string;
  albumArtist: string;
  /** e.g. "Ana e Bruno já avaliaram" — their existing reviews count for the round. */
  membersRatedLabel?: string | null;
}

export function RoundPickAlbumButton({
  groupId,
  groupName,
  roundId,
  roundNumber,
  deezerId,
  albumTitle,
  albumArtist,
  membersRatedLabel = null,
}: RoundPickAlbumButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleConfirmPick() {
    setError(null);
    startTransition(async () => {
      const result = await pickDeezerAlbumForRoundAction(groupId, roundId, deezerId);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      router.push(`/grupos/${result.data.groupId}/rodadas/${result.data.roundNumber}`);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="primary"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="shrink-0"
      >
        Escolher disco
      </Button>

      <Sheet
        open={open}
        onClose={() => {
          if (!isPending) {
            setOpen(false);
          }
        }}
        title={`Abrir Rodada ${roundNumber}?`}
        description={`"${albumTitle}" (${albumArtist}) será o disco da Rodada ${roundNumber} de ${groupName}. As notas ficam às cegas até cada membro avaliar ou o prazo fechar.`}
      >
        <div className="space-y-4 pt-2">
          {membersRatedLabel ? (
            <p className="rounded-control border border-linha bg-capa px-3.5 py-2.5 text-caption text-papel">
              {membersRatedLabel} este disco. Essas notas já contam para a rodada, sem precisar
              avaliar de novo.
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="text-caption text-atrito">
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
            <Button type="button" variant="primary" loading={isPending} onClick={handleConfirmPick}>
              Confirmar escolha
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
