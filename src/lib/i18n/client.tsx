'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { DEFAULT_LOCALE, type Locale } from './config';
import { createTranslator, type Translator } from './format';
import { getMessages, type AllMessages, type Messages, type Namespace } from './messages';

interface I18nContextValue {
  locale: Locale;
  messages: AllMessages;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  messages: getMessages(DEFAULT_LOCALE),
});

export interface I18nProviderProps {
  locale: Locale;
  messages: AllMessages;
  children: ReactNode;
}

export function I18nProvider({ locale, messages, children }: I18nProviderProps) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

export function useTranslations<N extends Namespace>(namespace: N): Translator<Messages<N>> {
  const { messages } = useContext(I18nContext);
  const catalog = messages[namespace];
  return useMemo(() => createTranslator(catalog), [catalog]);
}
