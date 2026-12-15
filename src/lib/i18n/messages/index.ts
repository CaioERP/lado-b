import type { Locale } from '../config';
import { createTranslator, type MessageShape, type Translator } from '../format';
import enAuth from './en/auth';
import enCommon from './en/common';
import enHome from './en/home';
import enLanding from './en/landing';
import enOnboarding from './en/onboarding';
import enPrivacy from './en/privacy';
import enProfileEdit from './en/profileEdit';
import enPush from './en/push';
import enShell from './en/shell';
import enTour from './en/tour';
import ptAuth from './pt-BR/auth';
import ptCommon from './pt-BR/common';
import ptHome from './pt-BR/home';
import ptLanding from './pt-BR/landing';
import ptOnboarding from './pt-BR/onboarding';
import ptPrivacy from './pt-BR/privacy';
import ptProfileEdit from './pt-BR/profileEdit';
import ptPush from './pt-BR/push';
import ptShell from './pt-BR/shell';
import ptTour from './pt-BR/tour';

const ptBRMessages = {
  common: ptCommon,
  shell: ptShell,
  auth: ptAuth,
  onboarding: ptOnboarding,
  tour: ptTour,
  landing: ptLanding,
  privacy: ptPrivacy,
  profileEdit: ptProfileEdit,
  push: ptPush,
  home: ptHome,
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
  push: enPush,
  home: enHome,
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
