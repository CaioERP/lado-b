import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { GroupListCard } from '@/components/groups/group-list-card';
import { Surface } from '@/components/ui/surface';
import { getViewerGroups, getViewerGroupsListContext } from '@/lib/data/groups';
import { getViewerActiveRounds } from '@/lib/data/rounds';
import { USER_MAX_GROUPS } from '@/lib/domain/group';
import { buildGroupListCards } from '@/lib/domain/groups-list';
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
  const [groups, activeRounds] = await Promise.all([
    getViewerGroups(session.supabase, session.user.id),
    getViewerActiveRounds(session.supabase, session.user.id),
  ]);

  const activeGroupIds = new Set(activeRounds.map((round) => round.groupId));
  const extraByGroupId = await getViewerGroupsListContext(
    session.supabase,
    session.user.id,
    groups,
    activeGroupIds,
  );

  const cards = buildGroupListCards({
    groups,
    activeRounds,
    extraByGroupId,
    locale,
  });

  const atLimit = groups.length >= USER_MAX_GROUPS;
  const singleCard = cards.length === 1;

  return (
    <TranslationsProvider namespaces={['groups']}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="display-condensed text-headline text-papel">{t('heading')}</h1>
          <CreateGroupSheet atLimit={atLimit} variant="secondary" showPlus />
        </header>

        {atLimit ? (
          <p
            role="status"
            className="rounded-control border border-linha bg-capa px-4 py-3 text-caption text-encarte"
          >
            {t('limitBanner', { max: USER_MAX_GROUPS })}
          </p>
        ) : null}

        {cards.length === 0 ? (
          <section aria-labelledby="groups-empty-heading" className="space-y-4">
            <Surface padding="md" className="space-y-5">
              <h2
                id="groups-empty-heading"
                className="display-condensed text-title text-papel"
              >
                {t('emptyHowItWorksHeading')}
              </h2>

              <ol className="space-y-3">
                {[t('emptyStep1'), t('emptyStep2'), t('emptyStep3')].map((step, index) => (
                  <li key={index} className="flex items-start gap-3 text-body text-papel/90">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-cover border border-linha bg-vinil text-caption font-semibold tabular-nums text-encarte"
                    >
                      {index + 1}
                    </span>
                    <span className="max-w-[56ch]">{step}</span>
                  </li>
                ))}
              </ol>

              <div>
                <CreateGroupSheet atLimit={atLimit} variant="primary" />
              </div>
            </Surface>

            <p className="text-caption text-encarte">{t('emptyInviteHint')}</p>
          </section>
        ) : (
          <section aria-label={t('yourGroupsAria')}>
            <ul
              aria-label={t('groupsListAria')}
              className={
                singleCard ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'
              }
            >
              {cards.map((card) => (
                <GroupListCard
                  key={card.groupId}
                  card={card}
                  locale={locale}
                  singleCard={singleCard}
                />
              ))}
            </ul>
          </section>
        )}

        <p
          data-testid="groups-count-footer"
          className="text-caption tabular-nums text-encarte"
        >
          {t('listFooterCount', { count: groups.length, max: USER_MAX_GROUPS })}
        </p>
      </div>
    </TranslationsProvider>
  );
}
