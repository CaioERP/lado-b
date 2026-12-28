'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Cover } from '@/components/ui/cover';
import { formatScore } from '@/lib/domain/score';
import { useTranslations } from '@/lib/i18n/client';
import { SearchCoverAction } from './search-cover-action';

interface SearchAlbumTileProps {
  deezerId?: number | null;
  localAlbumId: string | null;
  title: string;
  artist: string;
  coverUrl: string | null;
  viewerScore: number | null;
  inQueue: boolean;
  className?: string;
}

export function SearchAlbumTile({
  deezerId = null,
  localAlbumId,
  title,
  artist,
  coverUrl,
  viewerScore,
  inQueue,
  className = '',
}: SearchAlbumTileProps) {
  const t = useTranslations('search');
  const [error, setError] = useState<string | null>(null);
  const albumHref = localAlbumId ? `/album/${localAlbumId}` : `/album/deezer/${deezerId}`;

  return (
    <li className={['min-w-0', className].filter(Boolean).join(' ')}>
      <div className="relative">
        <Link
          href={albumHref}
          tabIndex={-1}
          aria-hidden="true"
          className="group block w-full rounded-cover"
        >
          <Cover
            src={coverUrl}
            alt=""
            size="full"
            sizes="(min-width: 768px) 125px, calc(33vw - 21px)"
            seed={`${artist}-${title}`}
            className="transition-opacity group-hover:opacity-90"
          />
        </Link>

        <SearchCoverAction
          albumTitle={title}
          deezerId={deezerId}
          localAlbumId={localAlbumId}
          viewerScore={viewerScore}
          initialInQueue={inQueue}
          onError={setError}
        />
      </div>

      <Link href={albumHref} className="group mt-2 block min-w-0 rounded-control">
        <span className="line-clamp-2 block text-caption font-semibold leading-snug text-papel transition-colors group-hover:text-agulha">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-caption text-encarte">{artist}</span>
        {viewerScore !== null ? (
          <span className="sr-only">
            {' '}
            · {t('yourScoreSr', { score: formatScore(viewerScore) })}
          </span>
        ) : null}
      </Link>

      {error ? (
        <p role="alert" className="mt-1 text-caption text-atrito">
          {error}
        </p>
      ) : null}
    </li>
  );
}
