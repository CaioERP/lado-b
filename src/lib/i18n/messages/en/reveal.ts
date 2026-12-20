import type { MessageShape } from '../../format';
import type ptReveal from '../pt-BR/reveal';

const reveal = {
  reviewsSubheading: 'Full reviews',
  reviewsListAria: 'Round {number} reviews',
  youParen: '(you)',
  favoriteTrackLabel: 'Favorite track:',
  tagsAria: 'Tags',
} as const satisfies MessageShape<typeof ptReveal>;

export default reveal;
