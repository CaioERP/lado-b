import type { Locale } from '../config';
import { createTranslator, type MessageShape, type Translator } from '../format';
import enAlbum from './en/album';
import enArtist from './en/artist';
import enAdmin from './en/admin';
import enAuth from './en/auth';
import enCards from './en/cards';
import enCommon from './en/common';
import enDiscover from './en/discover';
import enGroups from './en/groups';
import enHome from './en/home';
import enLanding from './en/landing';
import enNotifications from './en/notifications';
import enMatch from './en/match';
import enOnboarding from './en/onboarding';
import enPrivacy from './en/privacy';
import enProfile from './en/profile';
import enProfileEdit from './en/profileEdit';
import enProfileLook from './en/profileLook';
import enPush from './en/push';
import enQueue from './en/queue';
import enReview from './en/review';
import enSearch from './en/search';
import enReveal from './en/reveal';
import enRounds from './en/rounds';
import enRetrospective from './en/retrospective';
import enShell from './en/shell';
import enSocial from './en/social';
import enTour from './en/tour';
import enTrending from './en/trending';
import ptAlbum from './pt-BR/album';
import ptArtist from './pt-BR/artist';
import ptAdmin from './pt-BR/admin';
import ptAuth from './pt-BR/auth';
import ptCards from './pt-BR/cards';
import ptCommon from './pt-BR/common';
import ptDiscover from './pt-BR/discover';
import ptGroups from './pt-BR/groups';
import ptHome from './pt-BR/home';
import ptLanding from './pt-BR/landing';
import ptNotifications from './pt-BR/notifications';
import ptMatch from './pt-BR/match';
import ptOnboarding from './pt-BR/onboarding';
import ptPrivacy from './pt-BR/privacy';
import ptProfile from './pt-BR/profile';
import ptProfileEdit from './pt-BR/profileEdit';
import ptProfileLook from './pt-BR/profileLook';
import ptPush from './pt-BR/push';
import ptQueue from './pt-BR/queue';
import ptReview from './pt-BR/review';
import ptSearch from './pt-BR/search';
import ptReveal from './pt-BR/reveal';
import ptRounds from './pt-BR/rounds';
import ptRetrospective from './pt-BR/retrospective';
import ptShell from './pt-BR/shell';
import ptSocial from './pt-BR/social';
import ptTour from './pt-BR/tour';
import ptTrending from './pt-BR/trending';

const ptBRMessages = {
  common: ptCommon,
  shell: ptShell,
  auth: ptAuth,
  onboarding: ptOnboarding,
  tour: ptTour,
  landing: ptLanding,
  privacy: ptPrivacy,
  profileEdit: ptProfileEdit,
  profileLook: ptProfileLook,
  push: ptPush,
  home: ptHome,
  album: ptAlbum,
  artist: ptArtist,
  review: ptReview,
  search: ptSearch,
  queue: ptQueue,
  discover: ptDiscover,
  trending: ptTrending,
  groups: ptGroups,
  rounds: ptRounds,
  reveal: ptReveal,
  social: ptSocial,
  notifications: ptNotifications,
  profile: ptProfile,
  match: ptMatch,
  retrospective: ptRetrospective,
  cards: ptCards,
  admin: ptAdmin,
} as const;

export type Namespace = keyof typeof ptBRMessages;

export type Messages<N extends Namespace> = MessageShape<(typeof ptBRMessages)[N]>;

export type AllMessages = {
  readonly [N in Namespace]: Messages<N>;
};

const enMessages: AllMessages = {
  common: enCommon,
  shell: enShell,
  auth: enAuth,
  onboarding: enOnboarding,
  tour: enTour,
  landing: enLanding,
  privacy: enPrivacy,
  profileEdit: enProfileEdit,
  profileLook: enProfileLook,
  push: enPush,
  home: enHome,
  album: enAlbum,
  artist: enArtist,
  review: enReview,
  search: enSearch,
  queue: enQueue,
  discover: enDiscover,
  trending: enTrending,
  groups: enGroups,
  rounds: enRounds,
  reveal: enReveal,
  social: enSocial,
  notifications: enNotifications,
  profile: enProfile,
  match: enMatch,
  retrospective: enRetrospective,
  cards: enCards,
  admin: enAdmin,
};

export const MESSAGES_BY_LOCALE: Record<Locale, AllMessages> = {
  'pt-BR': ptBRMessages,
  en: enMessages,
};

export const NAMESPACES = Object.keys(ptBRMessages) as readonly Namespace[];

export function getMessages(locale: Locale): AllMessages {
  return MESSAGES_BY_LOCALE[locale];
}

export function getNamespaceMessages<N extends Namespace>(
  locale: Locale,
  namespace: N,
): Messages<N> {
  return MESSAGES_BY_LOCALE[locale][namespace];
}

export function getTranslator<N extends Namespace>(
  locale: Locale,
  namespace: N,
): Translator<Messages<N>> {
  return createTranslator(getNamespaceMessages(locale, namespace));
}
