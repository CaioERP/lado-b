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
  backToProfile: 'Back to your profile',
  headingGroup: 'Recap · {groupName}',
  headingPersonal: 'Your recap',
  shareTitleGroup: '{groupName} recap ({period})',
  shareTitlePersonal: 'My recap ({period}) — Lado B',
  shareText: '{period} summary on Lado B',
  periodNavAria: 'Recap period',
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
