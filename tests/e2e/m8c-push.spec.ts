import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

async function devLoginAsBia(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Bia/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function cleanupBiaPushState(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    return;
  }

  const admin = createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: bia } = await admin
    .from('profiles')
    .select('id')
    .eq('username', 'bia')
    .maybeSingle();

  if (!bia) {
    return;
  }

  await Promise.all([
    admin.from('push_subscriptions').delete().eq('user_id', bia.id),
    admin.from('push_preferences').delete().eq('user_id', bia.id),
  ]);
}

test.describe('M8c Web Push API, SW headers, and /perfil/editar UI', () => {
  test('POST /api/push/dispatch rejects missing or wrong secret with 401 and /sw.js serves proper headers', async ({
    request,
  }) => {
    const missingAuth = await request.post('/api/push/dispatch', {
      data: { notification_id: '00000000-0000-0000-0000-000000000000' },
    });
    expect(missingAuth.status()).toBe(401);

    const wrongAuth = await request.post('/api/push/dispatch', {
      headers: { Authorization: 'Bearer definitely-wrong-secret' },
      data: { notification_id: '00000000-0000-0000-0000-000000000000' },
    });
    expect(wrongAuth.status()).toBe(401);

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()['content-type'] ?? '').toContain('javascript');
    expect(swRes.headers()['cache-control'] ?? '').toContain('no-cache');
    expect(swRes.headers()['service-worker-allowed']).toBe('/');
  });

  test('renders iOS install prompt, unsupported state, and denied permission states', async ({
    browser,
  }) => {
    // 1. iOS non-standalone state
    const iosContext = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    });
    const iosPage = await iosContext.newPage();
    try {
      await devLoginAsBia(iosPage);
      await iosPage.goto('/perfil/editar');
      const section = iosPage.locator('section#notificacoes');
      await expect(section.getByRole('heading', { name: 'Notificações no celular' })).toBeVisible();
      await expect(section.getByTestId('push-device-state')).toHaveAttribute(
        'data-state',
        'ios_install_required',
      );
      await expect(
        section.getByText(/Adicione o Lado B à tela de início pelo botão Compartilhar do Safari/i),
      ).toBeVisible();
    } finally {
      await iosContext.close();
    }

    // 2. Unsupported browser state (no PushManager)
    const unsupportedContext = await browser.newContext();
    const unsupportedPage = await unsupportedContext.newPage();
    await unsupportedPage.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).PushManager;
    });
    try {
      await devLoginAsBia(unsupportedPage);
      await unsupportedPage.goto('/perfil/editar');
      const section = unsupportedPage.locator('section#notificacoes');
      await expect(section.getByTestId('push-device-state')).toHaveAttribute(
        'data-state',
        'unsupported',
      );
      const sectionText = (await section.innerText()).toLowerCase();
      expect(sectionText).not.toContain('vapid');
      expect(sectionText).not.toContain('push');
    } finally {
      await unsupportedContext.close();
    }

    // 3. Permission denied state
    const deniedContext = await browser.newContext();
    const deniedPage = await deniedContext.newPage();
    await deniedPage.addInitScript(() => {
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: {
          permission: 'denied',
          requestPermission: async () => 'denied',
        },
      });
    });
    try {
      await devLoginAsBia(deniedPage);
      await deniedPage.goto('/perfil/editar');
      const section = deniedPage.locator('section#notificacoes');
      await expect(section.getByTestId('push-device-state')).toHaveAttribute(
        'data-state',
        'denied',
      );
      await expect(section.getByText(/Notificações bloqueadas neste navegador/i)).toBeVisible();
    } finally {
      await deniedContext.close();
    }
  });

  test('activates notifications, persists per-kind preferences across reload, and deactivates cleanly', async ({
    browser,
  }) => {
    await cleanupBiaPushState();

    const mockEndpoint = `https://fcm.googleapis.com/fcm/send/e2e-bia-${Date.now()}`;
    const context = await browser.newContext();
    const page = await context.newPage();

    // Mock PushManager + Notification so the real Server Actions persist and remove rows in DB.
    await page.addInitScript((endpoint: string) => {
      let currentSub: {
        endpoint: string;
        toJSON: () => {
          endpoint: string;
          keys: { p256dh: string; auth: string };
        };
        unsubscribe: () => Promise<boolean>;
      } | null = null;

      let currentPermission: NotificationPermission = 'default';

      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: {
          get permission() {
            return currentPermission;
          },
          requestPermission: async () => {
            currentPermission = 'granted';
            return 'granted';
          },
        },
      });

      const fakePushManager = {
        getSubscription: async () => currentSub,
        subscribe: async () => {
          currentSub = {
            endpoint,
            toJSON: () => ({
              endpoint,
              keys: {
                p256dh:
                  'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
                auth: 'tBHItJI5svbpez7KI4CCXg',
              },
            }),
            unsubscribe: async () => {
              currentSub = null;
              return true;
            },
          };
          return currentSub;
        },
      };

      const fakeRegistration = {
        scope: '/',
        pushManager: fakePushManager,
      };

      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: {
          register: async () => fakeRegistration,
          getRegistration: async () => fakeRegistration,
          ready: Promise.resolve(fakeRegistration),
        },
      });
    }, mockEndpoint);

    try {
      await devLoginAsBia(page);
      await page.goto('/perfil/editar');

      const section = page.locator('section#notificacoes');
      await expect(section.getByTestId('push-device-state')).toHaveAttribute(
        'data-state',
        'disabled',
      );
      await expect(section.getByTestId('push-preferences-section')).toHaveCount(0);

      // 1. Activate notifications on this device
      await section.getByRole('button', { name: 'Ativar notificações' }).click();
      await expect(section.getByTestId('push-device-state')).toHaveAttribute(
        'data-state',
        'active',
      );
      await expect(section.getByText('Notificações ativadas neste aparelho.')).toBeVisible();
      await expect(
        section.getByRole('button', { name: 'Enviar notificação de teste' }),
      ).toBeVisible();
      await expect(section.getByRole('button', { name: 'Desativar neste aparelho' })).toBeVisible();

      // 2. Preferences section appears with all 3 groups and 11 switches checked by default
      //    (includes M9 mention kinds: group_album_tag and review_mention)
      const prefs = section.getByTestId('push-preferences-section');
      await expect(prefs).toBeVisible();
      await expect(prefs.getByRole('group', { name: 'Rodadas' })).toBeVisible();
      await expect(prefs.getByRole('group', { name: 'Social' })).toBeVisible();
      await expect(prefs.getByRole('group', { name: 'Resumo semanal' })).toBeVisible();
      await expect(prefs.getByRole('switch')).toHaveCount(11);
      await expect(prefs.getByRole('switch', { name: 'Indicações pra você' })).toBeChecked();
      await expect(prefs.getByRole('switch', { name: 'Menções em reviews' })).toBeChecked();

      const reactionSwitch = prefs.getByRole('switch', { name: 'Reações nas suas notas' });
      const retroSwitch = prefs.getByRole('switch', { name: 'Retrospectiva da semana' });
      await expect(reactionSwitch).toBeChecked();
      await expect(retroSwitch).toBeChecked();

      // 3. Toggle two preferences off and verify persistence after reload
      await reactionSwitch.click();
      await expect(reactionSwitch).not.toBeChecked();
      await expect(prefs.getByText('Preferências de notificação salvas.')).toBeVisible();

      await retroSwitch.click();
      await expect(retroSwitch).not.toBeChecked();
      // Wait for the second save to settle (switches stay disabled while it is pending).
      await expect(retroSwitch).toBeEnabled();
      await expect(prefs.getByText('Preferências de notificação salvas.')).toBeVisible();

      await page.reload();
      const reloadedPrefs = page
        .locator('section#notificacoes')
        .getByTestId('push-preferences-section');
      await expect(reloadedPrefs).toBeVisible();
      await expect(
        reloadedPrefs.getByRole('switch', { name: 'Reações nas suas notas' }),
      ).not.toBeChecked();
      await expect(
        reloadedPrefs.getByRole('switch', { name: 'Retrospectiva da semana' }),
      ).not.toBeChecked();
      await expect(reloadedPrefs.getByRole('switch', { name: 'Rodada fechando' })).toBeChecked();

      // 4. Re-subscribe check on reload: our mock subscription resets on full page reload,
      // so activate again and then deactivate to verify cleanup flow.
      await page
        .locator('section#notificacoes')
        .getByRole('button', { name: 'Ativar notificações' })
        .click();
      await expect(
        page.locator('section#notificacoes').getByTestId('push-device-state'),
      ).toHaveAttribute('data-state', 'active');

      await page
        .locator('section#notificacoes')
        .getByRole('button', { name: 'Desativar neste aparelho' })
        .click();
      await expect(
        page.locator('section#notificacoes').getByTestId('push-device-state'),
      ).toHaveAttribute('data-state', 'disabled');
      await expect(
        page.locator('section#notificacoes').getByText('Notificações desativadas neste aparelho.'),
      ).toBeVisible();
      await expect(
        page.locator('section#notificacoes').getByTestId('push-preferences-section'),
      ).toHaveCount(0);
    } finally {
      await cleanupBiaPushState();
      await context.close();
    }
  });
});
