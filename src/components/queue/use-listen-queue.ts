'use client';

import { useReducer, useRef, useTransition } from 'react';
import { initialQueueToggleState, isInQueue, queueToggleReducer } from '@/lib/domain/queue-toggle';

export type ListenQueueRunResult =
  { ok: true; inQueue?: boolean; albumId?: string } | { ok: false; error: string };

export interface UseListenQueueOptions {
  optimistic?: boolean;
}

export interface ListenQueueRunCallbacks {
  onSuccess?: (result: Extract<ListenQueueRunResult, { ok: true }>) => void;
  onFailure?: (error: string) => void;
}

/**
 * Shared "want to listen" state for single-album queue buttons (server prop sync, confirmed local
 * save, optional optimistic toggle with rollback on failure, and double-click guard).
 *
 * Multi-album list views (`NotificationsTodoList`, `DiscoveryBoard`, `QueueShelf`) intentionally stay
 * outside this hook: they track multiple album IDs at once and remove items from their lists rather
 * than toggling a single album control in place.
 */
export function useListenQueue(
  initialInQueue: boolean,
  options?: UseListenQueueOptions,
): {
  inQueue: boolean;
  isPending: boolean;
  run: (
    target: boolean,
    action: () => Promise<ListenQueueRunResult>,
    callbacks?: ListenQueueRunCallbacks,
  ) => void;
} {
  const optimistic = options?.optimistic ?? false;
  const [state, dispatch] = useReducer(queueToggleReducer, initialInQueue, initialQueueToggleState);
  const [isTransitionPending, startTransition] = useTransition();
  const inFlightRef = useRef(false);

  if (state.base !== initialInQueue) {
    dispatch({ type: 'sync', base: initialInQueue });
  }

  const isPending = state.pending || isTransitionPending;

  function run(
    target: boolean,
    action: () => Promise<ListenQueueRunResult>,
    callbacks?: ListenQueueRunCallbacks,
  ) {
    if (isPending || inFlightRef.current) {
      return;
    }

    inFlightRef.current = true;
    dispatch({ type: 'start', target, optimistic });

    startTransition(async () => {
      let result: ListenQueueRunResult;
      try {
        result = await action();
      } catch (error) {
        // Roll back, then let the error reach the route error boundary as it did before this hook.
        dispatch({ type: 'failure' });
        throw error;
      } finally {
        inFlightRef.current = false;
      }

      // Callbacks run before the dispatch so refs they set (focus targets) are in place when the
      // state change renders, without relying on update batching.
      if (!result.ok) {
        callbacks?.onFailure?.(result.error);
        dispatch({ type: 'failure' });
        return;
      }

      callbacks?.onSuccess?.(result);
      dispatch({ type: 'success', inQueue: result.inQueue ?? target });
    });
  }

  return {
    inQueue: isInQueue(state),
    isPending,
    run,
  };
}
