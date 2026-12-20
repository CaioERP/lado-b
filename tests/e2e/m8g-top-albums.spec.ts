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
    throw new Error('Missing Supabase admin env vars for m8g-top-albums e2e setup.');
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

function topList(page: Page, size: number) {
  return page.getByRole('list', { name: `Top ${size} discos` });
}

async function listAlbumHrefs(page: Page, size: number): Promise<string[]> {
  return topList(page, size)
    .locator('a[href^="/album/"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? ''));
}

test.describe.serial('M8g Last.fm-style Top albums grid (4 / 8 / 10)', () => {
  test('Nina switches Top albums size between 4, 8, and 10, keeps manual pins beyond the size, pins from the album page, and others see her size', async ({
    browser,
    page,
  }) => {
    test.setTimeout(180_000);
    const admin = createServiceClient();

    const { data: nina } = await admin
      .from('profiles')
      .select('id, top_albums_mode, top_albums_size')
      .eq('username', 'nina')
      .single();
    expect(nina).toBeTruthy();
    const ninaId = nina!.id;

    const { data: originalPins } = await admin
      .from('profile_top_albums')
      .select('position, album_id')
      .eq('user_id', ninaId);

    const { data: reviewed } = await admin
      .from('reviews')
      .select('album_id, score, created_at')
      .eq('user_id', ninaId)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false });
    const reviewedAlbumIds = (reviewed ?? []).map((row) => row.album_id);
    expect(reviewedAlbumIds.length).toBeGreaterThanOrEqual(6);

    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();

    try {
      // 1. Automatic mode, size 8: up to 8 tiles, visible to other users without the size control.
      await admin
        .from('profiles')
        .update({ top_albums_mode: 'auto', top_albums_size: 4 })
        .eq('id', ninaId);

      await devLoginAs(page, 'Nina');
      await page.goto('/u/nina');
      const sizeGroup = page.getByRole('group', { name: 'Quantidade de discos no Top' });
      await expect(sizeGroup).toBeVisible();
      await sizeGroup.getByRole('button', { name: 'Mostrar Top 8' }).click();
      await expect(page.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();
      await expect
        .poll(() => topList(page, 8).getByRole('listitem').count())
        .toBe(Math.min(8, reviewedAlbumIds.length));

      await devLoginAs(otherPage, 'Rafa');
      await otherPage.goto('/u/nina');
      await expect(otherPage.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();
      await expect(
        otherPage.getByRole('group', { name: 'Quantidade de discos no Top' }),
      ).toHaveCount(0);

      // 2. Manual mode with all but one reviewed album pinned (up to 7), size 8.
      const pinnedIds = reviewedAlbumIds.slice(0, Math.min(7, reviewedAlbumIds.length - 1));
      const lastAlbumId = reviewedAlbumIds[pinnedIds.length]!;
      await admin.from('profile_top_albums').delete().eq('user_id', ninaId);
      await admin.from('profile_top_albums').insert(
        pinnedIds.map((albumId, index) => ({
          user_id: ninaId,
          album_id: albumId,
          position: index + 1,
        })),
      );
      await admin
        .from('profiles')
        .update({ top_albums_mode: 'manual', top_albums_size: 8 })
        .eq('id', ninaId);

      // Pin one more from the album page ("⋯" menu): the action must use the free slot after position 4.
      await page.goto(`/album/${lastAlbumId}`);
      await page.getByTestId('album-more-actions').click();
      const pinButton = page.getByRole('button', { name: 'Fixar no Top' });
      await expect(pinButton).toBeVisible();
      await pinButton.click();
      await expect(page.getByText('Fixado no seu Top')).toBeVisible();
      await page.getByTestId('album-more-actions').click();
      await expect(
        page.getByRole('button', { name: `No seu Top (#${pinnedIds.length + 1})` }),
      ).toBeVisible();

      const expectedHrefs = [...pinnedIds, lastAlbumId].map((id) => `/album/${id}`);
      await page.goto('/u/nina');
      await expect.poll(() => listAlbumHrefs(page, 8)).toEqual(expectedHrefs);

      // 3. Switch to 4: only the first 4 pins show; the rest stay stored.
      await page
        .getByRole('group', { name: 'Quantidade de discos no Top' })
        .getByRole('button', { name: 'Mostrar Top 4' })
        .click();
      await expect(page.getByRole('heading', { name: 'Top 4', exact: true })).toBeVisible();
      await expect.poll(() => listAlbumHrefs(page, 4)).toEqual(expectedHrefs.slice(0, 4));

      // 4. Back to 8: the same pins come back.
      await page
        .getByRole('group', { name: 'Quantidade de discos no Top' })
        .getByRole('button', { name: 'Mostrar Top 8' })
        .click();
      await expect(page.getByRole('heading', { name: 'Top 8', exact: true })).toBeVisible();
      await expect.poll(() => listAlbumHrefs(page, 8)).toEqual(expectedHrefs);

      // 5. Size 10 is offered and persisted.
      await page
        .getByRole('group', { name: 'Quantidade de discos no Top' })
        .getByRole('button', { name: 'Mostrar Top 10' })
        .click();
      await expect(page.getByRole('heading', { name: 'Top 10', exact: true })).toBeVisible();
      await expect
        .poll(async () => {
          const { data } = await admin
            .from('profiles')
            .select('top_albums_size')
            .eq('id', ninaId)
            .single();
          return data?.top_albums_size;
        })
        .toBe(10);
    } finally {
      await admin.from('profile_top_albums').delete().eq('user_id', ninaId);
      if (originalPins && originalPins.length > 0) {
        await admin
          .from('profile_top_albums')
          .insert(originalPins.map((pin) => ({ ...pin, user_id: ninaId })));
      }
      await admin
        .from('profiles')
        .update({ top_albums_mode: nina!.top_albums_mode, top_albums_size: nina!.top_albums_size })
        .eq('id', ninaId);
      await otherContext.close();
    }
  });
});
