import Link from 'next/link';
import { FollowPeopleList } from '@/components/profile/follow-people-list';
import { getMatchesWithPeople, type MatchSummary } from '@/lib/data/match';
import {
  getFollowersOfProfile,
  getFollowingIdSet,
  getFollowingOfProfile,
  getProfileFollowCounts,
  type ProfileRow,
} from '@/lib/data/profiles';
import { getTranslator } from '@/lib/i18n/messages';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import type { ReadContext } from '@/lib/supabase/server';

interface FollowListPageContentProps {
  ctx: ReadContext;
  profile: ProfileRow & { username: string };
  tab: 'followers' | 'following';
}

export async function FollowListPageContent({ ctx, profile, tab }: FollowListPageContentProps) {
  const viewer = ctx.user;
  const isOwnProfile = Boolean(viewer && profile.id === viewer.id);

  const [locale, counts, people] = await Promise.all([
    getLocale(),
    getProfileFollowCounts(ctx.supabase, profile.id),
    tab === 'followers'
      ? getFollowersOfProfile(ctx.supabase, profile.id)
      : getFollowingOfProfile(ctx.supabase, profile.id),
  ]);

  const viewerFollowingSet = !viewer
    ? new Set<string>()
    : isOwnProfile && tab === 'following'
      ? new Set(people.map((person) => person.id))
      : await getFollowingIdSet(
          ctx.supabase,
          viewer.id,
          people.map((person) => person.id),
        );

  const matchesPromise: Promise<Record<string, MatchSummary | null>> | null =
    viewer && people.length > 0
      ? getMatchesWithPeople(
          ctx.supabase,
          viewer.id,
          people.map((person) => person.id),
        )
          .then((map) => Object.fromEntries(map))
          .catch(() => ({}))
      : null;

  const t = getTranslator(locale, 'profile');
  const followersHref = `/u/${profile.username}/seguidores`;
  const followingHref = `/u/${profile.username}/seguindo`;

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="space-y-2">
          <Link
            href={`/u/${profile.username}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-caption text-encarte transition-colors hover:text-papel"
          >
            <span aria-hidden="true">←</span>
            <span>{t('backToUsername', { username: profile.username })}</span>
          </Link>

          <h1 className="display-condensed truncate text-headline text-papel">
            {profile.display_name}
          </h1>
        </div>

        <nav
          aria-label={t('followTabsAria')}
          className="flex items-center gap-2 border-b border-linha"
        >
          <Link
            href={followersHref}
            aria-current={tab === 'followers' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold tabular-nums transition-colors',
              tab === 'followers'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('followersCount', { count: counts.followersCount })}
          </Link>
          <Link
            href={followingHref}
            aria-current={tab === 'following' ? 'page' : undefined}
            className={[
              'inline-flex min-h-11 items-center border-b-2 px-3 text-body font-semibold tabular-nums transition-colors',
              tab === 'following'
                ? 'border-agulha text-papel'
                : 'border-transparent text-encarte hover:text-papel',
            ].join(' ')}
          >
            {t('followingCount', { count: counts.followingCount })}
          </Link>
        </nav>
      </header>

      {people.length === 0 ? (
        <section className="space-y-4 pt-2">
          <p className="max-w-[55ch] text-body text-encarte">
            {tab === 'followers'
              ? isOwnProfile
                ? t('followersEmptyOwn', { username: profile.username })
                : t('followersEmptyOther', { name: profile.display_name })
              : isOwnProfile
                ? t('followingEmptyOwn')
                : t('followingEmptyOther', { name: profile.display_name })}
          </p>
          {tab === 'following' && isOwnProfile ? (
            <Link
              href="/buscar"
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-agulha px-4 py-2.5 text-body font-semibold leading-none text-vinil transition-colors hover:bg-agulha/90"
            >
              {t('findFriendsCta')}
            </Link>
          ) : null}
        </section>
      ) : (
        <TranslationsProvider namespaces={['profile']}>
          <section className="pt-1">
            <FollowPeopleList
              key={`${profile.id}-${tab}`}
              people={people}
              viewerId={viewer?.id ?? null}
              viewerFollowingIds={Array.from(viewerFollowingSet)}
              isOwnProfile={isOwnProfile}
              tab={tab}
              listAriaLabel={
                tab === 'followers'
                  ? t('followersListAria', { name: profile.display_name })
                  : t('followingListAria', { name: profile.display_name })
              }
              matchesPromise={matchesPromise}
            />
          </section>
        </TranslationsProvider>
      )}
    </div>
  );
}
