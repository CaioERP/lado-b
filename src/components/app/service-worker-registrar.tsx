'use client';

import { useEffect } from 'react';

const SIGNOUT_ACTION_PATH = '/auth/signout';
const UNSUBSCRIBE_TIMEOUT_MS = 1500;

async function unsubscribeThisDevice(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager?.getSubscription();
  // Unsubscribing invalidates the endpoint at the push service; the next dispatch gets a 410
  // and the server drops the row, so the next person using this browser never sees our pushes.
  await subscription?.unsubscribe();
}

/**
 * Registers the Lado B Web Push service worker on authenticated pages without prompting
 * for notification permission, and unsubscribes this device from push on "Sair".
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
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

    function handleSubmit(event: SubmitEvent) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || form.dataset.pushCleared === 'true') {
        return;
      }
      let actionPath: string;
      try {
        actionPath = new URL(form.action, window.location.href).pathname;
      } catch {
        return;
      }
      if (actionPath !== SIGNOUT_ACTION_PATH) {
        return;
      }

      event.preventDefault();
      form.dataset.pushCleared = 'true';
      const timeout = new Promise<void>((resolve) => setTimeout(resolve, UNSUBSCRIBE_TIMEOUT_MS));
      void Promise.race([unsubscribeThisDevice().catch(() => undefined), timeout]).finally(() => {
        form.submit();
      });
    }

    document.addEventListener('submit', handleSubmit, true);
    return () => document.removeEventListener('submit', handleSubmit, true);
  }, []);

  return null;
}
