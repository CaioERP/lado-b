import type { MessageShape } from '../../format';
import type ptQueue from '../pt-BR/queue';

const queue = {
  metadataTitle: 'Queue',
  loading: 'Loading queue',
  heading: 'Queue',
  subtitle: 'Albums you saved to listen to later. Only you can see this list.',
  emptyBody: 'Your queue is empty. Search for albums you want to hear and click “Want to listen”.',
  searchAlbumsCta: 'Search albums',
  itemsCount: {
    one: '1 album in queue',
    other: '{count} albums in queue',
  },
  editQueueAria: 'Edit queue',
  doneEditingQueueAria: 'Done editing queue',
  listAria: 'Your listening queue',
  alreadyRated: 'You already rated · {score}',
  recommendedBy: 'Recommended by @{username}',
  removeFromQueueAria: 'Remove {title} from queue',
  errInvalidAlbum: 'Invalid album.',
  errInvalidRecommendation: 'Invalid recommendation.',
  errAuthRequired: 'Sign in to update your queue.',
  errAddFailed: 'Couldn’t add to your queue right now. Please try again.',
  errRemoveFailed: 'Couldn’t remove from your queue right now. Please try again.',
} as const satisfies MessageShape<typeof ptQueue>;

export default queue;
