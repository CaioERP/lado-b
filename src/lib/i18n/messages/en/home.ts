import type { MessageShape } from '../../format';
import type ptHome from '../pt-BR/home';

const home = {
  metadataTitle: 'Home',
  pageHeadingSr: 'Home',
  tabsAria: 'Home sections',
  tabFriends: 'Friends',
  tabDiscover: 'Discover',
  onboardingHeading: 'Rate 3 albums to get started',
  onboardingBody:
    'Your first scores fill out your profile and unlock taste comparisons with friends.',
  onboardingProgress: '{current} of {target} albums rated',
  onboardingProgressAria: 'Rated albums progress',
  onboardingSearchCta: 'Search albums',
  feedHeadingSr: 'Reviews feed — {tab}',
  feedFilterAria: 'Home filter',
  tabAll: 'All',
  tabGroups: 'Groups',
  tabFollowing: 'Following',
  emptyGroups:
    'No reviews on your groups’ albums yet. Add an album to a group to start comparing scores.',
  emptyFollowing:
    'People you follow have not posted recent reviews yet. Find friends to follow their scores.',
  emptyAll:
    'No reviews from friends or groups here yet. Follow friends or join a group to see new scores.',
  viewGroupsCta: 'View my groups',
  searchPeopleCta: 'Find people',
  feedListAria: 'Reviews — {tab}',
  profileAria: '{name}’s profile',
  ratedVerb: 'rated',
  tracksSingleVerb: 'gave {score} to “{track}” ·',
  tracksManyVerb: 'rated {count} tracks on',
  tracksManyHighlight: '· “{track}” {score}',
  coverAlt: 'Cover of {title}',
  reviewTagsAria: 'Review tags',
  groupedScoresCount: {
    one: '1 score',
    other: '{count} scores',
  },
  groupedScoresPreposition: 'on',
  groupedTracksPeopleCount: {
    one: '1 person',
    other: '{count} people',
  },
  groupedTracksVerb: {
    one: 'rated tracks on',
    other: 'rated tracks on',
  },
  groupedTrackChipCount: {
    one: '1 track',
    other: '{count} tracks',
  },
  groupedScoresAria: 'Scores on {title}',
  groupedTracksSummaryAria: 'Rated tracks on {title}',
  showGroupedReviews: {
    one: 'See 1 review',
    other: 'See all {count} reviews',
  },
  showGroupedTracks: 'See rated tracks',
  hideGroupedReviews: 'Hide reviews',
  groupedDetailTracks: {
    one: '1 track, highlight “{track}”',
    other: '{count} tracks, highlight “{track}”',
  },
  groupedReviewsAria: 'Reviews on {title}',
  newerCta: 'Newer',
  loadMoreCta: 'Load more',
  openRoundsAria: 'Open rounds',
  roundRowTitle: 'Round {number} · {title}',
  pickerDeadlineExpired: 'Deadline passed',
  pickerDeadlineIn: 'Due in {time}',
  roundClosed: 'Round closed',
  roundClosesIn: 'Closes in {time}',
  roundProgress: '{rated} of {members} rated',
  roundRowProgress: '{rated} of {members}',
  roundRowRatedSr: 'have rated',
  roundRowYourTurn: 'Your turn to pick',
  moreRounds: {
    one: '+1 round',
    other: '+{count} rounds',
  },
  pickAlbumCta: 'Pick album',
  rateRoundCta: 'Rate',
  checkRoundCta: 'Check progress',
  roundHowItWorksSummary: 'How rounds work',
  roundHowItWorksBody:
    'Each round, one member picks the album in rotation. Everyone rates blind before the deadline — friends’ scores only appear after you publish yours or when the round closes. Once everyone has rated, the round closes within 24 hours; whoever picked the album or an admin can also close it early.',
  discoverNewAlbumsLink: 'Discover new albums',
  discoverHeading: 'For you',
  discoverSeeMore: 'See more',
  discoverOnboardingEmpty:
    'Rate 3 albums to unlock recommendations based on your taste and your friends.',
  discoverOnboardingCta: 'Rate albums',
  discoverReasonPrefix: 'Because you gave',
  discoverReasonFor: 'to',
  discoverReasonVia: ', via {artist}',
  discoverFriendReason: '{name} ({pct}% match) gave {score}',
  trendingHeading: 'Trending this week',
  trendingSeeAll: 'See all',
  trendingCoverAria: '{title} by {artist} — average {score}',
} as const satisfies MessageShape<typeof ptHome>;

export default home;
