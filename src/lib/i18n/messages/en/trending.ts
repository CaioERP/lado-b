import type { MessageShape } from '../../format';
import type ptTrending from '../pt-BR/trending';

const trending = {
  metadataTitle: 'Trending',
  loading: 'Loading Trending',
  heading: 'Trending this week',
  subtitle: 'The most-reviewed albums from the last 7 days',
  sortNavAria: 'Sort trending albums',
  sortAvaliados: 'Most reviewed',
  sortNota: 'Highest rated',
  rankedListAria: 'Trending albums this week',
  rankPositionSr: 'Rank {position}:',
  albumMeta: {
    one: '1 review this week',
    other: '{count} reviews this week',
  },
  albumReviewsCount: {
    one: '1 review',
    other: '{count} reviews',
  },
  yourScore: 'Your score {score}',
  scoreYou: 'you {score}',
  scoreAverageLabel: 'avg',
  featuredReviewAuthor: '{name} gave {score}',
  featuredReviewYou: 'You gave {score}',
  featureQueueCta: 'Want to listen',
  inQueueCta: 'In queue',
  addToQueueRowCta: '+ Queue',
  addToQueueRowAria: 'Add to queue: {title}',
  coverAlt: 'Cover of {title}',
  reviewersListAria: 'People who reviewed {title}',
  profileAria: '{name}’s profile',
  moreReviewers: '+{count}',
  peopleHeading: 'Who reviewed most',
  peopleListAria: 'People reviewing this week',
  peopleRailAria: 'Who reviewed most',
  peopleAlbumsCount: {
    one: '1 album this week',
    other: '{count} albums this week',
  },
  emptyWindow: 'No albums have been reviewed in the last 7 days yet. Why not kick things off?',
  emptySearchCta: 'Search albums',
  emptyByScore: 'No album has reached at least 2 reviews in the last 7 days yet.',
  switchToMostReviewedCta: 'See most reviewed',
  railAria: 'Trending and who to follow',
  railHeading: 'Trending this week',
  railListAria: 'Most reviewed albums this week',
  railAlbumMeta: {
    one: '1 review · avg {score}',
    other: '{count} reviews · avg {score}',
  },
  railSeeAll: 'See all',
  railPeopleHeading: 'Who to follow',
  railPeopleListAria: 'People reviewing this week you don’t follow yet',
} as const satisfies MessageShape<typeof ptTrending>;

export default trending;
