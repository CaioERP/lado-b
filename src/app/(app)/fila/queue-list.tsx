'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Cover } from '@/components/ui/cover';
import { EditListToggleButton, RemoveItemButton } from '@/components/ui/list-edit-controls';
import { List } from '@/components/ui/list-row';
import { toggleListenQueueAction } from '@/lib/actions/queue';
import type { ListenQueueItem } from '@/lib/data/reviews';
import { formatScore } from '@/lib/domain/score';
import { useTranslations } from '@/lib/i18n/client';

interface QueueListProps {
  items: ListenQueueItem[];
}

export function QueueList({ items }: QueueListProps) {
  const t = useTranslations('queue');
  const [editing, setEditing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleRemove(albumId: string) {
    setError(null);
    setRemovingId(albumId);
    startTransition(async () => {
      const result = await toggleListenQueueAction(albumId, false);
      setRemovingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (items.length <= 1) {
        setEditing(false);
      }
    });
  }

  return (
    <section className="space-y-2 border-t border-linha pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption tabular-nums text-encarte">
          {t('itemsCount', { count: items.length })}
        </p>

        <EditListToggleButton
          editing={editing}
          onToggle={() => {
            setError(null);
            setEditing((prev) => !prev);
          }}
          editAriaLabel={t('editQueueAria')}
          doneAriaLabel={t('doneEditingQueueAria')}
        />
      </div>

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      <List aria-label={t('listAria')}>
        {items.map((item) => {
          const isRemovingThis = isPending && removingId === item.albumId;
          return (
            <li key={item.albumId} className="flex min-h-11 items-center gap-3 py-3">
              <Link
                href={`/album/${item.album.id}`}
                className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control py-1 transition-colors hover:text-agulha"
              >
                <Cover
                  src={item.album.coverUrl}
                  alt=""
                  size="sm"
                  seed={`${item.album.artist}-${item.album.title}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-semibold text-papel group-hover:text-agulha">
                    {item.album.title}
                  </p>
                  <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                  {item.album.year ? (
                    <p className="text-caption tabular-nums text-encarte">{item.album.year}</p>
                  ) : null}
                  {item.viewerScore !== null ? (
                    <p className="mt-0.5 text-caption font-semibold tabular-nums text-agulha">
                      {t('alreadyRated', { score: formatScore(item.viewerScore) })}
                    </p>
                  ) : null}
                  {item.recommendedBy ? (
                    <p className="mt-0.5 text-caption text-contraponto">
                      {t('recommendedBy', { username: item.recommendedBy.username })}
                    </p>
                  ) : null}
                </div>
              </Link>

              {editing ? (
                <RemoveItemButton
                  disabled={isPending}
                  loading={isRemovingThis}
                  onClick={() => handleRemove(item.albumId)}
                  ariaLabel={t('removeFromQueueAria', { title: item.album.title })}
                />
              ) : null}
            </li>
          );
        })}
      </List>
    </section>
  );
}
