import type { MessageShape } from '../../format';
import type ptReveal from '../pt-BR/reveal';

const reveal = {
  headingDone: 'Reviews',
  headingRevealing: 'Scores revealed',
  statusAnimating: 'Flipping the record',
  statusReady: 'Ready to flip',
  statusDone: 'Side B is open',
  startButton: 'Flip the record',
  skipButton: 'Flip all',
  replayButton: 'Watch again',
  highestScoreLabel: 'Highest',
  lowestScoreLabel: 'Lowest',
  reviewsSubheading: 'Full reviews',
  cardsListAria: 'Member scores in this round',
  reviewsListAria: 'Round {number} reviews',
  youParen: '(you)',
  favoriteTrackLabel: 'Favorite track:',
  tagsAria: 'Tags',
  announcementScoresCount: {
    one: '1 score revealed',
    other: '{count} scores revealed',
  },
  announcementWithGroupScore: 'Side B is open. {countLabel}. Group score {score} out of 10.',
  announcementPlain: 'Side B is open. {countLabel}.',
} as const satisfies MessageShape<typeof ptReveal>;

export default reveal;
