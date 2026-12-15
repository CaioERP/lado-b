import 'server-only';

import type { ReactNode } from 'react';
import { I18nProvider } from './client';
import { getMessages, type AllMessages, type Namespace } from './messages';
import { getLocale } from './server';

/**
 * Server component that ships the given namespaces (in the active locale) to the client
 * components below it. Use it in a page or layout around client components that call
 * `useTranslations(namespace)` for anything beyond the root's `common` + `shell`.
 */
export async function TranslationsProvider({
  namespaces,
  children,
}: {
  namespaces: readonly Namespace[];
  children: ReactNode;
}) {
  const locale = await getLocale();
  const all = getMessages(locale);
  const messages: Partial<AllMessages> = {};
  for (const namespace of namespaces) {
    Object.assign(messages, { [namespace]: all[namespace] });
  }

  return (
    <I18nProvider locale={locale} messages={messages}>
      {children}
    </I18nProvider>
  );
}
