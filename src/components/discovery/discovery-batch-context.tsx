'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useTranslations } from '@/lib/i18n/client';

export type RefreshResultInput =
  | { ok: true; computedAt: string }
  | { ok: false; rateLimited?: boolean; error: string };

interface RefreshStatus {
  kind: 'notice' | 'error';
  message: string;
}

interface DiscoveryBatchContextValue {
  refreshNonce: number;
  refreshTargetComputedAt: string | null;
  refreshStatus: RefreshStatus | null;
  reportRefreshResult: (result: RefreshResultInput) => void;
  clearRefreshStatus: () => void;
}

const DiscoveryBatchContext = createContext<DiscoveryBatchContextValue | null>(null);

export function DiscoveryBatchProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('discover');
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [refreshTargetComputedAt, setRefreshTargetComputedAt] = useState<string | null>(null);
  const [refreshStatus, setRefreshStatus] = useState<RefreshStatus | null>(null);

  const reportRefreshResult = useCallback(
    (result: RefreshResultInput) => {
      if (!result.ok) {
        setRefreshStatus({
          kind: result.rateLimited ? 'notice' : 'error',
          message: result.error,
        });
        return;
      }

      setRefreshTargetComputedAt(result.computedAt);
      setRefreshNonce((prev) => prev + 1);
      setRefreshStatus({
        kind: 'notice',
        message: t('refreshNoticeUpdated'),
      });
    },
    [t],
  );

  const clearRefreshStatus = useCallback(() => {
    setRefreshStatus(null);
  }, []);

  return (
    <DiscoveryBatchContext.Provider
      value={{
        refreshNonce,
        refreshTargetComputedAt,
        refreshStatus,
        reportRefreshResult,
        clearRefreshStatus,
      }}
    >
      {children}
    </DiscoveryBatchContext.Provider>
  );
}

export function useDiscoveryBatch(): DiscoveryBatchContextValue {
  const ctx = useContext(DiscoveryBatchContext);
  if (!ctx) {
    throw new Error('useDiscoveryBatch must be used inside DiscoveryBatchProvider');
  }
  return ctx;
}

export function DiscoveryRefreshStatus() {
  const { refreshStatus } = useDiscoveryBatch();
  if (!refreshStatus) {
    return null;
  }

  if (refreshStatus.kind === 'error') {
    return (
      <p role="alert" className="text-caption text-atrito">
        {refreshStatus.message}
      </p>
    );
  }

  return (
    <p role="status" aria-live="polite" className="text-caption text-encarte">
      {refreshStatus.message}
    </p>
  );
}
