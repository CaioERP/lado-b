import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { isUuid } from '@/lib/data/albums';
import { getGroupDetail } from '@/lib/data/groups';
import { getCurrentSession } from '@/lib/data/profiles';
import { canManageGroup, formatMemberCount } from '@/lib/domain/group';
import { formatReviewDatePtBr } from '@/lib/domain/review';
import { GroupAlbumsList } from './group-albums-list';
import { GroupMembersList } from './group-members-list';

export const dynamic = 'force-dynamic';

interface GroupPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

type GroupTab = 'albuns' | 'atividade' | 'membros';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }
  return value ?? '';
}

function parseTab(raw: string): GroupTab {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'atividade' || normalized === 'membros') {
    return normalized;
  }
  return 'albuns';
}

export async function generateMetadata({ params }: GroupPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) {
    return { title: 'Grupo não encontrado' };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { title: 'Grupo' };
  }

  const { data } = await session.supabase
    .from('groups')
    .select('name')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    return { title: 'Grupo não encontrado' };
  }

  return { title: data.name };
}

export default async function GroupPage({ params, searchParams }: GroupPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect('/login');
  }

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const detail = await getGroupDetail(session.supabase, id, session.user.id);

  if (!detail) {
    notFound();
  }

  const activeTab = parseTab(firstParam(query.aba));
  const justCreated = firstParam(query.criado) === '1';
  const canManage = canManageGroup(detail.viewerRole);
  const visibleAvatars = detail.members.slice(0, 5);
  const overflowCount = Math.max(0, detail.members.length - visibleAvatars.length);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <Link
          href="/grupos"
          className="inline-flex min-h-11 items-center text-caption text-encarte transition-colors hover:text-papel"
        >
          Voltar para grupos
        </Link>

        {justCreated ? (
          <p role="status" className="text-caption font-semibold text-agulha">
            Grupo criado
          </p>
        ) : null}

        <header className="space-y-4">
          <div className="space-y-2">
            <h1 className="display-condensed text-headline text-papel">{detail.group.name}</h1>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center -space-x-2" aria-hidden="true">
                {visibleAvatars.map((member) => (
                  <Avatar
                    key={member.userId}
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

              <p className="text-caption tabular-nums text-encarte">
                {formatMemberCount(detail.members.length)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/buscar?grupo=${detail.group.id}`}
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90 active:bg-agulha/80"
            >
              Adicionar disco
            </Link>

            {canManage ? (
              <>
                <Link
                  href={`/grupos/${detail.group.id}/configuracoes#convites`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
                >
                  Convidar
                </Link>
                <Link
                  href={`/grupos/${detail.group.id}/configuracoes`}
                  className="inline-flex min-h-11 items-center justify-center rounded-control border border-linha bg-capa px-4 py-2.5 text-body font-semibold leading-none text-papel transition-colors hover:bg-linha"
                >
                  Configurações
                </Link>
              </>
            ) : null}
          </div>
        </header>
      </div>

      <nav aria-label="Seções do grupo" className="flex items-center gap-2 border-b border-linha">
        <Link
          href={`/grupos/${detail.group.id}`}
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
          href={`/grupos/${detail.group.id}?aba=atividade`}
          aria-current={activeTab === 'atividade' ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
            activeTab === 'atividade'
              ? 'border-agulha text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          Atividade
        </Link>
        <Link
          href={`/grupos/${detail.group.id}?aba=membros`}
          aria-current={activeTab === 'membros' ? 'page' : undefined}
          className={[
            'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold transition-colors',
            activeTab === 'membros'
              ? 'border-agulha text-papel'
              : 'border-transparent text-encarte hover:text-papel',
          ].join(' ')}
        >
          Membros
        </Link>
      </nav>

      {activeTab === 'albuns' ? (
        <GroupAlbumsList
          groupId={detail.group.id}
          viewerId={session.user.id}
          viewerRole={detail.viewerRole}
          initialAlbums={detail.albums}
        />
      ) : activeTab === 'atividade' ? (
        <section aria-label="Atividade do grupo" className="space-y-3">
          {detail.activity.length === 0 ? (
            <p className="max-w-[54ch] py-6 text-body text-encarte">
              Nenhuma avaliação nos discos do grupo ainda. Quando os membros avaliarem os discos da
              lista, as notas aparecem aqui.
            </p>
          ) : (
            <List aria-label="Avaliações recentes do grupo">
              {detail.activity.map((item) => {
                const isOwn = item.author.id === session.user.id;
                return (
                  <li key={item.id} className="space-y-2.5 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <Link href={`/album/${item.album.id}`} className="shrink-0">
                          <Cover
                            src={item.album.coverUrl}
                            alt={`Capa de ${item.album.title}`}
                            size="sm"
                            seed={`${item.album.artist}-${item.album.title}`}
                          />
                        </Link>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-body text-papel">
                            <Link
                              href={`/u/${item.author.username}`}
                              className="font-semibold hover:text-agulha"
                            >
                              {item.author.displayName}
                            </Link>{' '}
                            <span className="text-encarte">avaliou</span>{' '}
                            <Link
                              href={`/album/${item.album.id}`}
                              className="font-semibold hover:text-agulha"
                            >
                              {item.album.title}
                            </Link>
                          </p>
                          <p className="truncate text-caption text-encarte">{item.album.artist}</p>
                          <p className="text-caption text-encarte/80">
                            {formatReviewDatePtBr(item.createdAt)}
                          </p>
                        </div>
                      </div>

                      <Score
                        value={item.score}
                        size="md"
                        tone={isOwn ? 'mine' : 'other'}
                        className="shrink-0"
                      />
                    </div>

                    {item.favoriteTrackTitle ? (
                      <p className="pl-[3.75rem] text-caption text-encarte">
                        Faixa favorita:{' '}
                        <span className="text-papel">{item.favoriteTrackTitle}</span>
                      </p>
                    ) : null}

                    {item.tags.length > 0 ? (
                      <ul
                        aria-label="Tags da avaliação"
                        className="flex flex-wrap gap-1.5 pl-[3.75rem]"
                      >
                        {item.tags.map((tag) => (
                          <li
                            key={tag}
                            className="rounded-pill border border-linha px-2.5 py-0.5 text-caption text-encarte"
                          >
                            {tag}
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {item.body ? (
                      <p className="max-w-[65ch] whitespace-pre-line pl-[3.75rem] text-body text-papel/90">
                        {item.body}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </List>
          )}
        </section>
      ) : (
        <GroupMembersList
          groupId={detail.group.id}
          groupName={detail.group.name}
          viewerId={session.user.id}
          viewerRole={detail.viewerRole}
          members={detail.members}
        />
      )}
    </div>
  );
}
