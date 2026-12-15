import type { MessageShape } from '../../format';
import type ptTour from '../pt-BR/tour';

const tour = {
  metadataTitle: 'How it works',
  heading: 'How Lado B works',
  skip: 'Skip',
  stepPrefixSr: 'Step ',
  stepIndicator: '{current} of {total}',
  stepAriaLabel: 'Step {current} of {total}',
  stepsNavAria: 'Tutorial steps',
  goToStepAria: 'Go to step {step}: {title}',
  back: 'Back',
  next: 'Next',
  start: 'Get started',
  stepRateTitle: 'Score your albums',
  stepRateBody:
    'Search for any album and give it a score from 0 to 10 in half-point steps. If you want, write a review, pick a favorite track, and rate track by track.',
  stepGroupsTitle: 'Listen together with your groups',
  stepGroupsBody:
    'Create a group and invite friends with a link. Each round, one person picks the album and everyone listens and scores it.',
  stepBlindTitle: 'Blind until the reveal',
  stepBlindBody:
    'Scores stay hidden during the round until you publish yours, so nobody sways anyone else. When the round closes, everything is revealed together.',
  stepMatchTitle: 'Find out who shares your taste',
  stepMatchBody:
    'Compare scores with anyone and see your match: where you agree and where you clash. In Discover, Lado B suggests off-the-beaten-path albums based on your taste.',
  illustrationGroupName: 'Sunday Vinyl',
  illustrationRoundMeta: 'Round 13 · Nina’s pick',
  illustrationInviteBadge: 'Invite',
  illustrationProgressLabel: 'Round progress',
  illustrationProgressCount: '3 of 4 rated',
  illustrationYou: 'You',
  illustrationHidden: 'Hidden',
  illustrationBlindOpen: 'Open blind round',
  illustrationJointReveal: 'Group reveal',
  illustrationYouAndLeo: 'You & Léo',
  illustrationTasteMatch: 'Taste match',
  illustrationAgree: 'Agree · Blonde',
  illustrationDisagree: 'Clash · Brat',
  illustrationDiscover: 'Discover',
  illustrationOffbeat: 'Deep cuts',
} as const satisfies MessageShape<typeof ptTour>;

export default tour;
