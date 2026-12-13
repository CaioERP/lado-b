import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { searchDeezerAlbums } from '@/lib/catalog/deezer';
import type { DeezerAlbumSearchItem } from '@/lib/catalog/deezer-types';
import { getViewerMatchesByDeezerIds, type ViewerSearchMatch } from '@/lib/data/albums';
import { getCurrentSession, getFollowingIdSet } from '@/lib/data/profiles';
import { formatScore } from '@/lib/domain/score';
import { normalizeSearchQuery } from '@/lib/domain/search';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Buscar',
};

interface BuscarPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

type SearchTab = 'albuns' | 'pessoas';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function normalizeAlbumQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 80).trim();
}

function buildSearchHref(tab: SearchTab, query: string): string {
  const params = new URLSearchParams();
  if (tab === 'pessoas') {
    params.set('tipo', 'pessoas');
  }
  if (query) {
    params.set('q', query);
  }
  const qs = params.toString();
  return qs ? `/buscar?${qs}` : '/buscar';
}

export default async function BuscarPage({ searchParams }: BuscarPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login?next=/buscar');
  }

  const params = await searchParams;
  const rawTab = firstParam(params.tipo).trim().toLowerCase();
  const activeTab: SearchTab = rawTab === 'pessoas' ? 'pessoas' : 'albuns';
  const rawQuery = firstParam(params.q);
  const query =
    activeTab === 'pessoas' ? normalizeSearchQuery(rawQuery) : normalizeAlbumQuery(rawQuery);

  let albumResults: DeezerAlbumSearchItem[] = [];
  let albumMatches = new Map<number, ViewerSearchMatch>();
  let albumErrorMessage: string | null = null;

  let peopleResults: {
    id: string;
    username: string;
    display_name: string;
    bio: string | null;
    avatar_url: string | null;
    avatar_color: string;
  }[] = [];
  let followingSet = new Set<string>();
  let peopleError = false;

  if (query) {
    if (activeTab === 'albuns') {
      const searchRes = await searchDeezerAlbums(query, 15);
      if (!searchRes.ok) {
        albumErrorMessage = searchRes.message;
      } else {
        albumResults = searchRes.data;
        if (albumResults.length > 0) {
          albumMatches = await getViewerMatchesByDeezerIds(
            session.supabase,
            session.user.id,
            albumResults.map((album) => album.deezerId),
          );
        }
      }
    } else {
      const { data, error } = await session.supabase.rpc('search_profiles', {
        search_query: query,
        max_results: 20,
      });

      if (error) {
        peopleError = true;
      } else if (data) {
        peopleResults = data.filter(
          (person) => person.id !== session.user.id && Boolean(person.username),
        );
        followingSet = await getFollowingIdSet(
          session.supabase,
          session.user.id,
          peopleResults.map((person) => person.id),
        );
      }
    }
  }

  const albumsTabHref = buildSearchHref('albuns', query);
  const peopleTabHref = buildSearchHref('pessoas', query);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">Buscar</h1>
        <p className="text-body text-encarte">
          {activeTab === 'albuns'
            ? 'Procure discos pelo nome ou artista para avaliar ou colocar na fila.'
            : 'Encontre amigos pelo nome ou @username para seguir.'}
        </p>
      </header>

      <nav aria-label="Tipo de busca" className="flex items-center gap-2 border-b border-linha">
        <Link
          href={albumsTabHref}
          aria-current={activeTab === 'albuns' ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
            activeTab === 'albuns'
              ? 'border-agulha text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          Álbuns
        </Link>
        <Link
          href={peopleTabHref}
          aria-current={activeTab === 'pessoas' ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
            activeTab === 'pessoas'
              ? 'border-agulha text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          Pessoas
        </Link>
      </nav>

      <form method="get" action="/buscar" role="search" className="flex items-stretch gap-2.5">
        {activeTab === 'pessoas' ? <input type="hidden" name="tipo" value="pessoas" /> : null}
        <label htmlFor="search-input" className="sr-only">
          {activeTab === 'albuns'
            ? 'Buscar por álbum ou artista'
            : 'Buscar por nome ou @username'}
        </label>
        <input
          id="search-input"
          name="q"
          type="search"
          defaultValue={rawQuery}
          placeholder={activeTab === 'albuns' ? 'Álbum ou artista' : 'Nome ou @username'}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={activeTab === 'albuns' ? 80 : 60}
          className="min-h-11 min-w-0 flex-1 rounded-control border border-linha bg-capa px-3.5 py-2.5 text-body text-papel placeholder:text-encarte/70 focus:border-agulha focus:outline-none"
        />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      {activeTab === 'albuns' ? (
        !query ? (
          <section className="border-t border-linha pt-6">
            <p className="max-w-[55ch] text-body text-encarte">
              Digite o título de um disco ou o nome de um artista para buscar no catálogo do Deezer.
            </p>
          </section>
        ) : albumErrorMessage ? (
          <section className="space-y-3 border-t border-linha pt-6">
            <p role="alert" className="text-body text-atrito">
              {albumErrorMessage}
            </p>
            <Link
              href={buildSearchHref('albuns', query)}
              className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
            >
              Tentar novamente
            </Link>
          </section>
        ) : albumResults.length === 0 ? (
          <section className="space-y-3 border-t border-linha pt-6">
            <p className="max-w-[55ch] text-body text-encarte">
              Nenhum álbum encontrado para &ldquo;{query}&rdquo;. Confira a grafia ou tente buscar
              pelo nome do artista.
            </p>
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
            >
              Limpar busca
            </Link>
          </section>
        ) : (
          <section className="space-y-2 border-t border-linha pt-4">
            <p className="text-caption tabular-nums text-encarte">
              {albumResults.length}{' '}
              {albumResults.length === 1 ? 'álbum encontrado' : 'álbuns encontrados'}
            </p>

            <List aria-label="Resultados da busca de álbuns">
              {albumResults.map((album) => {
                const match = albumMatches.get(album.deezerId);
                const href = match?.albumId
                  ? `/album/${match.albumId}`
                  : `/album/deezer/${album.deezerId}`;

                return (
                  <ListRow
                    key={album.deezerId}
                    href={href}
                    leading={
                      <Cover
                        src={album.coverUrl}
                        alt={`Capa de ${album.title}`}
                        size="sm"
                        seed={`${album.artist}-${album.title}`}
                      />
                    }
                  >
                    <p className="truncate text-body font-semibold text-papel">{album.title}</p>
                    <p className="truncate text-caption text-encarte">{album.artist}</p>
                    {album.year ? (
                      <p className="text-caption tabular-nums text-encarte">{album.year}</p>
                    ) : null}
                    {match && match.score !== null ? (
                      <p className="mt-0.5 text-caption font-semibold tabular-nums text-agulha">
                        Você já avaliou · {formatScore(match.score)}
                      </p>
                    ) : null}
                  </ListRow>
                );
              })}
            </List>
          </section>
        )
      ) : !query ? (
        <section className="border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            Digite um nome ou @username acima para encontrar amigos no Lado B.
          </p>
        </section>
      ) : peopleError ? (
        <section className="border-t border-linha pt-6">
          <p role="alert" className="text-body text-atrito">
            Não foi possível concluir a busca agora. Tente novamente em instantes.
          </p>
        </section>
      ) : peopleResults.length === 0 ? (
        <section className="space-y-3 border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            Nenhuma pessoa encontrada para &ldquo;{query}&rdquo;. Confira a grafia ou tente outro
            nome.
          </p>
          <Link
            href="/buscar?tipo=pessoas"
            className="inline-flex min-h-11 items-center text-caption text-papel underline underline-offset-4 hover:text-agulha"
          >
            Limpar busca
          </Link>
        </section>
      ) : (
        <section className="space-y-2 border-t border-linha pt-4">
          <p className="text-caption tabular-nums text-encarte">
            {peopleResults.length}{' '}
            {peopleResults.length === 1 ? 'pessoa encontrada' : 'pessoas encontradas'}
          </p>

          <List aria-label="Resultados da busca de pessoas">
            {peopleResults.map((person) => {
              const isFollowing = followingSet.has(person.id);
              return (
                <ListRow
                  key={person.id}
                  href={`/u/${person.username}`}
                  leading={
                    <Avatar
                      name={person.display_name}
                      src={person.avatar_url}
                      color={person.avatar_color}
                      size="md"
                      decorative
                    />
                  }
                  trailing={
                    isFollowing ? (
                      <span className="rounded-pill border border-linha bg-capa px-2.5 py-1 text-caption text-encarte">
                        Seguindo
                      </span>
                    ) : null
                  }
                >
                  <p className="truncate text-body font-semibold text-papel">
                    {person.display_name}
                  </p>
                  <p className="truncate text-caption text-encarte">@{person.username}</p>
                </ListRow>
              );
            })}
          </List>
        </section>
      )}
    </div>
  );
}
