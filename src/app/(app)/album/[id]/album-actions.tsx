'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import { pinTopAlbumAction, unpinTopAlbumAction } from '@/lib/actions/top-albums';

interface AlbumActionsProps {
  albumId: string;
  initialInQueue: boolean;
  hasReview: boolean;
  initialPinnedPosition: number | null;
}

export function AlbumActions({
  albumId,
  initialInQueue,
  hasReview,
  initialPinnedPosition,
}: AlbumActionsProps) {
  const [inQueue, setInQueue] = useState(initialInQueue);
  const [pinnedPosition, setPinnedPosition] = useState<number | null>(initialPinnedPosition);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isQueuePending, startQueueTransition] = useTransition();
  const [isTopPending, startTopTransition] = useTransition();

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

  const isPinned = pinnedPosition !== null;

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
    </div>
  );
}
