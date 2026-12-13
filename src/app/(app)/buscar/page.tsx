import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { List, ListRow } from '@/components/ui/list-row';
import { getCurrentSession, getFollowingIdSet } from '@/lib/data/profiles';
import { normalizeSearchQuery } from '@/lib/domain/search';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Buscar pessoas',
};

interface BuscarPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

export default async function BuscarPage({ searchParams }: BuscarPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login?next=/buscar');
  }

  const params = await searchParams;
  const rawQuery = firstParam(params.q);
  const query = normalizeSearchQuery(rawQuery);

  let results: {
    id: string;
    username: string;
    display_name: string;
    bio: string | null;
    avatar_url: string | null;
    avatar_color: string;
  }[] = [];
  let searchError = false;

  if (query) {
    const { data, error } = await session.supabase.rpc('search_profiles', {
      search_query: query,
      max_results: 20,
    });

    if (error) {
      searchError = true;
    } else if (data) {
      results = data.filter((person) => person.id !== session.user.id && Boolean(person.username));
    }
  }

  const followingSet = await getFollowingIdSet(
    session.supabase,
    session.user.id,
    results.map((person) => person.id),
  );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="display-condensed text-headline text-papel">Buscar pessoas</h1>
        <p className="text-body text-encarte">
          Encontre amigos pelo nome ou @username para seguir.
        </p>
      </header>

      <form method="get" action="/buscar" role="search" className="flex items-stretch gap-2.5">
        <label htmlFor="search-people-input" className="sr-only">
          Buscar por nome ou @username
        </label>
        <input
          id="search-people-input"
          name="q"
          type="search"
          defaultValue={rawQuery}
          placeholder="Nome ou @username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={60}
          className="min-h-11 min-w-0 flex-1 rounded-control border border-linha bg-capa px-3.5 py-2.5 text-body text-papel placeholder:text-encarte/70 focus:border-agulha focus:outline-none"
        />
        <Button type="submit" variant="secondary">
          Buscar
        </Button>
      </form>

      {!query ? (
        <section className="border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            Digite um nome ou @username acima para encontrar amigos no Lado B.
          </p>
        </section>
      ) : searchError ? (
        <section className="border-t border-linha pt-6">
          <p role="alert" className="text-body text-atrito">
            Não foi possível concluir a busca agora. Tente novamente em instantes.
          </p>
        </section>
      ) : results.length === 0 ? (
        <section className="space-y-3 border-t border-linha pt-6">
          <p className="max-w-[55ch] text-body text-encarte">
            Nenhuma pessoa encontrada para &ldquo;{query}&rdquo;. Confira a grafia ou tente outro
            nome.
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
            {results.length} {results.length === 1 ? 'pessoa encontrada' : 'pessoas encontradas'}
          </p>

          <List aria-label="Resultados da busca de pessoas">
            {results.map((person) => {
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
