'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import type { StreamingLinks } from '@/lib/domain/streaming';
import { useTranslations } from '@/lib/i18n/client';

interface RoundListenActionsProps {
  albumHref: string;
  streaming: StreamingLinks;
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      className={['shrink-0 transition-transform', open ? 'rotate-180' : ''].join(' ')}
    >
      <path
        d="M3.5 5.25L7 8.75L10.5 5.25"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Neutral secondary actions shown below the blind progress card: "Ouvir" (expandable streaming
 * links) and "Página do disco".
 */
export function RoundListenActions({ albumHref, streaming }: RoundListenActionsProps) {
  const t = useTranslations('rounds');
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [listenOpen, setListenOpen] = useState(false);

  useEffect(() => {
    if (!listenOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setListenOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setListenOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [listenOpen]);

  return (
    <div ref={containerRef} className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={listenOpen}
          aria-controls={menuId}
          onClick={() => setListenOpen((prev) => !prev)}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
        >
          <span>{t('listenButton')}</span>
          <ChevronIcon open={listenOpen} />
        </button>

        <Link
          href={albumHref}
          className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-4 py-2 text-caption font-semibold text-papel transition-colors hover:border-encarte hover:bg-capa"
        >
          {t('menuAlbumPage')}
        </Link>
      </div>

      {listenOpen ? (
        <div
          id={menuId}
          aria-label={t('streamingServicesAria')}
          className="flex flex-wrap items-center gap-2 rounded-control border border-linha bg-capa p-2"
        >
          <a
            href={streaming.deezer}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setListenOpen(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60"
          >
            Deezer
          </a>
          <a
            href={streaming.spotify}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setListenOpen(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60"
          >
            Spotify
          </a>
          <a
            href={streaming.youtubeMusic}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setListenOpen(false)}
            className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-3.5 py-2 text-caption font-semibold text-papel transition-colors hover:border-papel/70 hover:bg-linha/60"
          >
            YouTube Music
          </a>
        </div>
      ) : null}
    </div>
  );
}
