'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { acceptInviteAction } from '@/lib/actions/group';

interface AcceptInviteButtonProps {
  token: string;
  label: string;
}

export function AcceptInviteButton({ token, label }: AcceptInviteButtonProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAccept() {
    setError(null);
    startTransition(async () => {
      const result = await acceptInviteAction(token);
      if (!result.ok) {
        setError(result.error);
        return;
      }

      router.replace(`/grupos/${result.data.groupId}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <Button type="button" variant="primary" fullWidth loading={isPending} onClick={handleAccept}>
        {label}
      </Button>

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}
    </div>
  );
}
