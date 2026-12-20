import type { SupabaseClient } from '@supabase/supabase-js';
import Link from 'next/link';
import { FollowButton } from '@/components/profile/follow-button';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import { getTrendingRailData, type TrendingRailData } from '@/lib/data/trending';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';

interface TrendingRailProps {
  supabase: SupabaseClient<Database>;
  viewerId: string;
}

const RAIL_ROW_CLASS =
  'flex min-h-11 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-linha/50 focus-visible:bg-linha/50 focus-visible:outline-none';

export async function TrendingRail({ supabase, viewerId }: TrendingRailProps) {
  const [data, t] = await Promise.all([
    getTrendingRailData(supabase, viewerId).catch((): TrendingRailData => ({
      albums: [],
      people: [],
    })),
    getTranslations('trending'),
  ]);

  if (data.albums.length === 0 && data.people.length === 0) {
    return null;
  }

  return (
    <div data-testid="trending-rail" className="space-y-4">
      {data.albums.length > 0 ? (
        <section
          aria-labelledby="trending-rail-heading"
          className="overflow-hidden rounded-control border border-linha bg-capa"
        >
          <h2
            id="trending-rail-heading"
            className="px-4 pb-1.5 pt-4 text-sub font-semibold text-papel"
          >
            {t('railHeading')}
          </h2>
          <ol aria-label={t('railListAria')}>
            {data.albums.map((item, index) => (
              <li key={item.album.id}>
                <Link href={`/album/${item.album.id}`} className={`group ${RAIL_ROW_CLASS}`}>
                  <span className="w-3 shrink-0 text-caption font-semibold tabular-nums text-encarte">
                    {index + 1}
                  </span>
                  <Cover
                    src={item.album.coverUrl}
                    alt=""
                    size="xs"
                    seed={`${item.album.artist}-${item.album.title}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-caption font-semibold text-papel transition-colors group-hover:text-agulha">
                      {item.album.title}
                    </span>
                    <span className="block truncate text-caption text-encarte">
                      {item.album.artist}
                    </span>
                    <span className="block truncate text-[0.75rem] tabular-nums text-encarte/90">
                      {t('railAlbumMeta', {
                        count: item.reviewCount,
                        score: item.formattedAverage,
                      })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <Link
            href="/em-alta"
            className="flex min-h-11 items-center border-t border-linha px-4 text-caption font-semibold text-contraponto transition-colors hover:bg-linha/50"
          >
            {t('railSeeAll')}
          </Link>
        </section>
      ) : null}

      <TrendingRailPeople people={data.people} />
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
