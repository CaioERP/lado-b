import 'server-only';

import { headers } from 'next/headers';
import { cache } from 'react';
import { isPhoneUserAgent } from './device';

/**
 * Returns true when the incoming request's User-Agent is a handheld phone.
 * Memoized per request so the app layout and `@rail` routes share one lookup.
 */
export const isPhoneRequest = cache(async (): Promise<boolean> => {
  const headerStore = await headers();
  return isPhoneUserAgent(headerStore.get('user-agent'));
});
