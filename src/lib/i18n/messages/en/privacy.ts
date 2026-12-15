import type { MessageShape } from '../../format';
import type ptPrivacy from '../pt-BR/privacy';

const privacy = {
  metadataTitle: 'Privacy & terms',
  metadataDescription:
    'How Lado B collects, uses, and protects your data, plus basic terms of use.',
  backToApp: 'Back to Lado B',
  backToSignIn: 'Back to sign in',
  draftNoticeAria: 'Draft notice',
  draftNoticeTitle: 'Draft for review',
  draftNoticeBody:
    'This text is a provisional version of the Lado B privacy policy and terms of use, created for review by the app owner before official publication.',
  heading: 'Privacy & terms',
  intro:
    'Lado B is a space for friends to rate albums and compare scores. Here we explain, in plain language, what data we store and how it is used.',
  collectHeading: 'What we collect',
  collectGoogleLabel: 'Google account:',
  collectGoogleBody:
    'name, email address, and profile photo provided at sign-in, used to authenticate your account and prefill your initial profile.',
  collectProfileLabel: 'Lado B profile:',
  collectProfileBody:
    'your @username, display name, bio, avatar color, and any profile photo you upload.',
  collectActivityLabel: 'App activity:',
  collectActivityBody:
    'profiles you follow, album reviews, scores, favorite tracks, lists, and participation in groups and rounds.',
  whyHeading: 'Why we collect it',
  whyBody:
    'We use this data solely to run Lado B: keeping you signed in, showing your profile and reviews to other signed-in users, calculating music taste affinity (match), and organizing groups and rounds among friends. We also track aggregate usage numbers (such as how many people and groups use the app) to understand and improve Lado B, and the app maintainer may view basic account activity details (name, @username, join date, and last activity) for that purpose.',
  whereHeading: 'Where your data lives',
  whereIntro: 'Lado B relies on two infrastructure providers to operate the service:',
  whereSupabaseLabel: 'Supabase:',
  whereSupabaseBody: 'database, account authentication, and avatar photo storage.',
  whereVercelLabel: 'Vercel:',
  whereVercelBody: 'hosting and delivery of the web application.',
  noAdsHeading: 'No ads and no selling of data',
  noAdsBody:
    'We do not show ads, we do not use advertising trackers, and we never sell, rent, or share your personal data with third parties for commercial purposes. Profiles and reviews are only visible to people authenticated in the app.',
  editDeleteHeading: 'How to edit or request deletion',
  editDeleteBody:
    'You can update your name, @username, bio, and remove your profile photo at any time from the edit profile screen. To request a copy of your data or permanent deletion of your account and all associated history, contact the Lado B maintainer directly (data export and account deletion requests will also be available in account settings soon).',
  termsHeading: 'Basic terms of use',
  termsBody:
    'By using Lado B, you agree to keep the environment respectful among friends, not use reserved usernames or impersonate anyone else, and not upload illegal or offensive images as an avatar. The service is offered free of charge, with no commercial guarantees of continuous availability.',
} as const satisfies MessageShape<typeof ptPrivacy>;

export default privacy;
