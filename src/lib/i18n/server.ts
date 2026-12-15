import 'server-only';

import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { LOCALE_COOKIE_NAME, resolveLocale, type Locale } from './config';
import type { Translator } from './format';
import {
  getMessages,
  getTranslator,
  type AllMessages,
  type Messages,
  type Namespace,
} from './messages';

/**
 * Resolves the active locale for the current server request (memoized per request).
 * Priority: `NEXT_LOCALE` cookie -> `Accept-Language` header -> `'pt-BR'`.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return resolveLocale({
    cookie: cookieStore.get(LOCALE_COOKIE_NAME)?.value,
    acceptLanguage: headerStore.get('accept-language'),
  });
});

export async function getRequestMessages(): Promise<{ locale: Locale; messages: AllMessages }> {
  const locale = await getLocale();
  return {
    locale,
    messages: getMessages(locale),
  };
}

export async function getTranslations<N extends Namespace>(
  namespace: N,
): Promise<Translator<Messages<N>>> {
  const locale = await getLocale();
  return getTranslator(locale, namespace);
}
