'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { DEFAULT_LOCALE, type Locale } from './config';
import { createTranslator, type Translator } from './format';
import type { AllMessages, Messages, Namespace } from './messages';

/**
 * Client-side translations. Only the namespaces a subtree needs are shipped to the browser:
 * the root layout provides `common` + `shell`, and pages wrap their client components in
 * `<TranslationsProvider namespaces={[...]}>` (`./provider.tsx`) for anything else. Nested
 * providers merge with their parent. Catalog values are never imported here (type-only), so
 * the JS bundle does not carry every language's strings.
 */
interface I18nContextValue {
  locale: Locale;
  messages: Partial<AllMessages>;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  messages: {},
});

export interface I18nProviderProps {
  locale: Locale;
  messages: Partial<AllMessages>;
  children: ReactNode;
}

export function I18nProvider({ locale, messages, children }: I18nProviderProps) {
  const parent = useContext(I18nContext);
  const value = useMemo(
    () => ({ locale, messages: { ...parent.messages, ...messages } }),
    [locale, parent.messages, messages],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

export function useTranslations<N extends Namespace>(namespace: N): Translator<Messages<N>> {
  const { messages } = useContext(I18nContext);
  const catalog = messages[namespace] as Messages<N> | undefined;
  if (!catalog) {
    throw new Error(
      `i18n: namespace "${namespace}" was not provided to this client subtree. Wrap it in <TranslationsProvider namespaces={['${namespace}']}>.`,
    );
  }
  return useMemo(() => createTranslator(catalog), [catalog]);
}
