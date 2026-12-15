import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { List, ListRow } from '@/components/ui/list-row';
import { getViewerGroups } from '@/lib/data/groups';
import { formatGroupAlbumCount, formatMemberCount, USER_MAX_GROUPS } from '@/lib/domain/group';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale, getTranslations } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { CreateGroupSheet } from './create-group-sheet';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('groups');
  return {
    title: t('metadataTitle'),
  };
}

export default async function GruposPage() {
  const [session, locale] = await Promise.all([getSessionIdentity(), getLocale()]);
  if (!session) {
    redirect('/login?next=/grupos');
  }

  const t = getTranslator(locale, 'groups');
  const groups = await getViewerGroups(session.supabase, session.user.id);
  const atLimit = groups.length >= USER_MAX_GROUPS;

  return (
    <TranslationsProvider namespaces={['groups']}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
            <p className="text-body text-encarte">{t('subtitle')}</p>
          </div>

          <CreateGroupSheet atLimit={atLimit} />
        </header>

        {atLimit ? (
          <p
            role="status"
            className="rounded-control border border-linha bg-capa px-4 py-3 text-caption text-encarte"
          >
            {t('limitBanner', { max: USER_MAX_GROUPS })}
          </p>
        ) : null}

        {groups.length === 0 ? (
          <section className="space-y-4 border-t border-linha pt-8">
            <p className="max-w-[52ch] text-body text-encarte">{t('emptyList')}</p>
          </section>
        ) : (
          <section aria-label={t('yourGroupsAria')} className="border-t border-linha pt-2">
            <List aria-label={t('groupsListAria')}>
              {groups.map((group) => {
                const visibleAvatars = group.memberAvatars.slice(0, 4);
                const overflowCount = Math.max(0, group.memberCount - visibleAvatars.length);

                return (
                  <ListRow
                    key={group.id}
                    href={`/grupos/${group.id}`}
                    trailing={
                      <div className="flex items-center -space-x-2" aria-hidden="true">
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
                      {formatMemberCount(group.memberCount, locale)}
                    </p>
                    <p className="text-caption tabular-nums text-encarte/85">
                      {formatGroupAlbumCount(group.albumCount, locale)}
                    </p>
                  </ListRow>
                );
              })}
            </List>
          </section>
        )}
      </div>
    </TranslationsProvider>
  );
}
