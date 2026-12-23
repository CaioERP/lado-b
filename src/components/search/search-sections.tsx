import Link from 'next/link';
import { FollowButton } from '@/components/profile/follow-button';
import { Avatar } from '@/components/ui/avatar';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import type {
  DeezerArtistSearchItem,
  DeezerTrackSearchItem,
} from '@/lib/catalog/deezer-types';
import type { SearchAlbumItem, SearchPersonItem } from '@/lib/data/search';
import type { TrendingPageAlbumItem } from '@/lib/data/trending';
import { formatTrackDuration } from '@/lib/domain/review';
import { buildSearchHref } from '@/lib/domain/search';
import { buildSongSearchAlbumHref } from '@/lib/domain/track-match';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import { SearchAlbumTile } from './search-album-tile';
import { SearchRetryButton } from './search-retry-button';

function SectionHeader({
  title,
  headingId,
  seeAllHref,
  seeAllLabel,
}: {
  title: string;
  headingId: string;
  seeAllHref?: string;
  seeAllLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 id={headingId} className="text-sub font-semibold text-papel">
        {title}
      </h2>
      {seeAllHref && seeAllLabel ? (
        <Link
          href={seeAllHref}
          className="inline-flex min-h-11 items-center text-caption font-semibold text-papel underline-offset-4 transition-colors hover:text-agulha hover:underline"
        >
          {seeAllLabel}
        </Link>
      ) : null}
    </div>
  );
}

export function SearchSectionError({
  message,
  heading,
}: {
  message: string;
  heading?: string;
}) {
  return (
    <section className="space-y-2 border-t border-linha pt-4">
      {heading ? <h2 className="text-sub font-semibold text-papel">{heading}</h2> : null}
      <p role="alert" className="text-body text-atrito">
        {message}
      </p>
      <SearchRetryButton />
    </section>
  );
}

export function SearchArtistSection({
  artists,
  locale,
}: {
  artists: readonly DeezerArtistSearchItem[];
  locale: Locale;
}) {
  if (artists.length === 0) {
    return null;
  }
  const t = getTranslator(locale, 'search');

  return (
    <section
      data-search-recordable="true"
      data-testid="search-artist-results"
      className="border-t border-linha pt-2"
    >
      <List aria-label={t('artistResultsAria')}>
        {artists.map((artist) => (
          <ListRow
            key={artist.id}
            href={`/artista/${artist.id}`}
            leading={<Avatar name={artist.name} src={artist.pictureUrl} size="lg" decorative />}
          >
            <p className="truncate text-body font-semibold text-papel">{artist.name}</p>
            <p className="text-caption text-encarte">{t('artistLabel')}</p>
          </ListRow>
        ))}
      </List>
    </section>
  );
}

export function SearchAlbumsSection({
  albums,
  query,
  mode,
  hasSimilar,
  locale,
}: {
  albums: readonly SearchAlbumItem[];
  query: string;
  mode: 'tudo' | 'filter';
  hasSimilar: boolean;
  locale: Locale;
}) {
  if (albums.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'search');
  const displayed = mode === 'tudo' ? albums.slice(0, 6) : albums.slice(0, 15);

  return (
    <section
      aria-labelledby={mode === 'tudo' ? 'search-albums-heading' : undefined}
      data-search-recordable="true"
      className="space-y-3 border-t border-linha pt-4"
    >
      {mode === 'tudo' ? (
        <SectionHeader
          title={t('sectionAlbumsHeading')}
          headingId="search-albums-heading"
          seeAllHref={buildSearchHref('albuns', query)}
          seeAllLabel={t('seeAllAlbums')}
        />
      ) : (
        <div className="space-y-1">
          <p className="text-caption tabular-nums text-encarte">
            {t('albumsFoundCount', { count: displayed.length })}
          </p>
          {!hasSimilar ? (
            <p className="text-body text-encarte">{t('closestWarning', { query })}</p>
          ) : null}
        </div>
      )}

      <ul
        aria-label={t('albumResultsAria')}
        className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-5 md:gap-x-4"
      >
        {displayed.map((album, idx) => (
          <SearchAlbumTile
            key={album.deezerId}
            deezerId={album.deezerId}
            localAlbumId={album.localAlbumId}
            title={album.title}
            artist={album.artist}
            coverUrl={album.coverUrl}
            viewerScore={album.viewerScore}
            inQueue={album.inQueue}
            className={mode === 'tudo' && idx === 5 ? 'md:hidden' : ''}
          />
        ))}
      </ul>
    </section>
  );
}

