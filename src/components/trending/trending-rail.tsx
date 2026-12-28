import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { FollowButton } from '@/components/profile/follow-button';
import { Avatar } from '@/components/ui/avatar';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getPeopleRailData, type TrendingRailData } from '@/lib/data/trending';
import type { TrendingReviewerItem } from '@/lib/domain/trending';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';

interface PeopleRailProps {
  supabase: SupabaseClient<Database>;
  viewerId: string;
}

export async function PeopleRail({ supabase, viewerId }: PeopleRailProps) {
  const people = await getPeopleRailData(supabase, viewerId).catch(
    (): TrendingReviewerItem[] => [],
  );

  if (people.length === 0) {
    return null;
  }

  return (
    <div data-testid="people-rail">
      <TrendingRailPeople people={people} />
    </div>
  );
}

interface TrendingRailPeopleProps {
  people: TrendingRailData['people'];
  headingId?: string;
}

export async function TrendingRailPeople({
  people,
  headingId = 'trending-rail-people-heading',
}: TrendingRailPeopleProps) {
  if (people.length === 0) {
    return null;
  }

  const t = await getTranslations('trending');

  return (
    <TranslationsProvider namespaces={['profile']}>
      <section
        aria-labelledby={headingId}
        className="overflow-hidden rounded-control border border-linha bg-capa pb-2"
      >
        <h2 id={headingId} className="px-4 pb-1.5 pt-4 text-sub font-semibold text-papel">
          {t('railPeopleHeading')}
        </h2>
        <ul aria-label={t('railPeopleListAria')}>
          {people.map((person) => (
            <li key={person.author.id} className="flex items-center gap-2 px-4 py-2">
              <Link
                href={`/u/${person.author.username}`}
                className="group flex min-h-11 min-w-0 flex-1 items-center gap-2.5"
              >
                <Avatar
                  name={person.author.displayName}
                  src={person.author.avatarUrl}
                  color={person.author.avatarColor}
                  size="sm"
                  decorative
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-caption font-semibold text-papel transition-colors group-hover:text-agulha">
                    {person.author.displayName}
                  </span>
                  <span className="block truncate text-[0.75rem] tabular-nums text-encarte">
                    {t('peopleAlbumsCount', { count: person.albumCount })}
                  </span>
                </span>
              </Link>
              <div className="shrink-0">
                <FollowButton
                  targetUserId={person.author.id}
                  targetUsername={person.author.username}
                  targetDisplayName={person.author.displayName}
                  initialFollowing={false}
                  labelWithName
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </TranslationsProvider>
  );
}

export async function TrendingRailSkeleton() {
  const t = await getTranslations('trending');
  return (
    <SkeletonRegion
      label={t('loading')}
      className="space-y-3 rounded-control border border-linha bg-capa p-4"
    >
      <Skeleton className="h-4 w-36" />
      {Array.from({ length: 5 }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-3">
          <Skeleton rounded="cover" className="h-10 w-10 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}
