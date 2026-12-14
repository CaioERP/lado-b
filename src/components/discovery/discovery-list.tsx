'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import {
  addDiscoveryAlbumToQueueAction,
  submitDiscoveryFeedbackAction,
} from '@/lib/actions/discovery';
import {
  formatDeezerFansPtBr,
  formatFriendDiscoveryReason,
  type DiscoveryFeedbackKind,
  type DiscoveryLevel,
  type RankedDiscoveryItem,
} from '@/lib/domain/discovery';
import { formatScore } from '@/lib/domain/score';

interface DiscoveryListProps {
  items: RankedDiscoveryItem[];
  level: DiscoveryLevel;
  coldMetrics?: {
    deezerCalls: number;
    elapsedMs: number;
  };
}

export function DiscoveryList({ items, level, coldMetrics }: DiscoveryListProps) {
  const router = useRouter();
  const [dismissedIds, setDismissedIds] = useState<Record<number, boolean>>({});
  const [queuedIds, setQueuedIds] = useState<Record<number, boolean>>({});
  const [pendingQueueId, setPendingQueueId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const visibleItems = items.filter((item) => !dismissedIds[item.candidate.deezerAlbumId]);

  function handleAddToQueue(item: RankedDiscoveryItem) {
    const albumId = item.candidate.deezerAlbumId;
    const albumTitle = item.candidate.title;

    setError(null);
    setNotice(null);
    setPendingQueueId(albumId);

    startTransition(async () => {
      const result = await addDiscoveryAlbumToQueueAction(albumId);
      setPendingQueueId(null);

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setQueuedIds((prev) => ({ ...prev, [albumId]: true }));
      setNotice(`"${albumTitle}" adicionado à sua fila`);
      router.refresh();
    });
  }

  function handleFeedback(item: RankedDiscoveryItem, kind: DiscoveryFeedbackKind) {
    const albumId = item.candidate.deezerAlbumId;
    const albumTitle = item.candidate.title;
    const artistId = item.candidate.deezerArtistId;

    setError(null);
    setDismissedIds((prev) => ({ ...prev, [albumId]: true }));
    setNotice(
      kind === 'known'
        ? `"${albumTitle}" marcado como já conhecido`
        : `"${albumTitle}" removido das sugestões`,
    );

    startTransition(async () => {
      const result = await submitDiscoveryFeedbackAction(albumId, kind, artistId);
      if (!result.ok) {
        setDismissedIds((prev) => {
          const next = { ...prev };
          delete next[albumId];
          return next;
        });
        setNotice(null);
        setError(result.error);
        return;
      }

      router.refresh();
    });
  }

  return (
    <section
      aria-label="Sugestões de discos"
      data-cold-deezer-calls={coldMetrics?.deezerCalls}
      data-cold-elapsed-ms={coldMetrics?.elapsedMs}
      className="space-y-4"
    >
      {notice ? (
        <p role="status" aria-live="polite" className="text-caption font-semibold text-agulha">
          {notice}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-caption text-atrito">
          {error}
        </p>
      ) : null}

      {visibleItems.length === 0 ? (
        <div className="space-y-3 border-t border-linha pt-6">
          <p className="max-w-[58ch] text-body text-encarte">
            {level === 'ladob'
              ? 'Nenhum disco fora do radar apareceu neste nível agora. Experimente Equilibrado ou clique em Novas sugestões.'
              : 'Você já viu todas as sugestões deste lote. Troque de nível ou clique em Novas sugestões mais tarde.'}
          </p>
          {level === 'ladob' ? (
            <Link
              href="/descobrir?nivel=equilibrado"
              className="inline-flex min-h-11 items-center text-caption font-semibold text-papel underline underline-offset-4 hover:text-agulha"
            >
              Ver nível Equilibrado
            </Link>
          ) : null}
        </div>
      ) : (
        <List aria-label="Discos sugeridos">
          {visibleItems.map((item) => {
            const c = item.candidate;
            const isQueued = Boolean(queuedIds[c.deezerAlbumId]);
            const isQueueLoading = isPending && pendingQueueId === c.deezerAlbumId;

            return (
              <li
                key={c.deezerAlbumId}
                data-testid="discovery-item"
                data-deezer-album-id={c.deezerAlbumId}
                className="space-y-3 py-4"
              >
                <div className="flex items-start gap-3.5">
                  <Link
                    href={`/album/deezer/${c.deezerAlbumId}`}
                    className="group flex min-h-11 min-w-0 flex-1 items-start gap-3.5 rounded-control py-0.5 transition-colors"
                  >
                    <Cover src={c.coverUrl} alt="" size="md" seed={`${c.artistName}-${c.title}`} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 truncate text-body font-semibold text-papel group-hover:text-agulha">
                          {c.title}
                        </p>
                        {item.wildcard ? (
                          <span className="inline-flex shrink-0 items-center rounded-pill border border-contraponto/50 bg-contraponto/15 px-2.5 py-0.5 text-caption font-semibold leading-snug text-contraponto">
                            Aposta
                          </span>
                        ) : null}
                      </div>

                      {item.wildcard ? (
                        <p className="text-caption text-contraponto/90">
                          Sugestão mais ousada, fora do seu radar habitual
                        </p>
                      ) : null}

                      <p className="truncate text-caption text-encarte">
                        {c.artistName}
                        {c.year ? (
                          <span className="tabular-nums text-encarte"> · {c.year}</span>
                        ) : null}
                      </p>

                      {c.source === 'graph' ? (
                        <p className="text-caption text-papel/90">
                          Porque você deu{' '}
                          <span className="font-semibold tabular-nums">
                            {formatScore(c.reason.seedScore)}
                          </span>{' '}
                          pro <em className="italic">{c.reason.seedAlbumTitle}</em>
                          {c.reason.viaArtistName ? `, via ${c.reason.viaArtistName}` : ''}
                        </p>
                      ) : (
                        <p className="text-caption font-semibold tabular-nums text-contraponto">
                          {formatFriendDiscoveryReason(c.reason)}
                        </p>
                      )}

                      <p className="text-caption tabular-nums text-encarte">
                        {formatDeezerFansPtBr(item.effectiveArtistFans)}
                      </p>
                    </div>
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:pl-[4.875rem]">
                  <Button
                    type="button"
                    variant="secondary"
                    className="px-2! text-caption!"
                    disabled={isQueued || (pendingQueueId !== null && !isQueueLoading)}
                    loading={isQueueLoading}
                    onClick={() => handleAddToQueue(item)}
                    aria-label={isQueued ? `Na fila: ${c.title}` : `Pôr na fila: ${c.title}`}
                  >
                    {isQueued ? 'Na fila' : 'Pôr na fila'}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    className="px-2! text-caption!"
                    onClick={() => handleFeedback(item, 'known')}
                    aria-label={`Já conheço ${c.title}`}
                  >
                    Já conheço
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    className="px-2! text-caption!"
                    onClick={() => handleFeedback(item, 'dislike')}
                    aria-label={`Não curti ${c.title}`}
                  >
                    Não curti
                  </Button>
                </div>
              </li>
            );
          })}
        </List>
      )}
    </section>
  );
}
