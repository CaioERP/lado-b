'use client';

import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { Sheet } from '@/components/ui/sheet';
import { StreamingLinks } from '@/components/ui/streaming-links';
import type { ListenQueueItem } from '@/lib/data/reviews';
import { formatAlbumDuration } from '@/lib/domain/listen-queue';
import { formatScore } from '@/lib/domain/score';
import { buildStreamingLinks } from '@/lib/domain/streaming';
import { useTranslations } from '@/lib/i18n/client';

interface QueueAlbumSheetProps {
  item: ListenQueueItem;
  open: boolean;
  removing: boolean;
  error: string | null;
  onClose: () => void;
  onRate: () => void;
  onRemove: () => void;
}

const secondaryActionClassName =
  'inline-flex min-h-11 w-full items-center justify-center rounded-control border border-borda-controle bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha';

export function QueueAlbumSheet({
  item,
  open,
  removing,
  error,
  onClose,
  onRate,
  onRemove,
}: QueueAlbumSheetProps) {
  const t = useTranslations('queue');
  const streamingId = useId();
  const [listenOpen, setListenOpen] = useState(false);

  const streaming = useMemo(
    () =>
      buildStreamingLinks({
        title: item.album.title,
        artist: item.album.artist,
        deezerUrl: item.album.deezerUrl,
      }),
    [item.album.title, item.album.artist, item.album.deezerUrl],
  );

  const duration = formatAlbumDuration(item.durationSeconds);
  const recommender = item.recommendedBy;
  const albumHref = `/album/${item.album.id}`;
  const metaLines = [item.album.year ? String(item.album.year) : null, duration].filter(
    (line): line is string => line !== null,
  );

  function handleClose() {
    if (removing) {
      return;
    }
    setListenOpen(false);
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title={item.album.title}
      description={item.album.artist}
      variant="modal"
    >
      {open ? (
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <Cover
              src={item.album.coverUrl}
              alt=""
              size="lg"
              seed={`${item.album.artist}-${item.album.title}`}
            />
            <div className="min-w-0 flex-1 space-y-2">
              {metaLines.length > 0 ? (
                <p className="text-caption tabular-nums text-encarte">{metaLines.join(' · ')}</p>
              ) : null}

              {recommender ? (
                <p className="flex items-center gap-2 text-caption text-papel">
                  <Avatar
                    decorative
                    size="sm"
                    name={recommender.displayName || recommender.username}
                    src={recommender.avatarUrl}
                    color={recommender.avatarColor}
                  />
                  <span className="min-w-0">
                    {recommender.score !== null
                      ? t('recommendedByWithScore', {
                          name: recommender.displayName || recommender.username,
                          score: formatScore(recommender.score),
                        })
                      : t('recommendedBy', {
                          name: recommender.displayName || recommender.username,
                        })}
                  </span>
                </p>
              ) : null}

              {item.viewerScore !== null ? (
                <p className="text-caption font-semibold tabular-nums text-agulha">
                  {t('yourScore', { score: formatScore(item.viewerScore) })}
                </p>
              ) : null}
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-caption text-atrito">
              {error}
            </p>
          ) : null}

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="primary"
              fullWidth
              aria-expanded={listenOpen}
              aria-controls={streamingId}
              onClick={() => setListenOpen((prev) => !prev)}
            >
              {t('listenCta')}
            </Button>

            {listenOpen ? (
              <StreamingLinks
                id={streamingId}
                label={t('streamingAria')}
                streaming={streaming}
                className="flex flex-wrap items-center gap-2"
              />
            ) : null}

            {item.viewerScore !== null ? (
              <Link href={albumHref} className={secondaryActionClassName}>
                {t('reviewScoreCta')}
              </Link>
            ) : (
              <Button type="button" variant="secondary" fullWidth onClick={onRate}>
                {t('rateCta')}
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-linha pt-3">
            <Link
              href={albumHref}
              className="inline-flex min-h-11 items-center rounded-control text-caption font-semibold text-papel underline-offset-4 hover:underline"
            >
              {t('openAlbumCta')}
            </Link>
            <Button
              type="button"
              variant="ghost"
              loading={removing}
              onClick={onRemove}
              className="text-atrito hover:text-atrito"
            >
              {t('removeCta')}
            </Button>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
