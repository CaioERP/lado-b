import type { MessageShape } from '../../format';
import type ptRetrospective from '../pt-BR/retrospective';

const retrospective = {
  metadataTitle: 'Recap',
  loadingRetrospective: 'Loading recap…',
  tabSemana: 'Week',
  tabMes: 'Month',
  tabAno: 'Year',
  tabTudo: 'All time',
  periodLabelSemana: 'Last 7 days',
  periodLabelTudo: 'All time',
  backToGroup: 'Back to {groupName}',
  backToGroupSr: 'Back to',
  backToProfile: 'Back to your profile',
  headingGroup: 'Recap · {groupName}',
  headingGroupTitle: 'Recap',
  headingPersonal: 'Your recap',
  shareTitleGroup: '{groupName} recap ({period})',
  shareTitlePersonal: 'My recap ({period}) — Lado B',
  shareText: '{period} summary on Lado B',
  periodNavAria: 'Recap period',
  periodStepNavAria: 'Browse periods',
  periodPrevAria: 'Previous period',
  periodNextAria: 'Next period',
  summaryPersonalSemanaCurrent: {
    one: 'In the last 7 days you listened to <count>1 album</count> and averaged <avg>{avg}</avg>.',
    other:
      'In the last 7 days you listened to <count>{count} albums</count> and averaged <avg>{avg}</avg>.',
  },
  summaryPersonalSemanaRange: {
    one: 'From {period} you listened to <count>1 album</count> and averaged <avg>{avg}</avg>.',
    other:
      'From {period} you listened to <count>{count} albums</count> and averaged <avg>{avg}</avg>.',
  },
  summaryPersonalMes: {
    one: 'In {period} you listened to <count>1 album</count> and averaged <avg>{avg}</avg>.',
    other:
      'In {period} you listened to <count>{count} albums</count> and averaged <avg>{avg}</avg>.',
  },
  summaryPersonalAno: {
    one: 'In {period} you listened to <count>1 album</count> and averaged <avg>{avg}</avg>.',
    other:
      'In {period} you listened to <count>{count} albums</count> and averaged <avg>{avg}</avg>.',
  },
  summaryPersonalTudo: {
    one: 'So far you’ve listened to <count>1 album</count> and averaged <avg>{avg}</avg>.',
    other: 'So far you’ve listened to <count>{count} albums</count> and averaged <avg>{avg}</avg>.',
  },
  summaryGroupSemanaCurrent: {
    one: 'In the last 7 days the group made <count>1 review</count>, averaging <avg>{avg}</avg>.',
    other:
      'In the last 7 days the group made <count>{count} reviews</count>, averaging <avg>{avg}</avg>.',
  },
  summaryGroupSemanaRange: {
    one: 'From {period} the group made <count>1 review</count>, averaging <avg>{avg}</avg>.',
    other:
      'From {period} the group made <count>{count} reviews</count>, averaging <avg>{avg}</avg>.',
  },
  summaryGroupMes: {
    one: 'In {period} the group made <count>1 review</count>, averaging <avg>{avg}</avg>.',
    other: 'In {period} the group made <count>{count} reviews</count>, averaging <avg>{avg}</avg>.',
  },
  summaryGroupAno: {
    one: 'In {period} the group made <count>1 review</count>, averaging <avg>{avg}</avg>.',
    other: 'In {period} the group made <count>{count} reviews</count>, averaging <avg>{avg}</avg>.',
  },
  summaryGroupTudo: {
    one: 'The group made <count>1 review</count>, averaging <avg>{avg}</avg>.',
    other: 'The group made <count>{count} reviews</count>, averaging <avg>{avg}</avg>.',
  },
  bestAlbumSemana: 'Your album of the week',
  bestAlbumMes: 'Your album of the month',
  bestAlbumAno: 'Your album of the year',
  bestAlbumTudo: 'Your favorite album',
  bestAlbumGroup: 'The group’s album',
  wallHeadingSemana: 'Other albums of the week',
  wallHeadingMes: 'Other albums of the month',
  wallHeadingAno: 'Other albums of the year',
  wallHeadingTudo: 'Other albums',
  wallListAria: 'Other albums in this period',
  wallShowAll: 'See all',
  topMatchHeadingWall: 'Who listened most like you',
  topMatchSeeLink: 'View match',
  topMatchCommonAlbums: {
    one: '1 album in common',
    other: '{count} albums in common',
  },
  genresHeadingWall: 'What played',
  genresListAriaWall: 'Top genres in this period',
  polemicaHeadingWall: 'Most divisive',
  polemicaSpreadBetweenTwo: {
    one: '{diff} point between the two',
    other: '{diff} points between the two',
  },
  noScores: 'No scores',
  byPicker: 'by {name}',
  mostActiveSeeRanking: 'See ranking',
  mostActiveSummary: {
    one: '1 review, avg {score}',
    other: '{count} reviews, avg {score}',
  },
  emptySemanaCurrent: 'Nothing here in the last 7 days.',
  emptySemanaRange: 'Nothing here from {period}.',
  emptyMes: 'Nothing here in {period}.',
  emptyAno: 'Nothing here in {period}.',
  emptyTudo: 'Nothing here yet.',
  backToCurrentPeriod: 'Back to current period',
  emptyHeading: 'Not enough data for this period',
  emptyPersonal:
    'You haven’t rated any albums in {period} yet. Rate an album or pick another period above.',
  emptyGroup:
    '{groupName} doesn’t have any reviews in {period} yet. Pick another period or add an album to the group.',
  emptyCtaGroup: 'Add album',
  emptyCtaPersonal: 'Rate album',
  viewAllTimeCta: 'View all time',
  summaryHeadingSr: 'Period summary',
  personalReviewCountLabel: {
    one: 'album rated',
    other: 'albums rated',
  },
  groupReviewCountLabel: {
    one: 'group review',
    other: 'group reviews',
  },
  yourAverageLabel: 'your average',
  groupAverageLabel: 'group average',
  extremesHeading: 'Period highs & lows',
  extremesListAria: 'Best and worst album of the period',
  bestAlbumLabel: 'Best album',
  worstAlbumLabel: 'Lowest score',
  ratingCountInline: {
    one: '1 score',
    other: '{count} scores',
  },
  topMatchHeading: 'Strongest match this period',
  topMatchListAria: 'Friend with the highest match in this period',
  topMatchSharedInPeriod: {
    one: '1 album in common this period',
    other: '{count} albums in common this period',
  },
  mostActiveHeading: 'Most active member',
  mostActiveListAria: 'Most active member of the period',
  avgInline: 'avg {score}',
  polemicaHeading: 'Most divisive album',
  closedRoundsHeading: 'Closed rounds',
  closedRoundsListAria: 'Round results in this period',
  roundNumberLabel: 'Round {number}',
  pickedByInline: 'picked by {name}',
  topGenresHeading: 'Top genres this period',
  topGenresListAria: 'Most listened genres in this period',
  genreAlbumCount: {
    one: '1 album',
    other: '{count} albums',
  },
  recByline: '{name} · {pct}% match · gave {score}',
  recWhoLine: '{name} ({pct}% match)',
  recScoreLine: 'Gave {score}',
} as const satisfies MessageShape<typeof ptRetrospective>;

export default retrospective;
