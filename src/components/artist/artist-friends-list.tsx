import { ArtistFriendsExpand } from '@/components/artist/artist-friends-expand';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { getFriendNamesDisplay, type ArtistFriendAlbumSummary } from '@/lib/domain/artist';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

const INITIAL_FRIENDS_COUNT = 5;

interface ArtistFriendsListProps {
  albums: readonly ArtistFriendAlbumSummary[];
  artistName: string;
  locale: Locale;
  variant: 'main' | 'rail';
  headingId?: string;
}

export function ArtistFriendsList({
  albums,
  artistName,
  locale,
  variant,
  headingId,
}: ArtistFriendsListProps) {
  if (albums.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'artist');
  const resolvedHeadingId =
    headingId ?? (variant === 'rail' ? 'artist-friends-rail-heading' : 'artist-friends-heading');

  function formatNames(album: ArtistFriendAlbumSummary): string {
    const parts = getFriendNamesDisplay(album.friends.map((friend) => friend.displayName));
    if (!parts) {
      return '';
    }
    switch (parts.kind) {
      case 'one':
        return parts.first;
      case 'two':
        return t('friendsTwoNames', { first: parts.first, second: parts.second });
      case 'three':
        return t('friendsThreeNames', {
          first: parts.first,
          second: parts.second,
          third: parts.third,
        });
      case 'many':
        return t('friendsManyNames', {
          first: parts.first,
          second: parts.second,
          count: parts.restCount,
        });
    }
  }

  function renderRow(album: ArtistFriendAlbumSummary) {
    const namesText = formatNames(album);
    const roundedAvg = Math.round(album.friendAverage * 10) / 10;

    return (
      <ListRow
        key={album.albumId}
        href={`/album/${album.albumId}`}
        leading={
          <Cover
            src={album.coverUrl}
            alt=""
            size={variant === 'rail' ? 'xs' : 'sm'}
            seed={`${artistName}-${album.title}`}
          />
        }
        trailing={
          <div className="flex items-center gap-3">
            {album.viewerScore !== null ? (
              <div className="flex flex-col items-end">
                <Score value={album.viewerScore} size="sm" tone="mine" />
                <span className="text-[0.6875rem] leading-tight text-encarte">
                  {t('friendScoreYou')}
                </span>
              </div>
            ) : null}
            <div className="flex flex-col items-end">
              <Score value={roundedAvg} size="sm" tone="contraponto" />
              <span className="text-[0.6875rem] leading-tight text-encarte">
                {t('friendScoreAverage')}
              </span>
            </div>
          </div>
        }
      >
        <p
          className={
            variant === 'rail'
              ? 'truncate text-caption font-semibold text-papel'
              : 'truncate text-body font-semibold text-papel'
          }
        >
          {album.title}
        </p>
        <div className="mt-1 flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center -space-x-1.5" aria-hidden="true">
            {album.friends.slice(0, 3).map((friend) => (
              <Avatar
                key={friend.id}
                name={friend.displayName}
                src={friend.avatarUrl}
                color={friend.avatarColor}
                size="sm"
                decorative
                className={
                  variant === 'rail'
                    ? 'h-5! w-5! text-[0.625rem]! ring-2 ring-capa'
                    : 'h-5! w-5! text-[0.625rem]! ring-2 ring-vinil'
                }
              />
            ))}
          </div>
          <span className="min-w-0 truncate text-caption text-encarte">{namesText}</span>
        </div>
      </ListRow>
    );
  }

  const initialRows = albums.slice(0, INITIAL_FRIENDS_COUNT).map(renderRow);
  const remaining = albums.slice(INITIAL_FRIENDS_COUNT);
  const extraRows = remaining.length > 0 ? remaining.map(renderRow) : null;
  const showMoreLabel =
    remaining.length > 0 ? t('friendsShowMore', { count: remaining.length }) : null;

  if (variant === 'rail') {
    return (
      <section
        aria-labelledby={resolvedHeadingId}
        data-testid="artist-friends-rail"
        className="space-y-2 overflow-hidden rounded-control border border-linha bg-capa px-4 pb-3 pt-4"
      >
        <h2 id={resolvedHeadingId} className="text-sub font-semibold text-papel">
          {t('friendsHeading')}
        </h2>

        <ArtistFriendsExpand
          listAria={t('friendsListAria', { artist: artistName })}
          initialCount={INITIAL_FRIENDS_COUNT}
          initialRows={initialRows}
          extraRows={extraRows}
          showMoreLabel={showMoreLabel}
          variant="rail"
        />
      </section>
    );
  }

  return (
    <section
      aria-labelledby={resolvedHeadingId}
      data-testid="artist-friends-main"
      className="space-y-3 border-t border-linha pt-6"
    >
      <h2 id={resolvedHeadingId} className="text-sub font-semibold text-papel">
        {t('friendsHeading')}
      </h2>

      <ArtistFriendsExpand
        listAria={t('friendsListAria', { artist: artistName })}
        initialCount={INITIAL_FRIENDS_COUNT}
        initialRows={initialRows}
        extraRows={extraRows}
        showMoreLabel={showMoreLabel}
        variant="main"
      />
    </section>
  );
}
