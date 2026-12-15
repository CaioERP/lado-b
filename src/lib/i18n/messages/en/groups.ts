import type { MessageShape } from '../../format';
import type ptGroups from '../pt-BR/groups';

const groups = {
  // Metadata & loading & not-found
  metadataTitle: 'Groups',
  metadataGroupFallback: 'Group',
  metadataNotFound: 'Group not found',
  metadataSettingsTitle: 'Group settings',
  metadataSettingsForGroup: 'Settings — {name}',
  metadataRetroTitle: 'Group recap',
  metadataRetroForGroup: 'Recap · {name}',
  loadingList: 'Loading groups…',
  loadingDetail: 'Loading group…',
  loadingSettings: 'Loading group settings…',
  loadingRetro: 'Loading group recap…',
  notFoundHeading: 'Group not found',
  notFoundDescription:
    'This group does not exist or you are not a member. Ask a group admin for an invite link.',
  backToGroups: 'Back to groups',
  backToGroup: 'Back to {name}',

  // Groups list page
  heading: 'Groups',
  subtitle: 'Private groups to listen to albums and compare scores with friends.',
  limitBanner:
    'You reached the limit of {max} groups. Leave a group to create or join another one.',
  emptyList: 'No groups yet. Create one and invite your friends.',
  yourGroupsAria: 'Your groups',
  groupsListAria: 'Groups list',

  // Create group sheet
  createButton: 'Create group',
  createSheetTitle: 'Create group',
  createSheetDescription:
    'Pick a name for your group. You can generate an invite link for friends right after.',
  groupNameLabel: 'Group name',
  groupNamePlaceholder: 'e.g. Sunday Vinyl Club',
  groupNameHint: 'Up to {max} characters.',
  limitShort: 'You reached the limit of {max} groups.',

  // Group header & actions
  justCreatedStatus: 'Group created',
  addAlbumCta: 'Add album',
  retrospectiveCta: 'Recap',
  manageButton: 'Manage',
  manageMenuAria: 'Manage group',
  manageInvite: 'Invite',
  manageSettings: 'Settings',

  // Group tabs
  tabsAria: 'Group sections',
  tabRounds: 'Rounds',
  tabAlbums: 'Albums',
  tabActivity: 'Activity',
  tabMatch: 'Match',
  tabAwards: 'Awards',
  tabMembers: 'Members',

  // Featured round block & rounds tab on group page
  featuredRoundAria: 'Group round',
  roundNumberHeading: 'Round {number}',
  awaitingPickStatus: 'Awaiting pick',
  closedStatus: 'Closed',
  openBadge: 'Open',
  fallbackPicker: 'a member',
  pickAlbumCta: 'Pick album',
  viewRoundCta: 'View round',
  pickedBy: 'Picked by {name}',
  roundParticipationAria: 'Round participation',
  memberStatusRatedSr: 'rated',
  memberStatusPendingSr: 'pending',
  rateCta: 'Rate',
  viewRoundScoresCta: 'View round scores',
  viewRevealCta: 'View reveal',
  coverAlt: 'Cover of {title}',
  roundsEmptyBase: 'No rounds in this group yet.',
  roundsEmptyManagerHint: ' Start rounds in settings to begin the blind rotation.',
  roundsEmptyMemberHint: ' A group admin can start rounds at any time.',
  configureRoundsCta: 'Configure rounds',
  roundsSectionAria: 'Group rounds',
  roundsHistoryAria: 'Rounds history',
  albumNotPickedYet: 'Album not picked yet',
  pickerTurnShort: '{name}’s turn',
  polemicaPill: 'Controversy',

  // Albums tab
  albumsEmpty: 'No albums in this group yet. Add the first one to start comparing scores.',
  searchAlbumsCta: 'Search albums',
  albumsSectionAria: 'Group albums',
  albumsListAria: 'Group albums',
  editAlbumsAria: 'Edit group album list',
  doneEditingAlbumsAria: 'Done editing group albums',
  albumRemovedNotice: '"{title}" removed from group',
  openRoundHiddenWithNumber: 'Round {number} open · scores hidden',
  openRoundHidden: 'Open round · scores hidden',
  removeAlbumAria: 'Remove {title} from group',
  yourScoreLabel: 'your score',
  removeAlbumSheetTitle: 'Remove album from group?',
  removeAlbumSheetDescription:
    '"{title}" will be removed from the group list. Individual member reviews stay saved on their profiles.',
  removeAlbumConfirm: 'Remove album',

  // Activity tab
  activitySectionAria: 'Group activity',
  activityEmpty:
    'No reviews on this group’s albums yet. When members rate albums from the list, their scores will appear here.',
  activityListAria: 'Recent group reviews',
  ratedVerb: 'rated',
  favoriteTrackLabel: 'Favorite track:',
  reviewTagsAria: 'Review tags',

  // Match tab
  matchRankingAria: 'Group match ranking',
  matchEmpty:
    'No pair in this group has 3 albums rated in common yet. Rate albums from the list to unlock the match ranking.',
  yourMatchesHeading: 'Your matches in this group',
  allPairsHeading: 'All pairs ranking',
  pairNames: '{first} & {second}',
  youBadge: 'You',
  confidencePreliminar: 'Preliminary',
  confidenceConfiavel: 'Reliable',
  confidenceSolido: 'Solid',
  commonAlbumsCount: {
    one: '1 album in common',
    other: '{count} albums in common',
  },

  // Awards tab (GroupAwardsSection)
  awardsSectionAria: 'Season awards',
  seasonLabel: 'Season Q{quarter} {year}',
  seasonShortLabel: 'Q{quarter} {year}',
  seasonQuarter1Range: 'Jan – Mar',
  seasonQuarter2Range: 'Apr – Jun',
  seasonQuarter3Range: 'Jul – Sep',
  seasonQuarter4Range: 'Oct – Dec',
  seasonRangeSubtitle: '{range} {year} · calendar quarters (Brasília time)',
  seasonPickerAria: 'Choose season',
  awardsEmpty:
    'Not enough reviews in {season} yet to finalize awards. Awards unlock once members log at least 3 reviews in the group during the quarter.',
  addAlbumToGroupCta: 'Add album to group',
  awardsWinnersAria: '{season} winners',
  youParen: '(you)',
  awardMaoAbertaTitle: 'Generous ears',
  awardMaoAbertaDesc: 'Highest average score in the group this season.',
  awardOuvidoExigenteTitle: 'Tough critic',
  awardOuvidoExigenteDesc: 'Lowest average score in the group this season.',
  awardDoContraTitle: 'Contrarian',
  awardDoContraDesc: 'Biggest average distance from the group on shared albums.',
  awardMaisPontualTitle: 'First to spin',
  awardMaisPontualDesc: 'Fastest to rate rounds after they open.',
  awardProfetaTitle: 'Tastemaker',
  awardProfetaDesc: 'Picked the round albums with the highest group average.',
  awardMaratonistaTitle: 'Marathon listener',
  awardMaratonistaDesc: 'Most group albums rated this season.',
  awardMetricAvgAlbums: {
    one: 'avg {avg} across 1 album',
    other: 'avg {avg} across {count} albums',
  },
  awardMetricDiffAlbums: {
    one: '±{diff} pts from avg across 1 album',
    other: '±{diff} pts from avg across {count} albums',
  },
  awardMetricFastRounds: {
    one: '{duration} after opening (1 round)',
    other: '{duration} after opening ({count} rounds)',
  },
  awardMetricAvgRounds: {
    one: 'avg {avg} across 1 round',
    other: 'avg {avg} across {count} rounds',
  },
  awardMetricRatedAlbums: {
    one: '1 album rated',
    other: '{count} albums rated',
  },
  awardDurationMinutes: '{count} min',
  awardDurationHours: '{value}h',
  awardDurationDays: '{value} days',

  // Members tab
  membersSectionAria: 'Group members',
  membersListAria: 'Members list',
  memberRemovedNotice: '{name} removed from group',
  memberNowAdminNotice: '{name} is now an admin',
  memberNowMemberNotice: '{name} is now a member',
  ownershipTransferredNotice: 'Ownership transferred to {name}',
  removeMemberSheetTitle: 'Remove {name}?',
  removeMemberSheetDesc:
    '{name} will lose access to "{groupName}". They will need a new invite link to rejoin.',
  removeMemberConfirm: 'Remove member',
  makeAdminSheetTitle: 'Make {name} an admin?',
  removeAdminSheetTitle: 'Remove admin role from {name}?',
  makeAdminSheetDesc:
    'Admins can create and revoke invites, edit settings, and remove regular members.',
  removeAdminSheetDesc: '{name} will stay in the group as a regular member.',
  makeAdminButton: 'Make admin',
  removeAdminButton: 'Remove admin',
  transferOwnerSheetTitle: 'Transfer ownership to {name}?',
  transferOwnerSheetDesc:
    '{name} will become the owner of "{groupName}" and you will become an admin.',
  transferOwnerButton: 'Transfer ownership',
  leaveGroupSheetTitle: 'Leave {groupName}?',
  leaveGroupOwnerTransferDesc:
    'Since you own this group, {name} (oldest member) will take over as owner.',
  leaveGroupOwnerLastDesc:
    'You are the last person in this group. Leaving will permanently delete the group and its album list.',
  leaveGroupMemberDesc:
    'You will lose access to this group and will need a new invite link to rejoin.',
  leaveGroupButton: 'Leave group',

  // Settings page & forms
  settingsHeading: 'Settings',
  groupDetailsHeading: 'Group details',
  groupDetailsDesc: 'Change the name shown to group members.',
  groupNameSavedNotice: 'Group name saved',
  saveSettingsButton: 'Save settings',

  // Invite manager
  invitesHeading: 'Invites',
  invitesDesc:
    'Generate private links to invite friends. Newcomers can create their profile and join the group right away.',
  inviteExpiryLabel: 'Expires in',
  inviteExpiryOption: {
    one: '1 day',
    other: '{count} days',
  },
  inviteMaxUsesLabel: 'Max uses',
  createInviteButton: 'Create invite link',
  inviteCreatedNotice: 'Invite link created',
  copyLinkError: 'Could not copy automatically. Select and copy the link manually.',
  linkCopiedNotice: 'Link copied',
  copyLinkButton: 'Copy link',
  shareInviteTitle: 'Invite to {groupName} on Lado B',
  shareInviteText: 'Join {groupName} on Lado B to rate albums together:',
  shareButton: 'Share',
  revokeButton: 'Revoke',
  inviteRevokedNotice: 'Invite revoked',
  noActiveInvites: 'No active invite links right now.',
  activeInvitesAria: 'Active invite links',
  revokeInviteSheetTitle: 'Revoke invite?',
  revokeInviteSheetDesc:
    'Anyone opening this link will no longer be able to join. Existing members will stay in the group.',
  revokeInviteConfirm: 'Revoke invite',

  // Rounds settings section
  roundsSettingsHeading: 'Rounds',
  roundsSettingsDesc:
    'One member picks the album in rotation and scores stay blind until you rate or the deadline passes.',
  roundsActiveTitle: 'Rounds active',
  roundsInactiveTitle: 'Rounds paused',
  roundsActiveDesc: 'When a round closes, the next one opens automatically following the rotation.',
  roundsInactiveWithOpenDesc:
    'Round {number} stays open until its deadline, but no new rounds will be created.',
  roundsInactiveDefaultDesc: 'Start rounds to open the first pick in rotation order.',
  openRoundLink: 'Open Round {number}',
  pauseRoundsButton: 'Pause rounds',
  startRoundsButton: 'Start rounds',
  roundsStartedNotice: 'Rounds started',
  roundsPausedWithOpenNotice: 'Rounds paused. The open round will finish on schedule.',
  roundsPausedNotice: 'Rounds paused',
  roundsConfigSavedNotice: 'Round rules saved',
  roundDurationLabel: 'Round duration (days)',
  roundDurationHint: '{min} to {max} days (default: 7).',
  pickerTimeoutLabel: 'Pick deadline (hours)',
  pickerTimeoutHint: '{min} to {max} hours (default: 48).',
  saveRoundsConfigButton: 'Save round rules',
  rotationOrderHeading: 'Rotation order',
  pauseRoundsSheetTitle: 'Pause rounds?',
  pauseRoundsSheetWithOpenDesc:
    'No new rounds will be created. The open round will continue until its normal deadline.',
  pauseRoundsSheetDefaultDesc:
    'No new rounds will be created. Any pending pick without an album will be closed.',

  // Delete group section
  deleteGroupHeading: 'Delete group',
  deleteGroupDesc:
    'Permanently deletes the group, its invites, and its album list. Individual member reviews stay on their profiles.',
  deleteGroupButton: 'Delete group',
  deleteGroupSheetTitle: 'Delete group permanently?',
  deleteGroupSheetDesc: 'This action cannot be undone. Type "{groupName}" below to confirm.',
  deleteGroupMismatchError: 'Type "{groupName}" exactly to confirm.',
  deleteGroupConfirmButton: 'Confirm deletion',

  // Domain helpers (src/lib/domain/group.ts)
  roleOwner: 'Owner',
  roleAdmin: 'Admin',
  roleMember: 'Member',
  errGroupNameEmpty: 'Enter a name for the group.',
  errGroupNameMax: 'Group name can be at most {max} characters.',
  errAlbumNoteMax: 'Note can be at most {max} characters.',
  errRoundDurationRange: 'Round duration must be between {min} and {max} days.',
  errPickerTimeoutRange: 'Pick deadline must be between {min} and {max} hours.',
  errInviteExpiryInvalid: 'Choose an expiration of 1, 7, or 30 days.',
  errInviteMaxUsesRange: 'Usage limit must be between {min} and {max}.',
  inviteExpiryUnavailable: 'Expiration unavailable',
  inviteExpired: 'Expired',
  inviteExpiresUnderOneHour: 'Expires in less than 1 hour',
  inviteExpiresHours: {
    one: 'Expires in 1 hour',
    other: 'Expires in {count} hours',
  },
  inviteExpiresDays: {
    one: 'Expires in 1 day',
    other: 'Expires in {count} days',
  },
  inviteUses: {
    one: '{uses} of 1 use',
    other: '{uses} of {count} uses',
  },
  albumCountZero: 'No albums yet',
  albumCount: {
    one: '1 album',
    other: '{count} albums',
  },
  ratedProgress: '{rated} of {members} rated',

  // Server action errors (src/lib/actions/group.ts)
  errSessionExpired: 'Your session expired. Sign in again to continue.',
  errUserGroupLimit:
    'You are already in {max} groups. Leave a group to create or join another one.',
  errGroupFull: 'This group has already reached the limit of 20 members.',
  errGroupNameRange: 'Group name must be between 1 and 40 characters.',
  errNotAuthorized: 'You do not have permission to make this change in this group.',
  errCannotRemoveOwner: 'You cannot remove the group owner.',
  errCannotRemoveSelf: 'To leave the group, use "Leave group".',
  errTargetNotMember: 'That person is no longer a member of this group.',
  errNotMember: 'You are no longer a member of this group.',
  errAlreadyOwner: 'You are already the owner of this group.',
  errCannotChangeRole: 'Could not change this member’s role.',
  errGeneric: 'Could not complete this right now. Please try again in a moment.',
  errInvalidGroup: 'Invalid group.',
  errInvalidInvite: 'Invalid invite.',
  errInvalidData: 'Invalid data.',
  errInvalidRole: 'Invalid role.',
  errInvalidGroupOrAlbum: 'Invalid group or album.',
  errInvalidAlbum: 'Invalid album.',
  errCreateInviteUnauthorized: 'Only the owner and admins can create invites.',
  errCreateInviteFailed: 'Could not create the invite link right now. Please try again.',
  errRevokeInviteFailed: 'Could not revoke the invite right now. Please try again.',
  errInviteAlreadyRevoked: 'This invite was already revoked or could not be found.',
  errEditGroupUnauthorized: 'You do not have permission to edit this group.',
  errGroupNotFound: 'Group not found.',
  errDeleteGroupUnauthorized: 'Only the group owner can delete the group.',
  errDeleteGroupMismatch: 'Type "{groupName}" exactly to confirm deletion.',
  errDeleteGroupFailed: 'Could not delete the group right now. Please try again.',
  errAddAlbumNotMember: 'You need to be a member of the group to add albums.',
  errAddAlbumFailed: 'Could not add the album right now. Please try again.',
  errAddDeezerAlbumFailed: 'Could not add the album to the group right now. Please try again.',
  errRemoveAlbumFailed: 'Could not remove the album right now. Please try again.',
  errRemoveAlbumUnauthorized: 'Only whoever added the album or a group admin can remove it.',
  errImportAlbumNotFound: 'Album not found in the catalog.',
  errImportAlbumUnavailable: 'Could not load this album right now. Please try again.',
} as const satisfies MessageShape<typeof ptGroups>;

export default groups;
