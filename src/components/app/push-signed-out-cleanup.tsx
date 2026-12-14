'use client';

import { useEffect } from 'react';

/**
 * Rendered only on /login, which signed-in users never see (the proxy redirects them away).
 * Whoever reaches it is signed out, so this browser must stop receiving the previous account's
 * notifications: unsubscribing invalidates the endpoint at the push service, the next dispatch
 * gets a 410, and the server drops the row.
 */
export function PushSignedOutCleanup() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      return;
    }
    void (async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration('/');
        const subscription = await registration?.pushManager?.getSubscription();
        await subscription?.unsubscribe();
      } catch {
        // Best effort: an unreachable push service must not affect the login page.
      }
    })();
  }, []);

  return null;
}
