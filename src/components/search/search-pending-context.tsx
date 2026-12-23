'use client';

import {
  createContext,
  useContext,
  useTransition,
  type ReactNode,
  type TransitionStartFunction,
} from 'react';

interface SearchPendingContextValue {
  isPending: boolean;
  startSearchTransition: TransitionStartFunction;
}

const SearchPendingContext = createContext<SearchPendingContextValue | null>(null);

export function SearchPendingProvider({ children }: { children: ReactNode }) {
  const [isPending, startSearchTransition] = useTransition();

  return (
    <SearchPendingContext.Provider value={{ isPending, startSearchTransition }}>
      {children}
    </SearchPendingContext.Provider>
  );
}

export function useSearchPending(): SearchPendingContextValue {
  const context = useContext(SearchPendingContext);
  if (!context) {
    throw new Error('useSearchPending must be used within a SearchPendingProvider');
  }
  return context;
}
