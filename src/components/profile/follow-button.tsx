'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { followUserAction, unfollowUserAction } from '@/lib/actions/profile';
import { useTranslations } from '@/lib/i18n/client';

interface FollowButtonProps {
  targetUserId: string;
  targetUsername: string;
  targetDisplayName: string;
  initialFollowing: boolean;
  /** Appends the person’s name to the accessible name (“Seguir Rafa”) when several buttons share a page. */
  labelWithName?: boolean;
  /** Visual tone when not following: `primary` (Agulha) by default, or `paper` for dense lists. */
  followTone?: 'primary' | 'paper';
  /** Custom label when not following (e.g. "Seguir de volta"). */
  followLabel?: string;
}

export function FollowButton({
  targetUserId,
  targetUsername,
  targetDisplayName,
  initialFollowing,
  labelWithName = false,
  followTone = 'primary',
  followLabel,
}: FollowButtonProps) {
  const t = useTranslations('profile');
  const tCommon = useTranslations('common');
  const [optimisticFollowing, setOptimisticFollowing] = useOptimistic(initialFollowing);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const resolvedFollowLabel = followLabel ?? t('followButton');

  function handleFollow() {
    setError(null);
    startTransition(async () => {
      setOptimisticFollowing(true);
      const result = await followUserAction(targetUserId, targetUsername);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  function handleConfirmUnfollow() {
    setError(null);
    startTransition(async () => {
      setOptimisticFollowing(false);
      const result = await unfollowUserAction(targetUserId, targetUsername);
      if (!result.ok) {
        setError(result.error);
      }
      setConfirmOpen(false);
    });
  }

  return (
    <div className="space-y-2">
      {optimisticFollowing ? (
        <Button
          variant="secondary"
          onClick={() => setConfirmOpen(true)}
          disabled={isPending}
          aria-expanded={confirmOpen}
          aria-label={labelWithName ? `${t('followingButton')} ${targetDisplayName}` : undefined}
        >
          {t('followingButton')}
        </Button>
      ) : (
        <Button
          variant={followTone === 'paper' ? 'paper' : 'primary'}
          onClick={handleFollow}
          loading={isPending}
          aria-label={labelWithName ? `${resolvedFollowLabel} ${targetDisplayName}` : undefined}
        >
          {resolvedFollowLabel}
        </Button>
      )}

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <Sheet
        open={confirmOpen}
        onClose={() => {
          if (!isPending) {
            setConfirmOpen(false);
          }
        }}
        title={t('unfollowConfirmTitle', { name: targetDisplayName })}
        description={t('unfollowConfirmDescription')}
      >
        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row-reverse">
          <Button variant="danger" fullWidth onClick={handleConfirmUnfollow} loading={isPending}>
            {t('unfollowConfirmAction')}
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => setConfirmOpen(false)}
            disabled={isPending}
          >
            {tCommon('cancel')}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
