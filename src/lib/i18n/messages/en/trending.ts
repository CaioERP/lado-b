import type { MessageShape } from '../../format';
import type ptTrending from '../pt-BR/trending';

const trending = {
  metadataTitle: 'Trending',
  loading: 'Loading Trending',
  heading: 'Trending',
  subtitle: 'The most-reviewed albums from the last 7 days',
  sortNavAria: 'Sort trending albums',
  sortAvaliados: 'Most reviewed',
  sortNota: 'Highest rated',
  rankedListAria: 'Trending albums this week',
  albumMeta: {
    one: '1 review · avg {score}',
    other: '{count} reviews · avg {score}',
  },
  yourScore: 'Your score {score}',
  coverAlt: 'Cover of {title}',
  reviewersListAria: 'People who reviewed {title}',
  profileAria: '{name}’s profile',
  moreReviewers: '+{count}',
  peopleHeading: 'Who’s reviewing',
  peopleListAria: 'People reviewing this week',
  peopleAlbumsCount: {
    one: '1 album this week',
    other: '{count} albums this week',
  },
  emptyWindow: 'No albums have been reviewed in the last 7 days yet. Why not kick things off?',
  emptySearchCta: 'Search albums',
  emptyByScore: 'No album has reached at least 2 reviews in the last 7 days yet.',
  switchToMostReviewedCta: 'See most reviewed',
} as const satisfies MessageShape<typeof ptTrending>;

export default trending;
