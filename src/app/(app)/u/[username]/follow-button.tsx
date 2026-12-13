'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { followUserAction, unfollowUserAction } from '@/lib/actions/profile';

interface FollowButtonProps {
  targetUserId: string;
  targetUsername: string;
  targetDisplayName: string;
  initialFollowing: boolean;
}

export function FollowButton({
  targetUserId,
  targetUsername,
  targetDisplayName,
  initialFollowing,
}: FollowButtonProps) {
  const [optimisticFollowing, setOptimisticFollowing] = useOptimistic(initialFollowing);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
        >
          Seguindo
        </Button>
      ) : (
        <Button variant="primary" onClick={handleFollow} loading={isPending}>
          Seguir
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
        title={`Deixar de seguir ${targetDisplayName}?`}
        description="Você pode voltar a seguir este perfil quando quiser."
      >
        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row-reverse">
          <Button variant="danger" fullWidth onClick={handleConfirmUnfollow} loading={isPending}>
            Deixar de seguir
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => setConfirmOpen(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
