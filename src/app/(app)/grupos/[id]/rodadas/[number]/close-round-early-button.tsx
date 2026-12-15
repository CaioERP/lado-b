'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { closeRoundEarlyAction } from '@/lib/actions/round';

interface CloseRoundEarlyButtonProps {
  groupId: string;
  roundId: string;
  roundNumber: number;
  albumId: string;
  confirmationDescription: string;
}

export function CloseRoundEarlyButton({
  groupId,
  roundId,
  roundNumber,
  albumId,
  confirmationDescription,
}: CloseRoundEarlyButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleOpen() {
    setError(null);
    setOpen(true);
  }

  function handleClose() {
    if (!isPending) {
      setOpen(false);
    }
  }

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      const result = await closeRoundEarlyAction(groupId, roundId, roundNumber, albumId);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        data-testid="close-round-early-button"
        onClick={handleOpen}
      >
        Encerrar rodada agora
      </Button>

      <Sheet
        open={open}
        onClose={handleClose}
        title="Encerrar rodada agora?"
        description={confirmationDescription}
      >
        {error ? (
          <p role="alert" className="mb-3 text-caption text-atrito">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" disabled={isPending} onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" loading={isPending} onClick={handleConfirm}>
            Encerrar e revelar
          </Button>
        </div>
      </Sheet>
    </>
  );
}
