'use client';

import { useEffect } from 'react';

/**
 * Keeps the Lado B Web Push service worker up to date on authenticated pages, without ever
 * prompting for notification permission.
 *
 * The worker only exists for push, so it is (re)registered only for people who already allowed
 * notifications (the settings section registers it when they turn them on), and only after the
 * page finished loading, so installing it never races the first navigation.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    function registerWorker() {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
        return;
      }
      navigator.serviceWorker
        .register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        })
        .catch(() => {
          // Silently ignore registration errors (e.g., restricted browsing contexts).
        });
    }

    let timeoutId: number | null = null;
    function scheduleRegistration() {
      timeoutId = window.setTimeout(registerWorker, 1500);
    }
    if (document.readyState === 'complete') {
      scheduleRegistration();
    } else {
      window.addEventListener('load', scheduleRegistration, { once: true });
    }

    return () => {
      window.removeEventListener('load', scheduleRegistration);
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return null;
}
