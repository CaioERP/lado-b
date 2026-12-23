'use client';

import Link from 'next/link';
import { buildSearchHref } from '@/lib/domain/search';
import { useTranslations } from '@/lib/i18n/client';
import {
  clearRecentSearches,
  deleteRecentSearch,
  recordRecentSearch,
  useRecentSearches,
} from './recent-searches-store';

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className="shrink-0 text-encarte"
    >
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M10.5 10.5L13.5 13.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none">
      <path
        d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface RecentSearchesProps {
  userId: string;
  variant: 'center' | 'rail';
}

export function RecentSearches({ userId, variant }: RecentSearchesProps) {
  const t = useTranslations('search');
  const items = useRecentSearches(userId);

  if (items.length === 0) {
    return null;
  }

  const headingId = `recent-searches-${variant}-heading`;

  if (variant === 'rail') {
    return (
      <section
        aria-labelledby={headingId}
        data-testid="recent-searches-rail"
        className="mb-4 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id={headingId} className="text-sub font-semibold text-papel">
            {t('recentHeading')}
          </h2>
          <button
            type="button"
            onClick={() => clearRecentSearches(userId)}
            className="inline-flex min-h-11 cursor-pointer items-center px-1 text-caption font-semibold text-encarte transition-colors hover:text-papel"
          >
            {t('recentClearCta')}
          </button>
        </div>

        <ul aria-label={t('recentListAria')} className="divide-y divide-linha">
          {items.map((query) => (
            <li key={query} className="flex items-center gap-1">
              <Link
                href={buildSearchHref('tudo', query)}
                onClick={() => recordRecentSearch(userId, query)}
                className="group flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-control py-2 pr-2 transition-colors hover:text-agulha"
              >
                <SearchIcon />
                <span className="truncate text-caption text-papel transition-colors group-hover:text-agulha">
                  {query}
                </span>
              </Link>
              <button
                type="button"
                aria-label={t('recentRemoveAria', { query })}
                onClick={() => deleteRecentSearch(userId, query)}
                className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-encarte transition-colors hover:text-papel"
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section aria-labelledby={headingId} data-testid="recent-searches-center" className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-sub font-semibold text-papel">
          {t('recentHeading')}
        </h2>
        <button
          type="button"
          onClick={() => clearRecentSearches(userId)}
          className="inline-flex min-h-11 cursor-pointer items-center px-1 text-caption font-semibold text-encarte transition-colors hover:text-papel"
        >
          {t('recentClearCta')}
        </button>
      </div>

      <ul aria-label={t('recentListAria')} className="divide-y divide-linha">
        {items.map((query) => (
          <li key={query} className="flex items-center gap-1">
            <Link
              href={buildSearchHref('tudo', query)}
              onClick={() => recordRecentSearch(userId, query)}
              className="group -mx-2 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control px-2 py-2 transition-colors hover:bg-capa/70"
            >
              <SearchIcon />
              <span className="truncate text-body text-papel transition-colors group-hover:text-agulha">
                {query}
              </span>
            </Link>
            <button
              type="button"
              aria-label={t('recentRemoveAria', { query })}
              onClick={() => deleteRecentSearch(userId, query)}
              className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-encarte transition-colors hover:text-papel"
            >
              <CloseIcon />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
