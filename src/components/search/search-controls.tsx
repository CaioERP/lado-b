'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { buildSearchHref, normalizeUnifiedSearchQuery, type SearchTab } from '@/lib/domain/search';
import { useTranslations } from '@/lib/i18n/client';
import { filterChipClasses } from '@/lib/ui/filter-chip';
import { recordRecentSearch } from './recent-searches-store';
import { useSearchPending } from './search-pending-context';

const DEBOUNCE_MS = 350;
const MIN_LIVE_QUERY_LENGTH = 2;

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      className="shrink-0 text-encarte"
    >
      <circle cx="8" cy="8" r="5.25" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 12L15.5 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface SearchControlsProps {
  initialQuery: string;
  tab: SearchTab;
  userId: string;
  groupId?: string | null;
  roundId?: string | null;
  showFilters: boolean;
}

const FILTER_TABS: readonly SearchTab[] = ['tudo', 'albuns', 'musicas', 'pessoas'];

export function SearchControls({
  initialQuery,
  tab,
  userId,
  groupId = null,
  roundId = null,
  showFilters,
}: SearchControlsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations('search');
  const { isPending, startSearchTransition } = useSearchPending();

  const urlQuery = searchParams.get('q') ?? initialQuery;
  const [value, setValue] = useState(initialQuery);

  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUrlQueryRef = useRef(urlQuery);
  const selfNavQueueRef = useRef<string[]>([]);
  // Where the latest navigation is heading. While it is pending the URL still shows the previous
  // search, so new input must be compared with this and not with the URL.
  const targetRef = useRef<{ tab: SearchTab; query: string }>({ tab, query: urlQuery });

  const groupMode = Boolean(groupId);

  function clearDebounce() {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }

  useEffect(() => {
    if (urlQuery !== lastUrlQueryRef.current) {
      lastUrlQueryRef.current = urlQuery;
      const idx = selfNavQueueRef.current.indexOf(urlQuery);
      if (idx !== -1) {
        selfNavQueueRef.current.splice(0, idx + 1);
      } else {
        selfNavQueueRef.current = [];
        targetRef.current = { tab, query: urlQuery };
        clearDebounce();
        setValue(urlQuery);
      }
    }
    if (!isPending) {
      selfNavQueueRef.current = [];
      targetRef.current = { tab, query: urlQuery };
    }
  }, [urlQuery, tab, isPending]);

  useEffect(() => () => clearDebounce(), []);

  function navigateTo(nextTab: SearchTab, nextQuery: string, mode: 'replace' | 'push') {
    const normalized = normalizeUnifiedSearchQuery(nextQuery);
    const href = buildSearchHref(nextTab, normalized, groupId, roundId);
    if (normalized !== urlQuery) {
      selfNavQueueRef.current.push(normalized);
    }
    targetRef.current = { tab: nextTab, query: normalized };
    startSearchTransition(() => {
      if (mode === 'push') {
        router.push(href, { scroll: false });
      } else {
        router.replace(href, { scroll: false });
      }
    });
  }

  function handleChange(nextRaw: string) {
    setValue(nextRaw);
    clearDebounce();

    const normalized = normalizeUnifiedSearchQuery(nextRaw);
    if (normalized.length === 0) {
      if (targetRef.current.query !== '') {
        debounceRef.current = setTimeout(() => {
          debounceRef.current = null;
          navigateTo(targetRef.current.tab, '', 'replace');
        }, DEBOUNCE_MS);
      }
      return;
    }

    if (normalized.length >= MIN_LIVE_QUERY_LENGTH && normalized !== targetRef.current.query) {
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        navigateTo(targetRef.current.tab, normalized, 'replace');
      }, DEBOUNCE_MS);
    }
  }

  function handleClear() {
    clearDebounce();
    setValue('');
    inputRef.current?.focus();
    if (targetRef.current.query !== '') {
      navigateTo(targetRef.current.tab, '', 'replace');
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearDebounce();
    const normalized = normalizeUnifiedSearchQuery(value);
    if (!groupMode && normalized && normalized !== '@') {
      recordRecentSearch(userId, normalized);
    }
    if (normalized !== targetRef.current.query) {
      navigateTo(targetRef.current.tab, normalized, 'replace');
    }
  }

  function handleFilterClick(event: MouseEvent<HTMLAnchorElement>, nextTab: SearchTab) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    clearDebounce();
    const normalized = normalizeUnifiedSearchQuery(value);
    if (nextTab === targetRef.current.tab && normalized === targetRef.current.query) {
      return;
    }
    navigateTo(nextTab, normalized, 'push');
  }

  function tabLabel(key: SearchTab): string {
    switch (key) {
      case 'tudo':
        return t('tabAll');
      case 'albuns':
        return t('tabAlbums');
      case 'musicas':
        return t('tabSongs');
      case 'pessoas':
        return t('tabPeople');
    }
  }

  return (
    <div className="space-y-3">
      <form method="get" action="/buscar" role="search" onSubmit={handleSubmit}>
        {!groupMode && tab !== 'tudo' ? <input type="hidden" name="tipo" value={tab} /> : null}
        {groupId ? <input type="hidden" name="grupo" value={groupId} /> : null}
        {roundId ? <input type="hidden" name="rodada" value={roundId} /> : null}

        <label htmlFor="search-input" className="sr-only">
          {groupMode ? t('inputLabelAlbums') : t('inputLabelUnified')}
        </label>

        <div className="flex min-h-11 items-center gap-2 rounded-control border border-borda-controle bg-capa px-3.5 transition-colors focus-within:border-agulha">
          <SearchIcon />
          <input
            ref={inputRef}
            id="search-input"
            name="q"
            type="search"
            value={value}
            onChange={(event) => handleChange(event.target.value)}
            placeholder={groupMode ? t('inputPlaceholderAlbums') : t('inputPlaceholderUnified')}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-body text-papel placeholder:text-encarte focus:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
          />
          {value.length > 0 ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t('clearSearchCta')}
              className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-encarte transition-colors hover:text-papel"
            >
              <ClearIcon />
            </button>
          ) : null}
        </div>
      </form>

      {showFilters && !groupMode ? (
        <nav aria-label={t('tabNavAria')} className="flex flex-wrap items-center gap-2">
          {FILTER_TABS.map((chipTab) => {
            const href = buildSearchHref(chipTab, value);
            const active = tab === chipTab;
            return (
              <Link
                key={chipTab}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => handleFilterClick(event, chipTab)}
                className={filterChipClasses(active)}
              >
                {tabLabel(chipTab)}
              </Link>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
