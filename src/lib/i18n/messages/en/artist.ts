import type { MessageShape } from '../../format';
import type ptArtist from '../pt-BR/artist';

const artist = {
  metadataNotFound: 'Artist not found',
  metadataFallback: 'Artist',
  loading: 'Loading artist',
  notFoundHeading: 'Artist not found',
  notFoundDescription: 'This artist does not exist in the catalog or the link is incomplete.',
  notFoundSearchCta: 'Search albums',
  headerHeardCount: {
    one: 'You’ve heard 1 album',
    other: 'You’ve heard {count} albums',
  },
  headerAverage: 'avg {score}',
  starterHeading: 'Start here',
  starterFriendsSummary: {
    one: '1 friend · avg {score}',
    other: '{count} friends · avg {score}',
  },
  starterQueueAction: 'Want to listen',
  starterQueuedAction: 'In your queue',
  starterOpenAlbumAction: 'Open album',
  starterQueuedStatus: '{title} added to your queue.',
  friendsHeading: 'Rated by friends',
  friendsListAria: 'Albums by {artist} rated by friends',
  friendsShowMore: {
    one: 'Show 1 more album',
    other: 'Show {count} more albums',
  },
  friendsTwoNames: '{first} and {second}',
  friendsThreeNames: '{first}, {second}, and {third}',
  friendsManyNames: {
    one: '{first}, {second} and 1 more',
    other: '{first}, {second} and {count} more',
  },
  friendScoreYou: 'you',
  friendScoreAverage: 'avg',
  discographyHeading: 'Discography',
  discographyListAria: 'Discography of {artist}',
  discographyFiltersAria: 'Filter discography by type',
  kindStudio: 'Studio',
  kindLive: 'Live',
  kindCompilation: 'Compilations',
  kindOther: 'Other',
  discographySortLabel: 'Sort discography',
  sortNewest: 'Newest',
  sortOldest: 'Oldest',
  sortPopular: 'Most popular',
  discographyShowMore: {
    one: 'Show 1 more album',
    other: 'Show {count} more albums',
  },
  catalogFetchingNotice: 'Looking up album years and types.',
  discographyUnavailable: 'Couldn’t load the rest of the discography from Deezer right now.',
  discographyEmpty: 'No albums found in the catalog.',
} as const satisfies MessageShape<typeof ptArtist>;

export default artist;
