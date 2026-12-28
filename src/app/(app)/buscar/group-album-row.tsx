import Link from 'next/link';
import type { ReactNode } from 'react';
import { Cover } from '@/components/ui/cover';
import { formatScore } from '@/lib/domain/score';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

interface GroupAlbumRowProps {
  albumId: string | null;
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  viewerScore: number | null;
  membersRatedLabel: string | null;
  suggestedBy?: string | null;
  locale: Locale;
  action: ReactNode;
}

export function GroupAlbumRow({
  albumId,
  deezerId,
  title,
  artist,
  year,
  coverUrl,
  viewerScore,
  membersRatedLabel,
  suggestedBy = null,
  locale,
  action,
}: GroupAlbumRowProps) {
  const t = getTranslator(locale, 'search');
  const href = albumId ? `/album/${albumId}` : `/album/deezer/${deezerId}`;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <Link
        href={href}
        className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control"
      >
        <Cover src={coverUrl} alt="" size="sm" seed={`${artist}-${title}`} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
            {title}
          </p>
          <p className="truncate text-caption text-encarte">{artist}</p>
          {year ? <p className="text-caption tabular-nums text-encarte">{year}</p> : null}
          {viewerScore !== null ? (
            <p className="mt-0.5 text-caption font-semibold tabular-nums text-agulha">
              {t('alreadyRated', { score: formatScore(viewerScore) })}
            </p>
          ) : null}
          {suggestedBy ? (
            <p className="mt-0.5 text-caption text-encarte">
              {t('suggestedByName', { name: suggestedBy })}
            </p>
          ) : null}
          {membersRatedLabel ? (
            <p className="mt-0.5 text-caption text-encarte">{membersRatedLabel}</p>
          ) : null}
        </div>
      </Link>

      {action}
    </li>
  );
}
