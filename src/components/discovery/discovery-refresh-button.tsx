'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { refreshDiscoverySnapshotAction } from '@/lib/actions/discovery';

export function DiscoveryRefreshButton() {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleRefresh() {
    setNotice(null);
    setError(null);

    startTransition(async () => {
      const result = await refreshDiscoverySnapshotAction();
      if (!result.ok) {
        if (result.rateLimited) {
          setNotice(result.error);
        } else {
          setError(result.error);
        }
        return;
      }

      setNotice('Sugestões atualizadas');
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="secondary"
        loading={isPending}
        onClick={handleRefresh}
      >
        Novas sugestões
      </Button>

      {notice ? (
        <p role="status" aria-live="polite" className="text-caption text-encarte">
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
