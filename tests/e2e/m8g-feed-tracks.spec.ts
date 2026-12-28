import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Missing Supabase admin env vars for m8g-feed-tracks e2e cleanup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAs(page: Page, displayName: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M8g song ratings in home feed', () => {
  test('Theo rates two songs of an album and Nina sees one grouped line with "2 faixas" on her home feed', async ({
    browser,
    page,
  }) => {
    const ninaContext = await browser.newContext();
    const ninaPage = await ninaContext.newPage();

    let track1Id = '';
    let track2Id = '';

    try {
      await devLoginAs(page, 'Theo');

      // Navigate to Discovery (Daft Punk), a seeded album NOT in an open round.
      await page.goto('/buscar?q=Discovery+Daft+Punk');
      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await resultsList
        .getByRole('link', { name: /Discovery.*Daft Punk/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);

      const tracksSection = page.getByTestId('album-tracks-rail-section');
      await expect(tracksSection).toBeVisible();
      const rows = tracksSection.locator('ol li[data-track-id]');
      const row1 = rows.nth(0);
      const row2 = rows.nth(1);
      track1Id = (await row1.getAttribute('data-track-id')) ?? '';
      track2Id = (await row2.getAttribute('data-track-id')) ?? '';
      expect(track1Id).toBeTruthy();
      expect(track2Id).toBeTruthy();

      // Theo rates 2 tracks on Discovery.
      await row1.getByTestId(`track-rate-trigger-${track1Id}`).click();
      await row1
        .getByTestId(`track-picker-${track1Id}`)
        .getByRole('button', { name: /^Nota 9 para /i })
        .click();
      await expect(row1.getByTestId(`track-rate-trigger-${track1Id}`)).toHaveText('9.0');

      await row2.getByTestId(`track-rate-trigger-${track2Id}`).click();
      await row2
        .getByTestId(`track-picker-${track2Id}`)
        .getByRole('button', { name: /^Nota 8 para /i })
        .click();
      await expect(row2.getByTestId(`track-rate-trigger-${track2Id}`)).toHaveText('8.0');

      // Nina opens home feed and sees ONE grouped entry for Discovery with Theo's "2 faixas" inside details.
      await devLoginAs(ninaPage, 'Nina');
      await ninaPage.goto('/');

      const feedList = ninaPage.getByRole('list', { name: /^Avaliações/i });
      const discoveryGroups = feedList.locator('> li[data-testid="feed-group-item"]', {
        hasText: /Discovery/i,
      });
      await expect(discoveryGroups).toHaveCount(1);
      await expect(
        feedList.locator('> li[data-testid="feed-tracks-item"]', { hasText: /Discovery/i }),
      ).toHaveCount(0);

      const discoveryGroup = discoveryGroups.first();
      await discoveryGroup.locator('summary').click();
      const theoDetailRow = discoveryGroup
        .locator('details ul > li')
        .filter({ hasText: /Theo/i })
        .filter({ hasText: /2 faixas/i });
      await expect(theoDetailRow).toHaveCount(1);
      await expect(theoDetailRow.first()).toContainText('9.0');
    } finally {
      // Restore through the service client: UI clicks here race with navigation.
      const admin = createServiceClient();
      const trackIds = [track1Id, track2Id].filter((id): id is string => Boolean(id));
      const { data: theo } = await admin
        .from('profiles')
        .select('id')
        .eq('username', 'theo')
        .single();
      if (theo && trackIds.length > 0) {
        await admin.from('track_ratings').delete().eq('user_id', theo.id).in('track_id', trackIds);
      }

      await ninaContext.close();
    }
  });
});
