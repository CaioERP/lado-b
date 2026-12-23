'use client';

import { useTransition } from 'react';
import { useDiscoveryBatch } from '@/components/discovery/discovery-batch-context';
import { refreshDiscoverySnapshotAction } from '@/lib/actions/discovery';
import { useTranslations } from '@/lib/i18n/client';

export function DiscoveryRefreshButton() {
  const t = useTranslations('discover');
  const { reportRefreshResult } = useDiscoveryBatch();
  const [isPending, startTransition] = useTransition();

  function handleRefresh() {
    if (isPending) {
      return;
    }

    startTransition(async () => {
      const result = await refreshDiscoverySnapshotAction();
      startTransition(() => {
        reportRefreshResult(result);
      });
    });
  }

  return (
    <button
      type="button"
      disabled={isPending}
      aria-busy={isPending || undefined}
      onClick={handleRefresh}
      className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-control px-1 text-caption font-semibold text-encarte transition-colors hover:text-papel disabled:cursor-not-allowed disabled:opacity-50"
    >
      {t('refreshCta')}
    </button>
  );
}
