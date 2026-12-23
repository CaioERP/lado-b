import type { MessageShape } from '../../format';
import type ptQueue from '../pt-BR/queue';

const queue = {
  metadataTitle: 'Queue',
  loading: 'Loading queue',
  heading: 'Queue',
  subtitle: 'Only you can see this list.',
  emptyBody: 'Your queue is empty. Search for albums you want to hear and click “Want to listen”.',
  searchAlbumsCta: 'Search albums',
  suggestionsCta: 'See suggestions',
  itemsCount: {
    one: '1 album',
    other: '{count} albums',
  },
  listAria: 'Your listening queue',
  filtersAria: 'Filter the queue',
  filterAll: 'All',
  filterRecommended: 'Recommended · {count}',
  filterShort: 'Up to 45 min · {count}',
  coverAria: '{title}, by {artist}',
  coverAriaRecommended: '{title}, by {artist}, recommended by {name}',
  recommendedBy: 'Recommended by {name}',
  recommendedByWithScore: '{name} recommended it · gave {score}',
  recommendedByAvatarAria: 'Recommended by {name}',
  yourScore: 'You already gave {score}',
  listenCta: 'Listen',
  streamingAria: 'Where to listen to this album',
  rateCta: 'I heard it, rate it',
  reviewScoreCta: 'Review my score',
  openAlbumCta: 'Open album page',
  removeCta: 'Remove from queue',
  rateSheetTitle: 'Rate {title}',
  rateSheetDescription: '{artist}. Once you publish, the album leaves your queue.',
  noticeRated: 'Score published. {title} left your queue.',
  noticeRemoved: '{title} left your queue.',
  errInvalidAlbum: 'Invalid album.',
  errInvalidRecommendation: 'Invalid recommendation.',
  errAuthRequired: 'Sign in to update your queue.',
  errAddFailed: 'Couldn’t add to your queue right now. Please try again.',
  errRemoveFailed: 'Couldn’t remove from your queue right now. Please try again.',
} as const satisfies MessageShape<typeof ptQueue>;

export default queue;
