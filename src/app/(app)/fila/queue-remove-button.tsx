'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toggleListenQueueAction } from '@/lib/actions/queue';

interface QueueRemoveButtonProps {
  albumId: string;
  albumTitle: string;
}

export function QueueRemoveButton({ albumId, albumTitle }: QueueRemoveButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleRemove() {
    setError(null);
    startTransition(async () => {
      const result = await toggleListenQueueAction(albumId, false);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        loading={isPending}
        onClick={handleRemove}
        aria-label={`Remover ${albumTitle} da fila`}
        className="text-caption text-encarte hover:text-atrito"
      >
        Remover
      </Button>
      {error ? (
        <span role="alert" className="text-caption text-atrito">
          {error}
        </span>
      ) : null}
    </div>
  );
}
