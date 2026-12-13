import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { List, ListRow } from '@/components/ui/list-row';
import { getViewerGroups } from '@/lib/data/groups';
import { getSessionIdentity } from '@/lib/supabase/server';
import {
  formatGroupAlbumCount,
  formatMemberCount,
  USER_MAX_GROUPS,
} from '@/lib/domain/group';
import { CreateGroupSheet } from './create-group-sheet';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Grupos',
};

export default async function GruposPage() {
  const session = await getSessionIdentity();
  if (!session) {
    redirect('/login?next=/grupos');
  }

  const groups = await getViewerGroups(session.supabase, session.user.id);
  const atLimit = groups.length >= USER_MAX_GROUPS;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="display-condensed text-headline text-papel">Grupos</h1>
          <p className="text-body text-encarte">
            Grupos privados para ouvir discos e comparar notas com amigos.
          </p>
        </div>

        <CreateGroupSheet atLimit={atLimit} />
      </header>

      {atLimit ? (
        <p
          role="status"
          className="rounded-control border border-linha bg-capa px-4 py-3 text-caption text-encarte"
        >
          Você chegou ao limite de {USER_MAX_GROUPS} grupos. Saia de um grupo para criar ou entrar
          em outro.
        </p>
      ) : null}

      {groups.length === 0 ? (
        <section className="space-y-4 border-t border-linha pt-8">
          <p className="max-w-[52ch] text-body text-encarte">
            Nenhum grupo ainda. Crie um e chame os amigos.
          </p>
        </section>
      ) : (
        <section aria-label="Seus grupos" className="border-t border-linha pt-2">
          <List aria-label="Lista de grupos">
            {groups.map((group) => {
              const visibleAvatars = group.memberAvatars.slice(0, 4);
              const overflowCount = Math.max(0, group.memberCount - visibleAvatars.length);

              return (
                <ListRow
                  key={group.id}
                  href={`/grupos/${group.id}`}
                  trailing={
                    <div
                      className="flex items-center -space-x-2"
                      aria-label={formatMemberCount(group.memberCount)}
                    >
                      {visibleAvatars.map((member) => (
                        <Avatar
                          key={member.id}
                          name={member.displayName}
                          src={member.avatarUrl}
                          color={member.avatarColor}
                          size="sm"
                          decorative
                          className="ring-2 ring-vinil"
                        />
                      ))}
                      {overflowCount > 0 ? (
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-pill bg-capa text-[0.75rem] font-semibold tabular-nums text-encarte ring-2 ring-vinil">
                          +{overflowCount}
                        </span>
                      ) : null}
                    </div>
                  }
                >
                  <p className="truncate text-body font-semibold text-papel">{group.name}</p>
                  <p className="text-caption tabular-nums text-encarte">
                    {formatMemberCount(group.memberCount)}
                  </p>
                  <p className="text-caption tabular-nums text-encarte/85">
                    {formatGroupAlbumCount(group.albumCount)}
                  </p>
                </ListRow>
              );
            })}
          </List>
        </section>
      )}
    </div>
  );
}
