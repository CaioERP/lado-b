import type { MessageShape } from '../../format';
import type ptRounds from '../pt-BR/rounds';

const rounds = {
  // Metadata, loading & not-found
  metadataNotFound: 'Round not found',
  metadataNumberOnly: 'Round {number}',
  metadataNumberWithGroup: 'Round {number} — {groupName}',
  loading: 'Loading round…',
  notFoundHeading: 'Round not found',
  notFoundDescription: 'This round does not exist or you are not a member of the group.',
  backToGroups: 'Back to groups',
  backToGroup: 'Back to {name}',

  // Header & state labels
  heading: 'Round {number}',
  stateAwaitingPick: 'Awaiting pick',
  stateClosed: 'Closed',
  fallbackPicker: 'a member',
  youWord: 'you',
  youParen: '(you)',

  // Awaiting pick section
  pickSectionAria: 'Album pick',
  awaitingPickHint: {
    one: 'Once the album is picked, the round opens for 1 day with blind scores.',
    other: 'Once the album is picked, the round opens for {count} days with blind scores.',
  },
  pickAlbumCta: 'Pick album',

  // Album header
  roundAlbumAria: 'Round album',
  coverAlt: 'Cover of {title}',
  openAlbumPage: 'Open album page',

  // Blind state
  blindSectionAria: 'Blind round',
  blindNotice: 'Scores stay face-down until you publish yours or the round closes.',
  whoRatedHeading: 'Who has rated',
  participationAria: 'Member participation in the round',
  legendRated: 'Rated',
  legendPending: 'Not yet',

  // Rating sheet
  rateButton: 'Rate',
  rateSheetTitle: 'Rate {title}',
  rateSheetDescription:
    'Round {number} in {groupName}. Once you publish, your friends’ scores flip.',

  // Close early surface & button
  closeSectionAria: 'Close round',
  closeEarlyHintAllRated: 'Everyone has rated. You can close the round now to open the next one.',
  closeEarlyHintOpen: 'Round is open. You can close it early to reveal scores for everyone.',
  closeEarlyButton: 'Close round now',
  closeEarlySheetTitle: 'Close round now?',
  closeEarlyConfirmButton: 'Close and reveal',

  // Round summary stats & favorite track & pending members
  summaryHeading: 'Round summary',
  ratedOfTotal: '{rated} of {total} rated',
  onlyOneScoreSoFar: 'Only 1 score so far',
  groupFavoriteTrackHeading: 'Group favorite track',
  trackRatingsCount: {
    one: '1 rating',
    other: '{count} ratings',
  },
  pendingOpenAria: 'Haven’t rated yet',
  pendingClosedAria: 'Did not rate in this round',
  pendingOpenHeading: 'Still waiting on',
  pendingClosedHeading: 'Didn’t rate',
  noReviewsEmpty: 'No reviews were posted for this album in this round.',
  rateAlbumCta: 'Rate album',

  // Domain helpers (src/lib/domain/round.ts)
  pickerTurnSelf: 'Your turn to pick',
  pickerTurnOther: '{name}’s turn to pick',
  pickerTurnExpired: '{who} · deadline passed',
  pickerTurnDueIn: '{who} · due in {time}',
  pickerAwaitingSelf: 'Your turn to pick',
  pickerAwaitingOther: '{name} is picking',
  pickedBySelf: 'Picked by you',
  pickedByOther: 'Picked by {name}',
  blindMemberRated: '{name} has rated',
  blindMemberPending: '{name} hasn’t rated yet',
  alreadyRatedOne: '{name} already rated',
  alreadyRatedFew: '{list} already rated',
  alreadyRatedMany: '{first}, {second}, and {rest} more already rated',
  listConjunction: ' and ',
  listMoreSuffix: '{list} and {rest} more',
  closeConfirmNextSelf: ' and it becomes your turn to pick',
  closeConfirmNextOther: ' and the pick moves to {name}',
  closeConfirmNextGeneric: ' and the pick moves to the next person in rotation',
  closeConfirmAllRated: 'Everyone has rated. Closing reveals all scores now{nextClause}.',
  closeConfirmMissing: {
    one: '1 score missing: {names}. Closing reveals all scores to everyone{nextClause}.',
    other: '{count} scores missing: {names}. Closing reveals all scores to everyone{nextClause}.',
  },
  allRatedEarlySuffix: ' — or now if you close it',
  allRatedSoon: 'Everyone has rated. Scores will be revealed soon{earlySuffix}.',
  allRatedUnderOneMin: 'Everyone has rated. Scores will be revealed in under 1 min{earlySuffix}.',
  allRatedWithin: 'Everyone has rated. Scores will be revealed within {time}{earlySuffix}.',
  allRatedHours: {
    one: '1 hour',
    other: '{count} hours',
  },
  closedEarlyBySelf: 'Closed early by you',
  closedEarlyByOther: 'Closed early by {name}',
  closedEarlyGeneric: 'Closed early',

  // Server action errors (src/lib/actions/round.ts)
  errSessionExpired: 'Your session expired. Sign in again to continue.',
  errInvalidGroup: 'Invalid group.',
  errInvalidRound: 'Invalid round.',
  errInvalidAlbum: 'Invalid album.',
  errManageUnauthorized: 'Only the owner and admins can manage rounds in this group.',
  errNotMember: 'You are not a member of this group.',
  errNotCurrentPicker: 'It is not your turn to pick the album for this round.',
  errPickerDeadlineExpired: 'The pick deadline passed and the turn moved to the next member.',
  errAlreadyPicked: 'This round already has an album picked.',
  errNotFound: 'Round not found.',
  errAlbumNotFound: 'Album not found in the catalog.',
  errActiveRoundExists: 'There is already an active round in this group.',
  errGeneric: 'Could not complete this right now. Please try again in a moment.',
  errCloseUnauthorized: 'Only the album picker or a group admin can close the round early.',
  errAlreadyClosed: 'This round is already closed.',
  errNotOpenToClose: 'This round is not open yet.',
  errCloseFailed: 'Could not close the round right now. Please try again in a moment.',
  errOpenRoundFailed: 'Could not open the round right now. Please try again.',
  errImportAlbumUnavailable: 'Could not load this album right now. Please try again.',
} as const satisfies MessageShape<typeof ptRounds>;

export default rounds;
