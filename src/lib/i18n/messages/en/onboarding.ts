import type { MessageShape } from '../../format';
import type ptOnboarding from '../pt-BR/onboarding';

const onboarding = {
  metadataTitle: 'Choose your @username',
  heading: 'Choose your @username',
  subtitle:
    'This is how friends find your profile on Lado B. We prepared a suggestion, and you can change it anytime.',
  usernameLabel: 'Your @username',
  usernamePlaceholder: 'your_name',
  usernameHint: '3 to 20 characters: lowercase letters, numbers, dots (.), or underscores (_).',
  continueButton: 'Continue',
  signOutButton: 'Sign out',
  usernameErrEmpty: 'Choose a username.',
  usernameErrTooShort: 'Use at least {min} characters.',
  usernameErrTooLong: 'Use at most {max} characters.',
  usernameErrInvalidChars: 'Use only lowercase letters, numbers, dots (.), or underscores (_).',
  usernameErrReserved: 'This username is reserved by Lado B. Choose another one.',
  usernameErrTaken: 'That @username is already taken. Choose another one.',
  usernameErrFormatRange:
    'Use only lowercase letters, numbers, dots (.), or underscores (_), between 3 and 20 characters.',
  inviteMetadataTitle: 'Group invite',
  inviteUnavailableTitle: 'Invite unavailable',
  inviteUnavailableBody: 'Could not load this invite right now. Please try again in a moment.',
  inviteMemberFallback: 'Member',
  inviteFriendFallback: 'A friend',
  inviteInvitedYouPrefix: 'invited you to',
  inviteMemberCount: {
    one: '1 member',
    other: '{count} members',
  },
  inviteAlreadyMemberBody: 'You are already a member of this group.',
  inviteOpenGroupButton: 'Open group',
  inviteGoToGroups: 'Go to my groups',
  inviteGoToLogin: 'Go to sign in',
  inviteJoinGroupButton: 'Join group',
  inviteJoinHint: 'Once you join, you can see albums and reviews from members of this group.',
  inviteSignInToAccept: 'Sign in to accept',
  inviteNoAccountHint: 'No account yet? Sign in, pick your @username, and come right back here.',
  inviteBackToGroups: 'Back to groups',
  invitePrivacyLink: 'Privacy & terms',
  inviteStateAlreadyMember: 'You are already in this group',
  inviteStateActive: 'Active invite',
  inviteStateNotFound: 'Invite not found',
  inviteStateRevoked: 'Invite revoked',
  inviteStateExpired: 'Invite expired',
  inviteStateMaxUsesReached: 'Usage limit reached',
  inviteStateGroupFull: 'Group is full',
  inviteStateUserGroupLimitReached: 'Group limit reached',
  inviteDescNotFound:
    'This link does not exist or was removed. Ask a group admin for a new invite.',
  inviteDescRevoked: 'This invite was revoked. Ask a group admin for a new link.',
  inviteDescExpired: 'This invite has expired. Ask a group admin for a new link.',
  inviteDescMaxUsesReached:
    'This invite has reached its usage limit. Ask a group admin for a new link.',
  inviteDescGroupFull: 'This group has reached the limit of {max} members.',
  inviteDescUserGroupLimitReached:
    'You are already in {max} groups. Leave a group to join this one.',
  inviteAcceptProcessError: 'Could not process this invite right now. Please try again.',
  inviteAcceptJoinError: 'Could not join the group right now. Please try again.',
  inviteAuthExpired: 'Your session expired. Sign in again to continue.',
} as const satisfies MessageShape<typeof ptOnboarding>;

export default onboarding;
