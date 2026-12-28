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
    throw new Error('Missing Supabase admin env vars for trending e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function deleteOwnReviewIfPresent(page: Page): Promise<void> {
  const headerScore = page.getByTestId('album-header-score');
  const editBtn = headerScore.getByRole('button', { name: 'Editar', exact: true });
  const rateBtn = headerScore.getByRole('button', { name: 'Avaliar', exact: true });
  await expect(editBtn.or(rateBtn)).toBeVisible();
  if (await editBtn.isVisible()) {
    await editBtn.click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
    await dialog
      .getByTestId('rating-delete-confirm')
      .getByRole('button', { name: 'Apagar avaliação', exact: true })
      .click();
    await expect(rateBtn).toBeVisible({ timeout: 10_000 });
  }
}

test.describe.serial('Em alta — weekly trending albums & reviewers', () => {
  test('renders new heading, featured #1, + Fila round-trip, and Quem mais avaliou in right rail (1280px) and bottom (390px)', async ({
    browser,
    page,
  }) => {
    const admin = createServiceClient();
    const leoContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const leoPage = await leoContext.newPage();

    let albumUrl: string | null = null;
    let reviewPublished = false;
    let leoId: string | null = null;
    let ninaId: string | null = null;
    let leoOriginallyFollowedNina = false;
    let followStateAdjusted = false;

    try {
      const { data: profiles } = await admin
        .from('profiles')
        .select('id, username')
        .in('username', ['nina', 'leo']);
      ninaId = profiles?.find((p) => p.username === 'nina')?.id ?? null;
      leoId = profiles?.find((p) => p.username === 'leo')?.id ?? null;
      expect(ninaId).toBeTruthy();
      expect(leoId).toBeTruthy();

      const { data: existingFollow } = await admin
        .from('follows')
        .select('follower_id')
        .eq('follower_id', leoId!)
        .eq('followee_id', ninaId!)
        .maybeSingle();
      leoOriginallyFollowedNina = Boolean(existingFollow);

      if (leoOriginallyFollowedNina) {
        await admin.from('follows').delete().eq('follower_id', leoId!).eq('followee_id', ninaId!);
        followStateAdjusted = true;
      }

      // Pick a catalog album unreviewed and unqueued by both Nina and Léo (and not in an open round)
      // so Nina's rating surfaces on /em-alta and Léo sees "+ Fila" on it.
      const [ninaReviewsRes, leoReviewsRes, leoQueueRes, openRoundsRes, catalogAlbumsRes] =
        await Promise.all([
          admin.from('reviews').select('album_id').eq('user_id', ninaId!),
          admin.from('reviews').select('album_id').eq('user_id', leoId!),
          admin.from('listen_queue').select('album_id').eq('user_id', leoId!),
          admin
            .from('rounds')
            .select('album_id')
            .not('album_id', 'is', null)
            .gt('closes_at', new Date().toISOString()),
          admin
            .from('albums')
            .select('id, title, artist')
            .order('created_at', { ascending: true })
            .limit(80),
        ]);

      const blockedAlbumIds = new Set<string>([
        ...(ninaReviewsRes.data ?? []).map((r) => r.album_id),
        ...(leoReviewsRes.data ?? []).map((r) => r.album_id),
        ...(leoQueueRes.data ?? []).map((q) => q.album_id),
        ...(openRoundsRes.data ?? [])
          .map((r) => r.album_id)
          .filter((id): id is string => typeof id === 'string'),
      ]);

      const targetAlbum = (catalogAlbumsRes.data ?? []).find((a) => !blockedAlbumIds.has(a.id));
      expect(targetAlbum).toBeTruthy();

      // Nina rates the chosen album.
      await devLoginAs(page, 'Nina');
      albumUrl = `${new URL(page.url()).origin}/album/${targetAlbum!.id}`;
      await page.goto(albumUrl);
      await expect(page.getByRole('heading', { level: 1, name: targetAlbum!.title })).toBeVisible();

      await deleteOwnReviewIfPresent(page);

      await page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Avaliar', exact: true })
        .click();
      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();

      const scoreGroup = ratingDialog.getByRole('radiogroup', { name: 'Nota de 0 a 10' });
      await scoreGroup.getByRole('radio', { name: 'Nota 9', exact: true }).click();

      const reviewBody = `Clássico absoluto do início ao fim, cada faixa brilha (e2e-trending ${Date.now()}).`;
      await ratingDialog.getByLabel('Comentário').fill(reviewBody);

      const publishBtn = ratingDialog.getByRole('button', { name: 'Publicar nota' });
      await expect(publishBtn).toBeEnabled();
      await publishBtn.click();
      reviewPublished = true;
      await expect(ratingDialog).toBeHidden();
      await expect(page.getByTestId('album-rating-notice')).toContainText('Nota publicada');

      // Léo opens /em-alta at 1280px.
      await devLoginAs(leoPage, 'Léo');
      await leoPage.goto('/em-alta');
      await expect(
        leoPage.getByRole('heading', { level: 1, name: 'Em alta na semana' }),
      ).toBeVisible();

      // First place is an <article> with a level-2 heading.
      const firstAlbum = leoPage.locator('article[data-testid="trending-album-row"]');
      await expect(firstAlbum).toBeVisible();
      await expect(firstAlbum.getByRole('heading', { level: 2 })).toBeVisible();

      // Target album appears on /em-alta with a link to its page.
      const targetEntry = leoPage.locator('[data-testid="trending-album-row"]', {
        hasText: targetAlbum!.title,
      });
      await expect(targetEntry).toBeVisible();
      await expect(
        targetEntry.getByRole('link', { name: targetAlbum!.title }).first(),
      ).toHaveAttribute('href', `/album/${targetAlbum!.id}`);

      // 1280px (xl): "Quem mais avaliou" appears in the right rail, hidden in the center column.
      const railPeople = leoPage.getByTestId('trending-people-rail');
      const pagePeople = leoPage.getByTestId('trending-people-page');
      await expect(railPeople).toBeVisible();
      await expect(pagePeople).toBeHidden();
      await expect(railPeople.getByRole('heading', { name: 'Quem mais avaliou' })).toBeVisible();
      const ninaRailItem = railPeople.getByRole('listitem').filter({ hasText: /Nina/i });
      await expect(ninaRailItem).toBeVisible();
      await expect(ninaRailItem.getByRole('button', { name: /^Seguir Nina$/ })).toBeVisible();

      // "+ Fila" on an unrated row in positions 2+ turns into "Na fila", persists to /fila, and reverts when removed.
      const orderedList = leoPage.getByRole('list', { name: 'Discos em alta na semana' });
      const rowWithAddQueue = orderedList
        .locator('li[data-testid="trending-album-row"]')
        .filter({ has: leoPage.getByRole('button', { name: /\+ Fila/ }) })
        .first();
      await expect(rowWithAddQueue).toBeVisible();

      const targetAlbumHref = await rowWithAddQueue.getByRole('link').first().getAttribute('href');
      expect(targetAlbumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
      const targetAlbumId = targetAlbumHref!.split('/').pop()!;

      const stableTargetRow = orderedList
        .locator('li[data-testid="trending-album-row"]')
        .filter({ has: leoPage.locator(`a[href="${targetAlbumHref}"]`) });

      await stableTargetRow.getByRole('button', { name: /\+ Fila/ }).click();
      const inQueueLink = stableTargetRow.getByRole('link', { name: 'Na fila' });
      await expect(inQueueLink).toBeVisible();
      await expect(inQueueLink).toHaveAttribute('href', '/fila');

      // Remove from /fila and verify /em-alta reverts to "+ Fila".
      await inQueueLink.click();
      await expect(leoPage).toHaveURL(/\/fila$/);
      const queueItemButton = leoPage.locator(`button[data-album-id="${targetAlbumId}"]`);
      await expect(queueItemButton).toBeVisible();
      await queueItemButton.click();
      const sheet = leoPage.locator('dialog[open]');
      await expect(sheet).toBeVisible();
      await sheet.getByRole('button', { name: 'Tirar da fila' }).click();
      await expect(sheet).toBeHidden();
      await expect(leoPage.locator(`button[data-album-id="${targetAlbumId}"]`)).toHaveCount(0);

      await leoPage.goto('/em-alta');
      const revertedRow = leoPage
        .getByRole('list', { name: 'Discos em alta na semana' })
        .locator('li[data-testid="trending-album-row"]')
        .filter({ has: leoPage.locator(`a[href="${targetAlbumHref}"]`) });
      await expect(revertedRow.getByRole('button', { name: /\+ Fila/ })).toBeVisible();

      // Sort toggle sets aria-current and updates the URL.
      const sortNav = leoPage.getByRole('navigation', { name: 'Ordenar discos em alta' });
      const mostReviewedLink = sortNav.getByRole('link', { name: 'Mais avaliados' });
      const topScoreLink = sortNav.getByRole('link', { name: 'Melhor nota' });

      await expect(mostReviewedLink).toHaveAttribute('aria-current', 'page');
      await expect(topScoreLink).not.toHaveAttribute('aria-current', 'page');

      await topScoreLink.click();
      await expect(leoPage).toHaveURL(/\/em-alta\?ordem=nota$/);
      await expect(topScoreLink).toHaveAttribute('aria-current', 'page');

      await mostReviewedLink.click();
      await expect(leoPage).toHaveURL(/\/em-alta$/);

      // Mobile 390px: "Quem mais avaliou" appears at the bottom of the page and the right rail is hidden.
      await leoPage.setViewportSize({ width: 390, height: 844 });
      await expect(railPeople).toBeHidden();
      await expect(pagePeople).toBeVisible();
      await expect(pagePeople.getByRole('heading', { name: 'Quem mais avaliou' })).toBeVisible();
      const ninaMobileRow = pagePeople.getByRole('listitem').filter({ hasText: /Nina/i });
      await expect(ninaMobileRow).toBeVisible();
      await expect(ninaMobileRow.getByRole('button', { name: /^Seguir Nina$/ })).toBeVisible();

      // Desktop (1280px): Início shows home rail, /grupos has no trending-rail, and /em-alta is reached from Início → Descobrir.
      await leoPage.setViewportSize({ width: 1280, height: 800 });
      await leoPage.goto('/');
      await expect(leoPage.getByTestId('home-rail')).toBeVisible();
      await expect(leoPage.getByTestId('trending-rail')).toHaveCount(0);

      await leoPage.goto('/grupos');
      await expect(leoPage.getByTestId('trending-rail')).toHaveCount(0);

      await leoPage.goto('/');
      await leoPage
        .getByRole('navigation', { name: 'Seções do início' })
        .getByRole('link', { name: 'Descobrir' })
        .click();
      await expect(leoPage).toHaveURL(/\/\?aba=descobrir$/);
      const trendingSection = leoPage.getByRole('region', { name: 'Em alta na semana' });
      await expect(trendingSection).toBeVisible();
      const seeAllLink = trendingSection.getByRole('link', { name: 'Ver tudo' });
      await expect(seeAllLink).toHaveAttribute('href', '/em-alta');
      await seeAllLink.click();
      await expect(leoPage).toHaveURL(/\/em-alta$/);
      await expect(
        leoPage.getByRole('heading', { level: 1, name: 'Em alta na semana' }),
      ).toBeVisible();
      await expect(leoPage.getByTestId('trending-rail')).toHaveCount(0);
    } finally {
      await leoContext.close().catch(() => undefined);
      if (followStateAdjusted && leoId && ninaId) {
        if (leoOriginallyFollowedNina) {
          await admin
            .from('follows')
            .upsert(
              { follower_id: leoId, followee_id: ninaId },
              { onConflict: 'follower_id,followee_id' },
            );
        } else {
          await admin.from('follows').delete().eq('follower_id', leoId).eq('followee_id', ninaId);
        }
      }
      if (reviewPublished && albumUrl) {
        try {
          await page.goto(albumUrl);
          await deleteOwnReviewIfPresent(page);
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });

  test('open blind-round album reviews are hidden on /em-alta for a member who has not rated', async ({
    browser,
    page,
  }) => {
    const leoContext = await browser.newContext();
    const leoPage = await leoContext.newPage();

    try {
      await devLoginAs(page, 'Nina');
      await page.goto('/em-alta');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Em alta na semana' }),
      ).toBeVisible();

      const ninaSeesRound5Album = await page
        .locator('[data-testid="trending-album-row"]', { hasText: /Acabou Chorare/i })
        .waitFor({ state: 'visible', timeout: 5000 })
        .then(() => true)
        .catch(() => false);

      test.skip(
        !ninaSeesRound5Album,
        'Seeded open Round 5 (Acabou Chorare) reviews are outside the rolling 7-day window',
      );

      await devLoginAs(leoPage, 'Léo');
      const round5StillOpen = await leoPage
        .getByTestId('home-rail-rounds')
        .getByTestId('home-round-row')
        .filter({ hasText: /Acabou Chorare/i })
        .waitFor({ state: 'visible', timeout: 5000 })
        .then(() => true)
        .catch(() => false);
      test.skip(!round5StillOpen, 'Seeded Round 5 (Acabou Chorare) is no longer open');

      await leoPage.goto('/em-alta');
      await expect(
        leoPage.getByRole('heading', { level: 1, name: 'Em alta na semana' }),
      ).toBeVisible();
      await expect(
        leoPage.locator('[data-testid="trending-album-row"]', { hasText: /Acabou Chorare/i }),
      ).toHaveCount(0);
    } finally {
      await leoContext.close().catch(() => undefined);
    }
  });

  test('renders without horizontal overflow across 360, 768, 1280 and 1440px in pt-BR and English', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Léo');

      for (const locale of ['pt-BR', 'en'] as const) {
        await context.addCookies([
          {
            name: 'NEXT_LOCALE',
            value: locale,
            url: baseURL ?? 'http://127.0.0.1:3100',
          },
        ]);

        for (const width of [360, 768, 1280, 1440]) {
          await page.setViewportSize({ width, height: 844 });

          await page.goto('/em-alta');
          await expect(
            page.getByRole('heading', {
              level: 1,
              name: locale === 'en' ? 'Trending this week' : 'Em alta na semana',
            }),
          ).toBeVisible();
          const emAltaOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(emAltaOverflow, `/em-alta overflow (${locale} ${width}px)`).toBeLessThanOrEqual(1);
        }
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  });
});
