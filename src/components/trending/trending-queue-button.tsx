'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import { useTranslations } from '@/lib/i18n/client';

interface TrendingQueueButtonProps {
  albumId: string;
  albumTitle: string;
  initialInQueue: boolean;
  variant: 'feature' | 'row';
}

export function TrendingQueueButton({
  albumId,
  albumTitle,
  initialInQueue,
  variant,
}: TrendingQueueButtonProps) {
  const t = useTranslations('trending');
  const [localSave, setLocalSave] = useState<{ source: boolean; saved: boolean }>({
    source: initialInQueue,
    saved: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const moveFocusToLinkRef = useRef(false);

  const savedLocally = localSave.source === initialInQueue && localSave.saved;
  const inQueue = initialInQueue || savedLocally;

  useEffect(() => {
    if (inQueue && moveFocusToLinkRef.current) {
      moveFocusToLinkRef.current = false;
      // The button may already be disabled or gone, which drops focus to <body>. Only then recover it.
      if (!document.activeElement || document.activeElement === document.body) {
        linkRef.current?.focus();
      }
    }
  }, [inQueue]);

  function handleQueue() {
    if (isPending || inQueue) {
      return;
    }

    setError(null);
    moveFocusToLinkRef.current = document.activeElement === buttonRef.current;
    startTransition(async () => {
      const result = await toggleListenQueueAction(albumId, true);
      if (!result.ok) {
        moveFocusToLinkRef.current = false;
        setError(result.error);
        return;
      }
      setLocalSave({ source: initialInQueue, saved: true });
    });
  }

  if (inQueue) {
    return (
      <Link
        ref={linkRef}
        href="/fila"
        className={
          variant === 'feature'
            ? 'inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha'
            : 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill border border-borda-controle bg-vinil px-3 text-caption font-semibold whitespace-nowrap text-encarte transition-colors hover:border-encarte hover:text-papel'
        }
      >
        {t('inQueueCta')}
      </Link>
    );
  }

  if (variant === 'feature') {
    return (
      <div className="space-y-2">
        <Button
          ref={buttonRef}
          type="button"
          variant="primary"
          loading={isPending}
          onClick={handleQueue}
        >
          {t('featureQueueCta')}
        </Button>
        {error ? (
          <p role="alert" className="text-caption text-atrito">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="shrink-0 text-right">
      <button
        ref={buttonRef}
        type="button"
        aria-disabled={isPending || undefined}
        aria-busy={isPending || undefined}
        aria-label={t('addToQueueRowAria', { title: albumTitle })}
        onClick={handleQueue}
        className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-pill border border-borda-controle bg-vinil px-3 text-caption font-semibold whitespace-nowrap text-papel transition-colors hover:border-papel hover:bg-capa aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      >
        {t('addToQueueRowCta')}
      </button>
      {error ? (
        <p role="alert" className="mt-1 max-w-36 text-caption text-atrito">
          {error}
        </p>
      ) : null}
    </div>
  );
}
