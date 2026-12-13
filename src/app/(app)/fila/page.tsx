import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RecommendationsSection } from '@/components/retention/recommendations-section';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { getMatchRecommendations } from '@/lib/data/retention';
import { getViewerListenQueue } from '@/lib/data/reviews';
import { formatScore } from '@/lib/domain/score';
import { getSessionIdentity } from '@/lib/supabase/server';
import { QueueRemoveButton } from './queue-remove-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Fila',
};

export default async function FilaPage() {
  const session = await getSessionIdentity();
  if (!session) {
    redirect('/login?next=/fila');
  }

  const [items, recommendations] = await Promise.all([
    getViewerListenQueue(session.supabase, session.user.id),
    getMatchRecommendations(session.supabase, 10),
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">Fila</h1>
        <p className="text-body text-encarte">
          Discos que você salvou para ouvir com calma depois. Só você vê esta lista.
        </p>
      </header>

      {items.length === 0 ? (
        <section className="space-y-4 border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            Sua fila está vazia. Busque discos que você quer ouvir e clique em &ldquo;Quero
            ouvir&rdquo;.
          </p>
          <Link
            href="/buscar"
            className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
          >
            Buscar discos
          </Link>
        </section>
      ) : (
        <section className="space-y-2 border-t border-linha pt-4">
          <p className="text-caption tabular-nums text-encarte">
            {items.length} {items.length === 1 ? 'disco na fila' : 'discos na fila'}
          </p>

          <List aria-label="Sua fila para ouvir">
            {items.map((item) => (
              <li key={item.albumId} className="flex min-h-11 items-center gap-3 py-3">
                <Link
                  href={`/album/${item.album.id}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 rounded-control py-1 transition-colors hover:text-agulha"
                >
                  <Cover
                    src={item.album.coverUrl}
                    alt={`Capa de ${item.album.title}`}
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
                        Você já avaliou · {formatScore(item.viewerScore)}
                      </p>
                    ) : null}
                    {item.recommendedBy ? (
                      <p className="mt-0.5 text-caption text-contraponto">
                        Indicado por @{item.recommendedBy.username}
                      </p>
                    ) : null}
                  </div>
                </Link>

                <QueueRemoveButton albumId={item.albumId} albumTitle={item.album.title} />
              </li>
            ))}
          </List>
        </section>
      )}

      <RecommendationsSection items={recommendations} variant="queue" />
    </div>
  );
}
