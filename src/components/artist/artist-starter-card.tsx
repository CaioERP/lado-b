'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { Surface } from '@/components/ui/surface';
import { addArtistDeezerAlbumToQueueAction } from '@/lib/actions/artist';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import type { ArtistStarterSuggestion } from '@/lib/domain/artist';
import { formatAverageScore } from '@/lib/domain/score';
import { useTranslations } from '@/lib/i18n/client';

interface ArtistStarterCardProps {
  artistName: string;
  /** Null when nothing is left to suggest. The card already on screen stays until the next visit. */
  starter: ArtistStarterSuggestion | null;
}

export function ArtistStarterCard({ artistName, starter }: ArtistStarterCardProps) {
  // Keep the arrival suggestion stable during this visit (even across background catalog refreshes
  // or after saving it to the queue, when the server may have nothing else to suggest).
  const [pinned] = useState(starter);

  return pinned ? (
    <PinnedStarterCard artistName={artistName} pinned={pinned} starter={starter} />
  ) : null;
}

interface PinnedStarterCardProps extends ArtistStarterCardProps {
  pinned: ArtistStarterSuggestion;
}

function PinnedStarterCard({ artistName, pinned, starter }: PinnedStarterCardProps) {
  const t = useTranslations('artist');
  const [queuedAlbumId, setQueuedAlbumId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const refreshed = starter?.deezerId === pinned.deezerId ? starter : null;
  const displayedYear = pinned.year ?? refreshed?.year ?? null;
  const effectiveLocalId = queuedAlbumId ?? pinned.localAlbumId ?? refreshed?.localAlbumId ?? null;
  const albumHref = effectiveLocalId
    ? `/album/${effectiveLocalId}`
    : `/album/deezer/${pinned.deezerId}`;

  function handleQueue() {
    setError(null);
    startTransition(async () => {
      if (effectiveLocalId) {
        const result = await toggleListenQueueAction(effectiveLocalId, true);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setSaved(true);
        return;
      }

      const result = await addArtistDeezerAlbumToQueueAction(pinned.deezerId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setQueuedAlbumId(result.albumId);
      setSaved(true);
    });
  }

  return (
    <section aria-labelledby="artist-starter-heading" data-testid="artist-starter">
      <Surface as="div" padding="md" className="space-y-4">
        <h2 id="artist-starter-heading" className="text-sub font-semibold text-papel">
          {t('starterHeading')}
        </h2>

        <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-4 gap-y-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-5">
          <Cover
            src={pinned.coverUrl}
            alt=""
            size="lg"
            seed={`${artistName}-${pinned.title}`}
            className="sm:row-span-2"
          />

          <div className="min-w-0 space-y-1.5">
            <p className="display-condensed text-title text-papel">{pinned.title}</p>

            {displayedYear !== null ? (
              <p className="text-caption tabular-nums text-encarte">{displayedYear}</p>
            ) : null}

            {pinned.friendCount > 0 ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="flex items-center -space-x-1.5" aria-hidden="true">
                  {pinned.friends.slice(0, 3).map((friend) => (
                    <Avatar
                      key={friend.id}
                      name={friend.displayName}
                      src={friend.avatarUrl}
                      color={friend.avatarColor}
                      size="sm"
                      decorative
                      className="ring-2 ring-capa"
                    />
                  ))}
                </div>
                <p className="text-caption font-semibold tabular-nums text-contraponto">
                  {t('starterFriendsSummary', {
                    count: pinned.friendCount,
                    score: formatAverageScore(pinned.friendAverage),
                  })}
                </p>
              </div>
            ) : null}
          </div>

          <div className="col-span-2 space-y-2 sm:col-span-1 sm:col-start-2">
            <div className="flex flex-wrap items-center gap-2.5">
              {!saved ? (
                <Button type="button" variant="primary" loading={isPending} onClick={handleQueue}>
                  {t('starterQueueAction')}
                </Button>
              ) : (
                <Link
                  href="/fila"
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
                >
                  {t('starterQueuedAction')}
                </Link>
              )}

              <Link
                href={albumHref}
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-borda-controle bg-vinil px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
              >
                {t('starterOpenAlbumAction')}
              </Link>
            </div>

            <p role="status" className={saved ? 'text-caption text-encarte' : 'sr-only'}>
              {saved ? t('starterQueuedStatus', { title: pinned.title }) : ''}
            </p>

            {error ? (
              <p role="alert" className="text-caption text-atrito">
                {error}
              </p>
            ) : null}
          </div>
        </div>
      </Surface>
    </section>
  );
}
