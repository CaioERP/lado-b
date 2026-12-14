// Lado B Web Push Service Worker (notifications only — no offline caching).

function sanitizePath(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return '/notificacoes';
  }
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/notificacoes';
  }
  return trimmed;
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = parsed;
      }
    } catch {
      try {
        const text = event.data.text();
        if (text) {
          payload = { body: text };
        }
      } catch {
        payload = {};
      }
    }
  }

  const title =
    typeof payload.title === 'string' && payload.title.trim().length > 0
      ? payload.title.trim()
      : 'Lado B';
  const body =
    typeof payload.body === 'string' && payload.body.trim().length > 0
      ? payload.body.trim()
      : 'Você tem uma novidade no Lado B.';
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim().length > 0
      ? payload.tag.trim()
      : undefined;
  const url = sanitizePath(payload.url);

  const options = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag,
    renotify: Boolean(tag),
    data: { url },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetPath = sanitizePath(event.notification?.data?.url);
  const targetUrl = new URL(targetPath, self.location.origin);

  // Defense in depth: never navigate away from same origin.
  if (targetUrl.origin !== self.location.origin) {
    return;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (windowClients) => {
        for (const client of windowClients) {
          if (!client.url || !client.url.startsWith(self.location.origin)) {
            continue;
          }

          try {
            if ('navigate' in client && client.url !== targetUrl.href) {
              await client.navigate(targetUrl.href);
            }
            if ('focus' in client) {
              return await client.focus();
            }
          } catch {
            // Fall through to opening a new window if focusing/navigating fails.
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl.href);
        }
        return undefined;
      }),
  );
});
