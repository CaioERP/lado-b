'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { addDeezerAlbumToQueueAction, toggleListenQueueAction } from '@/lib/actions/queue';
import { formatScore } from '@/lib/domain/score';
import { useTranslations } from '@/lib/i18n/client';

function PlusIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M8 3.25V12.75M3.25 8H12.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M3.5 8.5L6.5 11.5L12.5 4.75"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface SearchCoverActionProps {
  albumTitle: string;
  deezerId?: number | null;
  localAlbumId: string | null;
  viewerScore: number | null;
  initialInQueue: boolean;
  onError: (message: string | null) => void;
}

export function SearchCoverAction({
  albumTitle,
  deezerId = null,
  localAlbumId,
  viewerScore,
  initialInQueue,
  onError,
}: SearchCoverActionProps) {
  const t = useTranslations('search');
  const [localSave, setLocalSave] = useState<{ source: boolean; saved: boolean }>({
    source: initialInQueue,
    saved: false,
  });
  const [isPending, startTransition] = useTransition();

  const addButtonRef = useRef<HTMLButtonElement>(null);
  const queueLinkRef = useRef<HTMLAnchorElement>(null);
  const justAddedRef = useRef(false);

  const savedLocally = localSave.source === initialInQueue && localSave.saved;
  const inQueue = initialInQueue || savedLocally;

  useEffect(() => {
    if (inQueue && justAddedRef.current) {
      justAddedRef.current = false;
      queueLinkRef.current?.focus();
    }
  }, [inQueue]);

  if (viewerScore !== null) {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex min-w-8 items-center justify-center rounded-pill bg-agulha px-2 py-0.5 text-caption font-semibold leading-tight tabular-nums text-vinil"
      >
        {formatScore(viewerScore)}
      </span>
    );
  }

  if (inQueue) {
    return (
      <Link
        ref={queueLinkRef}
        href="/fila"
        aria-label={t('inQueueCoverAria', { title: albumTitle })}
        className="group/corner absolute bottom-0 right-0 inline-flex h-11 w-11 items-center justify-center rounded-pill text-papel"
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-borda-controle bg-vinil/90 text-papel transition-colors group-hover/corner:border-papel group-hover/corner:bg-capa">
          <CheckIcon />
        </span>
      </Link>
    );
  }

  function handleQueue() {
    if (isPending || inQueue) {
      return;
    }

    onError(null);
    startTransition(async () => {
      const result = localAlbumId
        ? await toggleListenQueueAction(localAlbumId, true)
        : deezerId
          ? await addDeezerAlbumToQueueAction(deezerId)
          : { ok: false as const, error: t('sectionErrorGeneric') };

      if (!result.ok) {
        onError(result.error);
        addButtonRef.current?.focus();
        return;
      }

      justAddedRef.current = true;
      setLocalSave({ source: initialInQueue, saved: true });
    });
  }

  return (
    <button
      ref={addButtonRef}
      type="button"
      aria-disabled={isPending || undefined}
      aria-busy={isPending || undefined}
      aria-label={t('addToQueueAria', { title: albumTitle })}
      onClick={handleQueue}
      className="group/corner absolute bottom-0 right-0 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-pill text-papel aria-disabled:cursor-wait"
    >
      <span
        className={[
          'inline-flex h-8 w-8 items-center justify-center rounded-pill border border-borda-controle bg-vinil/90 transition-colors group-hover/corner:border-papel group-hover/corner:bg-capa group-hover/corner:text-agulha',
          isPending ? 'opacity-60' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {isPending ? <CheckIcon /> : <PlusIcon />}
      </span>
    </button>
  );
}
