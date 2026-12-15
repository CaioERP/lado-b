import type { MessageShape } from '../../format';
import type ptLanding from '../pt-BR/landing';

const landing = {
  metadataTitle: 'Lado B — Album scores with friends',
  metadataDescription:
    'Create groups with friends, take turns picking albums, give blind scores from 0 to 10, and reveal everything together when the round closes.',
  quickNavAria: 'Quick navigation',
  openApp: 'Open Lado B',
  signIn: 'Sign in',
  heroHeading: 'Album scores with friends',
  heroSubtitle:
    'Start a group, pick one album at a time, submit blind scores, and see how everyone voted when the round closes.',
  createAccountCta: 'Create account',
  haveAccountCta: 'I have an account',
  freeFootnote: 'Free, ad-free, and no streaming account required.',
  howHeading: 'How a round works',
  howSubtitle:
    'Every round has a start, a listening window, and the moment you flip the record together.',
  flowStep1Title: 'Someone picks the album',
  flowStep2Title: 'Everyone listens and scores blind',
  flowStep3Title: 'The round closes and scores flip together',
  flowStep3Body:
    'When everyone has rated (within 24 hours), the picker or an admin closes it early, or time runs out, the record flips to side B: scores appear one by one and wrap up with the group score.',
  flowStep4Title: 'The conversation starts',
  flowStep4Body:
    'Comment on reviews, react to scores, and see who lifted the average or sparked a debate.',
  beyondHeading: 'Beyond rounds',
  beyondSubtitle:
    'Everything you rate builds your history, your taste match with friends, and what you listen to next.',
  beyondTracksTitle: 'Favorite track & track-by-track scores',
  beyondTracksBody:
    'Beyond the overall album score, highlight your favorite track and rate each song individually.',
  beyondMatchTitle: 'Taste match',
  beyondQueueTitle: 'Queue for later',
  beyondQueueBody:
    'Save recommendations from friends or albums you find in search to listen to when you have time.',
  beyondRetroTitle: 'Recap',
  beyondRetroBody: 'See a summary of your scores, your highest-rated albums, and your group stats.',
  beyondPwaTitle: 'On your phone, like an app with alerts',
  beyondPwaBody:
    'Add Lado B to your home screen and turn on notifications so you know when it is your turn to pick or when a round reveals. On iPhone, just add it to your Home Screen from Safari.',
  faqHeading: 'Quick questions',
  faqCostQ: 'How much does it cost?',
  faqCostA: 'It is free. No paid tier, no ads, and no selling your data.',
  faqSpotifyQ: 'Do I need Spotify?',
  faqSpotifyA:
    'No. Listen wherever you prefer — streaming, vinyl, or local files — and Lado B tracks and compares scores. Album pages include quick links to open them on Spotify, Deezer, and YouTube Music.',
  faqVisibilityQ: 'Who can see my scores?',
  faqVisibilityA:
    'By default, your profile and finished reviews are public to anyone with the link. If you prefer, you can turn off your public profile anytime in settings so only signed-in Lado B users can see it. Your groups and open blind-round scores are never shown to visitors or anyone who has not rated yet.',
  faqDeleteQ: 'Can I delete my account?',
  faqDeleteA:
    'Yes. In Edit profile you can download a JSON copy of your data and permanently delete your account, erasing reviews, comments, reactions, follows, and your queue.',
  finalCtaLoggedInHeading: 'Your turn to listen',
  finalCtaLoggedOutHeading: 'Get the group together for round one',
  finalCtaLoggedInBody: 'Head back to your rounds, reviews, and groups on Lado B.',
  finalCtaLoggedOutBody:
    'Create your account in seconds, start a group with an invite link, and pick the first album.',
  footerPrivacy: 'Privacy & terms',
  demoRoundMeta: 'Round 13, Sunday Vinyl',
  demoFlipAgain: 'Flip again',
  demoCardsAria: 'Revealed scores in the demo',
  demoConflictBadge: 'Controversy',
  demoGroupScoreLabel: 'Group score',
  demoGroupScoreSummary: '4 of 4 rated, with a strong hot take from Davi',
} as const satisfies MessageShape<typeof ptLanding>;

export default landing;
