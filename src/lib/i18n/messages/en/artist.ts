import type { MessageShape } from '../../format';
import type ptArtist from '../pt-BR/artist';

const artist = {
  metadataNotFound: 'Artist not found',
  metadataFallback: 'Artist',
  loading: 'Loading artist',
  notFoundHeading: 'Artist not found',
  notFoundDescription: 'This artist does not exist in the catalog or the link is incomplete.',
  notFoundSearchCta: 'Search albums',
  albumsOnLadoBCount: {
    one: '1 album on Lado B',
    other: '{count} albums on Lado B',
  },
  inLadoBHeading: 'On Lado B',
  inLadoBListAria: 'Albums by {artist} on Lado B',
  reviewCountUnit: {
    one: '1 review',
    other: '{count} reviews',
  },
  averageLabel: 'avg',
  yourScoreLabel: 'yours',
  youAndArtistHeading: 'You & {artist}',
  viewerRatedCount: {
    one: '1 album rated',
    other: '{count} albums rated',
  },
  viewerAverageLabel: 'your average',
  viewerTopAlbumLabel: 'top album:',
  discographyHeading: 'Discography',
  discographyListAria: 'Discography of {artist}',
  discographyMoreListAria: 'Rest of {artist}’s discography',
  discographyShowMore: {
    one: 'Show 1 more album',
    other: 'Show {count} more albums',
  },
  discographyUnavailable: 'Couldn’t load the rest of the discography from Deezer right now.',
  discographyAllShown: 'All available albums are already listed above.',
  discographyEmpty: 'No albums found in the catalog.',
} as const satisfies MessageShape<typeof ptArtist>;

export default artist;
