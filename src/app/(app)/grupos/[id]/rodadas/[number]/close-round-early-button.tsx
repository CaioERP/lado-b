'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { closeRoundEarlyAction } from '@/lib/actions/round';
import { useTranslations } from '@/lib/i18n/client';

export interface CloseRoundEarlySheetProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  roundId: string;
  roundNumber: number;
  albumId: string;
  confirmationDescription: string;
}

export function CloseRoundEarlySheet({
  open,
  onClose,
  groupId,
  roundId,
  roundNumber,
  albumId,
  confirmationDescription,
}: CloseRoundEarlySheetProps) {
  const router = useRouter();
  const t = useTranslations('rounds');
  const tCommon = useTranslations('common');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleClose() {
    if (!isPending) {
      setError(null);
      onClose();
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

      onClose();
      router.refresh();
    });
  }

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title={t('closeEarlySheetTitle')}
      description={confirmationDescription}
    >
      {error ? (
        <p role="alert" className="mb-3 text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" disabled={isPending} onClick={handleClose}>
          {tCommon('cancel')}
        </Button>
        <Button type="button" variant="danger" loading={isPending} onClick={handleConfirm}>
          {t('closeEarlyConfirmButton')}
        </Button>
      </div>
    </Sheet>
  );
}

interface CloseRoundEarlyButtonProps {
  groupId: string;
  roundId: string;
  roundNumber: number;
  albumId: string;
  confirmationDescription: string;
  label?: string;
  testId?: string;
  className?: string;
}

export function CloseRoundEarlyButton({
  groupId,
  roundId,
  roundNumber,
  albumId,
  confirmationDescription,
  label,
  testId = 'close-round-early-button',
  className = '',
}: CloseRoundEarlyButtonProps) {
  const t = useTranslations('rounds');
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        data-testid={testId}
        onClick={() => setOpen(true)}
        className={className}
      >
        {label ?? t('closeEarlyButton')}
      </Button>

      <CloseRoundEarlySheet
        open={open}
        onClose={() => setOpen(false)}
        groupId={groupId}
        roundId={roundId}
        roundNumber={roundNumber}
        albumId={albumId}
        confirmationDescription={confirmationDescription}
      />
    </>
  );
}
