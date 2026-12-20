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
    throw new Error('Missing Supabase admin env vars for m8g-top-tracks e2e cleanup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function openTracklist(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /^Faixas/ });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M8g Top 5 songs on profile (auto and manual)', () => {
  test('Nina rates 2 songs, sees them ranked on her profile, pins one to manual Top 5, and visitor sees it publicly', async ({
    browser,
    page,
  }) => {
    await devLoginAsNina(page);

    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    let albumUrl = '';
    let track1Id = '';
    let track2Id = '';

    try {
      // Ensure Nina starts in auto mode for Top 5 songs.
      await page.goto('/u/nina');
      const autoModeBtn = page
        .getByRole('group', { name: 'Modo do Top 5 músicas' })
        .getByRole('button', { name: 'Automático' });
      if ((await autoModeBtn.getAttribute('aria-pressed')) !== 'true') {
        await autoModeBtn.click();
        await expect(autoModeBtn).toHaveAttribute('aria-pressed', 'true');
      }

      // Open Discovery (Daft Punk), a seeded album NOT in an open round.
      await page.goto('/buscar?q=Discovery+Daft+Punk');
      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await resultsList
        .getByRole('link', { name: /Discovery.*Daft Punk/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      albumUrl = page.url();

      await openTracklist(page);
      const rows = page.locator('section:has(h2:has-text("Faixas")) ol li[data-track-id]');
      const row1 = rows.nth(0);
      const row2 = rows.nth(1);
      track1Id = (await row1.getAttribute('data-track-id')) ?? '';
      track2Id = (await row2.getAttribute('data-track-id')) ?? '';
      expect(track1Id).toBeTruthy();
      expect(track2Id).toBeTruthy();

      // Rate track 1 as 8.0 and track 2 as 10.0 so track 2 ranks above track 1 in auto Top 5.
      await row1.getByTestId(`track-rate-trigger-${track1Id}`).click();
      await row1
        .getByTestId(`track-picker-${track1Id}`)
        .getByRole('button', { name: /^Nota 8 para /i })
        .click();
      await expect(row1.getByTestId(`track-rate-trigger-${track1Id}`)).toHaveText('8.0');

      await row2.getByTestId(`track-rate-trigger-${track2Id}`).click();
      await row2
        .getByTestId(`track-picker-${track2Id}`)
        .getByRole('button', { name: /^Nota 10 para /i })
        .click();
      await expect(row2.getByTestId(`track-rate-trigger-${track2Id}`)).toHaveText('10');

      // Ratings update optimistically; wait until both are saved before leaving the page.
      const admin = createServiceClient();
      await expect
        .poll(async () => {
          const { count } = await admin
            .from('track_ratings')
            .select('track_id', { count: 'exact', head: true })
            .in('track_id', [track1Id, track2Id]);
          return count;
        })
        .toBe(2);

      // Check Nina's profile: Top 5 songs lists track 2 (10.0) before track 1 (8.0).
      await page.goto('/u/nina');
      await expect(page.getByRole('heading', { name: 'Top 5 músicas', exact: true })).toBeVisible();
      const autoList = page.getByRole('list', { name: 'Top 5 músicas' });
      await expect(autoList).toBeVisible();
      const autoIds = await autoList
        .locator('li[data-track-id]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-track-id') ?? ''));
      const idx2 = autoIds.indexOf(track2Id);
      const idx1 = autoIds.indexOf(track1Id);
      expect(idx2).toBeGreaterThanOrEqual(0);
      if (idx1 >= 0) {
        expect(idx2).toBeLessThan(idx1);
      }

      // Pin track 1 from the album rating row -> mode switches to manual and profile shows only track 1.
      await page.goto(albumUrl);
      await openTracklist(page);
      const row1Again = page.locator(`li[data-track-id="${track1Id}"]`);
      await row1Again.getByTestId(`track-rate-trigger-${track1Id}`).click();
      const pinBtn = row1Again.getByRole('button', { name: /Fixar .* no Top 5 músicas/i });
      await expect(pinBtn).toBeVisible();
      await pinBtn.click();
      await expect(
        row1Again.getByRole('button', { name: /Remover .* do Top 5 músicas/i }),
      ).toBeVisible();

      await page.goto('/u/nina');
      const manualModeBtn = page
        .getByRole('group', { name: 'Modo do Top 5 músicas' })
        .getByRole('button', { name: 'Escolher' });
      await expect(manualModeBtn).toHaveAttribute('aria-pressed', 'true');
      const manualList = page.getByRole('list', { name: 'Top 5 músicas' });
      await expect(manualList.locator('li[data-track-id]')).toHaveCount(1);
      await expect(manualList.locator(`li[data-track-id="${track1Id}"]`)).toBeVisible();

      // Logged-out visitor sees Nina's Top 5 songs on her public profile.
      await visitorPage.goto('/u/nina');
      await expect(
        visitorPage.getByRole('heading', { name: 'Top 5 músicas', exact: true }),
      ).toBeVisible();
      const visitorList = visitorPage.getByRole('list', { name: 'Top 5 músicas' });
      await expect(visitorList.locator(`li[data-track-id="${track1Id}"]`)).toBeVisible();
    } finally {
      // Restore through the service client: UI clicks here race with navigation.
      const admin = createServiceClient();
      const { data: ninaProfile } = await admin
        .from('profiles')
        .select('id')
        .eq('username', 'nina')
        .single();
      if (ninaProfile) {
        const trackIds = [track1Id, track2Id].filter((id): id is string => Boolean(id));
        await admin.from('profile_top_tracks').delete().eq('user_id', ninaProfile.id);
        if (trackIds.length > 0) {
          await admin
            .from('track_ratings')
            .delete()
            .eq('user_id', ninaProfile.id)
            .in('track_id', trackIds);
        }
        await admin.from('profiles').update({ top_tracks_mode: 'auto' }).eq('id', ninaProfile.id);
      }

      await visitorContext.close();
    }
  });
});
