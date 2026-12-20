'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setPinnedReviewAction } from '@/lib/actions/profile-appearance';
import { useTranslations } from '@/lib/i18n/client';

interface PinReviewButtonProps {
  reviewId: string;
  albumTitle: string;
  pinned: boolean;
}

/** "Fixar no perfil" / "Desafixar" on one of the owner's own reviews. */
export function PinReviewButton({ reviewId, albumTitle, pinned }: PinReviewButtonProps) {
  const router = useRouter();
  const t = useTranslations('profile');
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    setError(null);
    startTransition(async () => {
      const result = await setPinnedReviewAction(pinned ? null : reviewId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        data-testid={pinned ? 'unpin-review' : 'pin-review'}
        aria-label={
          pinned
            ? t('unpinReviewAria', { title: albumTitle })
            : t('pinReviewAria', { title: albumTitle })
        }
        className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2 text-caption font-semibold text-encarte transition-colors hover:text-papel disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pinned ? t('unpinReview') : t('pinReview')}
      </button>
      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}
    </div>
  );
}
