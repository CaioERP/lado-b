'use client';

import { useRef, useState, type ReactNode } from 'react';

interface ArtistFriendsExpandProps {
  listAria: string;
  initialCount: number;
  initialRows: ReactNode;
  extraRows: ReactNode;
  showMoreLabel: string | null;
  variant: 'main' | 'rail';
}

export function ArtistFriendsExpand({
  listAria,
  initialCount,
  initialRows,
  extraRows,
  showMoreLabel,
  variant,
}: ArtistFriendsExpandProps) {
  const [expanded, setExpanded] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  function handleExpand() {
    setExpanded(true);
    window.requestAnimationFrame(() => {
      const links = listRef.current?.querySelectorAll<HTMLAnchorElement>('li a');
      links?.[initialCount]?.focus();
    });
  }

  return (
    <>
      <ul ref={listRef} aria-label={listAria} className="divide-y divide-linha">
        {initialRows}
        {expanded ? extraRows : null}
      </ul>

      {!expanded && showMoreLabel ? (
        <div className={variant === 'rail' ? 'pt-2' : 'pt-1'}>
          <button
            type="button"
            onClick={handleExpand}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-borda-controle bg-capa px-4 py-2 text-caption font-semibold text-papel transition-colors hover:bg-linha"
          >
            {showMoreLabel}
          </button>
        </div>
      ) : null}
    </>
  );
}
