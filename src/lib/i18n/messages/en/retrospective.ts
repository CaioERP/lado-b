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
  backToGroupSr: 'Back to',
  backToProfile: 'Back to your profile',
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
  ratingCountInline: {
    one: '1 score',
    other: '{count} scores',
  },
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
  closedRoundsHeading: 'Closed rounds',
  closedRoundsListAria: 'Round results in this period',
  noScores: 'No scores',
  byPicker: 'by {name}',
  mostActiveHeading: 'Most active',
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
  emptyCtaGroup: 'Add album',
  emptyCtaPersonal: 'Rate album',
  backToCurrentPeriod: 'Back to current period',
  recByline: '{name} · {pct}% match · gave {score}',
  recWhoLine: '{name} ({pct}% match)',
  recScoreLine: 'Gave {score}',
} as const satisfies MessageShape<typeof ptRetrospective>;

export default retrospective;
