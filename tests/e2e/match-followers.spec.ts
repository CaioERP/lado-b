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
    throw new Error('Missing Supabase admin env vars for match-followers e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAs(page: Page, userName: 'Nina' | 'Theo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('Match & Seguidores rework', () => {
  test('Match shows highlight before "Vocês concordam", right rail at 1440px, and + Fila -> "Na fila" with cleanup', async ({
    browser,
  }) => {
    const admin = createServiceClient();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    let ninaId: string | null = null;
    let discoveryAlbumId: string | null = null;
    let insertedQueueRow = false;

    try {
      const [{ data: nina }, { data: discovery }] = await Promise.all([
        admin.from('profiles').select('id').eq('username', 'nina').single(),
        admin.from('albums').select('id').eq('title', 'Discovery').limit(1).maybeSingle(),
      ]);
      ninaId = nina?.id ?? null;
      discoveryAlbumId = discovery?.id ?? null;
      expect(ninaId).toBeTruthy();
      expect(discoveryAlbumId).toBeTruthy();

      // Ensure Discovery starts unqueued for Nina so "+ Fila" appears deterministically.
      const { data: existingQueue } = await admin
        .from('listen_queue')
        .select('album_id')
        .eq('user_id', ninaId!)
        .eq('album_id', discoveryAlbumId!)
        .maybeSingle();
      if (existingQueue) {
        await admin
          .from('listen_queue')
          .delete()
          .eq('user_id', ninaId!)
          .eq('album_id', discoveryAlbumId!);
      }

      await devLoginAs(page, 'Nina');
      await page.goto('/match/rafa');
      await expect(page).toHaveURL(/\/match\/rafa$/);

      // Highlight ("A maior briga") renders above "Vocês concordam"
      const highlightHeading = page.getByRole('heading', { name: 'A maior briga' });
      const agreeHeading = page.getByRole('heading', { name: 'Vocês concordam' });
      await expect(highlightHeading).toBeVisible();
      await expect(agreeHeading).toBeVisible();

      const highlightBox = await highlightHeading.boundingBox();
      const agreeBox = await agreeHeading.boundingBox();
      expect(highlightBox).toBeTruthy();
      expect(agreeBox).toBeTruthy();
      expect(highlightBox!.y).toBeLessThan(agreeBox!.y);

      // Desktop 1440px right rail hosts suggestions & genres; center copies stay hidden
      const rail = page.getByTestId('match-rail');
      await expect(rail).toBeVisible();
      await expect(rail.getByRole('heading', { name: /Rafa .* você não avaliou/i })).toBeVisible();
      await expect(rail.getByRole('heading', { name: 'Gêneros' })).toBeVisible();
      // Genre tags are not links
      await expect(rail.locator('#match-genres-heading-rail ~ div a')).toHaveCount(0);
      await expect(page.locator('#match-suggestions-heading-main')).toBeHidden();
      await expect(page.locator('#match-genres-heading-main')).toBeHidden();

      // + Fila turns into "Na fila" linking to /fila
      const queueBtn = rail.getByRole('button', { name: /\+ Fila: Discovery/i });
      await expect(queueBtn).toBeVisible();
      await queueBtn.click();
      insertedQueueRow = true;

      const inQueueLink = rail.getByRole('link', { name: 'Na fila', exact: true });
      await expect(inQueueLink).toBeVisible();
      await expect(inQueueLink).toHaveAttribute('href', '/fila');
      await expect(inQueueLink).toBeFocused();

      // Persists across reload
      await page.reload();
      await expect(
        page.getByTestId('match-rail').getByRole('link', { name: 'Na fila', exact: true }),
      ).toBeVisible();
    } finally {
      if (insertedQueueRow && ninaId && discoveryAlbumId) {
        await admin
          .from('listen_queue')
          .delete()
          .eq('user_id', ninaId)
          .eq('album_id', discoveryAlbumId);
      }
      await context.close();
    }
  });

  test('Match and Seguidores have no horizontal overflow at 375px and center suggestions/genres appear below xl', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Nina');

      for (const route of ['/match/rafa', '/u/nina/seguidores', '/u/nina/seguindo']) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();

        if (route === '/match/rafa') {
          await expect(page.getByTestId('match-rail')).toBeHidden();
          await expect(page.locator('#match-suggestions-heading-main')).toBeVisible();
          await expect(page.locator('#match-genres-heading-main')).toBeVisible();
        }

        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflowPx, `Horizontal overflow on ${route} at 375px`).toBeLessThanOrEqual(1);
      }
    } finally {
      await context.close();
    }
  });

  test('Followers/Following tabs, match link opening comparison, "Seguir de volta" and undo in Seguindo', async ({
    browser,
  }) => {
    const admin = createServiceClient();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    let theoId: string | null = null;
    let rafaId: string | null = null;
    let theoOriginallyFollowedRafa = false;

    try {
      const { data: profiles } = await admin
        .from('profiles')
        .select('id, username')
        .in('username', ['theo', 'rafa']);
      theoId = profiles?.find((p) => p.username === 'theo')?.id ?? null;
      rafaId = profiles?.find((p) => p.username === 'rafa')?.id ?? null;
      expect(theoId).toBeTruthy();
      expect(rafaId).toBeTruthy();

      const { data: existingFollow } = await admin
        .from('follows')
        .select('follower_id')
        .eq('follower_id', theoId!)
        .eq('followee_id', rafaId!)
        .maybeSingle();
      theoOriginallyFollowedRafa = Boolean(existingFollow);

      if (theoOriginallyFollowedRafa) {
        await admin.from('follows').delete().eq('follower_id', theoId!).eq('followee_id', rafaId!);
      }

      await devLoginAs(page, 'Theo');
      await page.goto('/u/theo/seguidores');

      // Header & tabs
      await expect(page.getByRole('heading', { name: 'Theo', exact: true })).toBeVisible();
      const tabsNav = page.getByRole('navigation', { name: 'Seguidores e seguindo' });
      const followersTab = tabsNav.getByRole('link', { name: /seguidor/i });
      const followingTab = tabsNav.getByRole('link', { name: /seguindo/i });
      await expect(followersTab).toHaveAttribute('aria-current', 'page');

      // Rafa follows Theo, and Theo does not follow Rafa -> shows "Seguir de volta Rafa"
      const followBackBtn = page.getByRole('button', { name: 'Seguir de volta Rafa' });
      await expect(followBackBtn).toBeVisible();

      // Match number link opens comparison (/match/nina)
      const ninaMatchLink = page.getByRole('link', { name: /\d+% de match com Nina/i });
      await expect(ninaMatchLink).toBeVisible();
      await expect(ninaMatchLink).toHaveAttribute('href', '/match/nina');

      // Click "Seguir de volta Rafa" -> becomes "Seguindo Rafa"
      await followBackBtn.click();
      await expect(page.getByRole('button', { name: 'Seguindo Rafa' })).toBeVisible();

      // Switch to Seguindo tab -> Rafa is listed; unfollow keeps Rafa visible with "Seguir Rafa" to undo
      await followingTab.click();
      await expect(page).toHaveURL(/\/u\/theo\/seguindo$/);
      await expect(followingTab).toHaveAttribute('aria-current', 'page');

      const unfollowRafaBtn = page.getByRole('button', { name: 'Seguindo Rafa' });
      await expect(unfollowRafaBtn).toBeVisible();
      await unfollowRafaBtn.click();
      await page.getByRole('button', { name: 'Deixar de seguir', exact: true }).click();

      // Rafa stays in the list with "Seguir Rafa" until leaving the page
      const followAgainBtn = page.getByRole('button', { name: 'Seguir Rafa' });
      await expect(followAgainBtn).toBeVisible();
      await expect(
        page.getByRole('list', { name: /Perfis que Theo segue/i }).getByRole('link', {
          name: 'Rafa',
          exact: true,
        }),
      ).toBeVisible();

      // Click match link from the list to confirm navigation to /match/nina
      await page.getByRole('link', { name: /\d+% de match com Nina/i }).click();
      await expect(page).toHaveURL(/\/match\/nina$/);
      await expect(page.getByRole('heading', { name: 'Você e Nina' })).toBeVisible();
    } finally {
      if (theoId && rafaId) {
        if (theoOriginallyFollowedRafa) {
          await admin
            .from('follows')
            .upsert(
              { follower_id: theoId, followee_id: rafaId },
              { onConflict: 'follower_id,followee_id', ignoreDuplicates: true },
            );
        } else {
          await admin.from('follows').delete().eq('follower_id', theoId).eq('followee_id', rafaId);
        }
      }
      await context.close();
    }
  });

  test('visitor without account sees followers list with @username and without match or follow buttons', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    try {
      await page.goto('/u/nina/seguidores');
      await expect(page.getByRole('heading', { name: 'Nina', exact: true })).toBeVisible();

      const list = page.getByRole('list', { name: /Seguidores de Nina/i });
      await expect(list).toBeVisible();
      await expect(list.getByText('@rafa')).toBeVisible();
      await expect(list.getByRole('link', { name: /% de match/i })).toHaveCount(0);
      await expect(list.getByRole('button')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
