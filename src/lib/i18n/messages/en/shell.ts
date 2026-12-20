import type { MessageShape } from '../../format';
import type ptShell from '../pt-BR/shell';

const shell = {
  skipToMain: 'Skip to main content',
  homeAria: 'Lado B — Home',
  homeRailAria: 'Open rounds and who to follow',
  notificationsRailAria: 'To do and phone alerts',
  profileRailAria: 'On this page, numbers, match and genres',
  sideRailAria: 'Side column',
  backToHome: 'Back to Home',
  visitorSignInAria: 'Lado B — Sign in',
  primaryNavAria: 'Main navigation',
  navHome: 'Home',
  navGroups: 'Groups',
  navSearch: 'Search',
  navQueue: 'Queue',
  navNotifications: 'Notifications',
  navProfile: 'Profile',
  unreadSuffix: {
    one: 'unread',
    other: 'unread',
  },
  pendingRoundsSuffix: {
    one: 'round waiting for your score',
    other: 'rounds waiting for your score',
  },
  admin: 'Admin',
  privacyAndTerms: 'Privacy & terms',
  signOut: 'Sign out',
  footerFeedbackPrompt: 'Found a bug or have an idea for Lado B?',
  footerFeedbackLink: 'Tell us on GitHub',
  footerOpenSource: 'Open source',
  footerHowItWorks: 'How it works',
  visitorSignIn: 'Sign in',
  visitorFooterTagline: 'Rate albums with friends and find out who shares your taste on Lado B.',
  visitorFooterSignIn: 'Sign in to Lado B',
  visitorFooterFeedback: 'Bugs & ideas',
} as const satisfies MessageShape<typeof ptShell>;

export default shell;
