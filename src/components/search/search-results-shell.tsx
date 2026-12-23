'use client';

import type { MouseEvent, ReactNode } from 'react';
import { recordRecentSearch } from './recent-searches-store';
import { useSearchPending } from './search-pending-context';

interface SearchResultsShellProps {
  query: string;
  userId: string;
  groupMode: boolean;
  announcement: string;
  children: ReactNode;
}

export function SearchResultsShell({
  query,
  userId,
  groupMode,
  announcement,
  children,
}: SearchResultsShellProps) {
  const { isPending } = useSearchPending();

  function handleClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (groupMode || !query || query === '@') {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (!target) {
      return;
    }
    const recordable = target.closest('[data-search-recordable="true"]');
    if (!recordable) {
      return;
    }
    if (target.closest('a, button')) {
      recordRecentSearch(userId, query);
    }
  }

  return (
    <div
      onClickCapture={handleClickCapture}
      aria-busy={isPending || undefined}
      className={isPending ? 'opacity-50 transition-opacity' : 'transition-opacity'}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {!isPending && query ? announcement : ''}
      </p>
      {children}
    </div>
  );
}