export function SearchSongsSection({
  songs,
  query,
  mode,
  hasSimilar,
  locale,
}: {
  songs: readonly DeezerTrackSearchItem[];
  query: string;
  mode: 'tudo' | 'filter';
  hasSimilar: boolean;
  locale: Locale;
}) {
  if (songs.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'search');
  const displayed = mode === 'tudo' ? songs.slice(0, 3) : songs.slice(0, 15);

  return (
    <section
      aria-labelledby={mode === 'tudo' ? 'search-songs-heading' : undefined}
      data-search-recordable="true"
      className="space-y-2 border-t border-linha pt-4"
    >
      {mode === 'tudo' ? (
        <SectionHeader
          title={t('sectionSongsHeading')}
          headingId="search-songs-heading"
          seeAllHref={buildSearchHref('musicas', query)}
          seeAllLabel={t('seeAllSongs')}
        />
      ) : (
        <div className="space-y-1">
          <p className="text-caption tabular-nums text-encarte">
            {t('songsFoundCount', { count: displayed.length })}
          </p>
          {!hasSimilar ? (
            <p className="text-body text-encarte">{t('closestWarning', { query })}</p>
          ) : null}
        </div>
      )}

      <List aria-label={t('songResultsAria')}>
        {displayed.map((track) => {
          const durationLabel = formatTrackDuration(track.durationS);
          return (
            <ListRow
              key={track.deezerTrackId}
              href={buildSongSearchAlbumHref(track)}
              leading={
                <Cover
                  src={track.coverUrl}
                  alt=""
                  size="sm"
                  seed={`${track.artist}-${track.albumTitle}`}
                />
              }
              trailing={
                durationLabel ? (
                  <span className="shrink-0 text-caption tabular-nums text-encarte">
                    {durationLabel}
                  </span>
                ) : null
              }
            >
              <p className="truncate text-body font-semibold text-papel">
                {formatTrackDisplayTitle(track.title)}
              </p>
              <p className="truncate text-caption text-encarte">
                {track.artist} · {track.albumTitle}
              </p>
            </ListRow>
          );
        })}
      </List>
    </section>
  );
}

export function SearchPeopleSection({
  people,
  query,
  mode,
  peopleFirst,
  hasOtherSections,
  locale,
}: {
  people: readonly SearchPersonItem[];
  query: string;
  mode: 'tudo' | 'filter';
  peopleFirst?: boolean;
  hasOtherSections?: boolean;
  locale: Locale;
}) {
  if (people.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'search');
  const displayed = mode === 'tudo' ? people.slice(0, 3) : people.slice(0, 20);
  const hasMore = mode === 'tudo' && people.length > 3;

  return (
    <section
      aria-labelledby={mode === 'tudo' ? 'search-people-heading' : undefined}
      data-search-recordable="true"
      className="space-y-2 border-t border-linha pt-4"
    >
      {mode === 'tudo' ? (
        <SectionHeader
          title={t('sectionPeopleHeading')}
          headingId="search-people-heading"
          seeAllHref={hasMore ? buildSearchHref('pessoas', query) : undefined}
          seeAllLabel={hasMore ? t('seeAllPeople') : undefined}
        />
      ) : (
        <p className="text-caption tabular-nums text-encarte">
          {t('peopleFoundCount', { count: displayed.length })}
        </p>
      )}

      <List aria-label={t('peopleResultsAria')}>
        {displayed.map((person) => (
          <ListRow
            key={person.id}
            leading={
              <Link
                href={`/u/${person.username}`}
                tabIndex={-1}
                aria-hidden="true"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-pill"
              >
                <Avatar
                  name={person.displayName}
                  src={person.avatarUrl}
                  color={person.avatarColor}
                  size="md"
                  decorative
                />
              </Link>
            }
            trailing={
              <FollowButton
                targetUserId={person.id}
                targetUsername={person.username}
                targetDisplayName={person.displayName}
                initialFollowing={person.isFollowing}
                labelWithName
              />
            }
          >
            <Link href={`/u/${person.username}`} className="group block min-w-0 rounded-control">
              <p className="truncate text-body font-semibold text-papel transition-colors group-hover:text-agulha">
                {person.displayName}
              </p>
              <p className="truncate text-caption text-encarte">@{person.username}</p>
            </Link>
          </ListRow>
        ))}
      </List>

      {mode === 'tudo' && peopleFirst && hasOtherSections ? (
        <p className="pt-1 text-caption text-encarte">{t('peopleFirstBelowHint')}</p>
      ) : null}
    </section>
  );
}

export function SearchTrendingPreview({
  albums,
  locale,
}: {
  albums: readonly TrendingPageAlbumItem[];
  locale: Locale;
}) {
  if (albums.length === 0) {
    return null;
  }

  const t = getTranslator(locale, 'search');
  const displayed = albums.slice(0, 5);

  return (
    <section
      aria-labelledby="search-trending-heading"
      data-testid="search-trending-preview"
      className="space-y-3 border-t border-linha pt-4"
    >
      <SectionHeader
        title={t('trendingHeading')}
        headingId="search-trending-heading"
        seeAllHref="/em-alta"
        seeAllLabel={t('trendingSeeAll')}
      />

      <ul
        aria-label={t('trendingListAria')}
        className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-5 md:gap-x-4"
      >
        {displayed.map((item, idx) => (
          <SearchAlbumTile
            key={item.album.id}
            localAlbumId={item.album.id}
            title={item.album.title}
            artist={item.album.artist}
            coverUrl={item.album.coverUrl}
            viewerScore={item.viewerScore}
            inQueue={item.inQueue}
            className={idx >= 3 ? 'hidden md:block' : ''}
          />
        ))}
      </ul>
    </section>
  );
}
