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

function createServiceClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    return null;
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('Buscar rework (unified live search, queue, recents, modes)', () => {
  const admin = createServiceClient();
  let ninaId = '';
  let initialQueueAlbumIds = new Set<string>();

  test.beforeAll(async () => {
    if (!admin) {
      return;
    }
    const { data: nina } = await admin
      .from('profiles')
      .select('id')
      .eq('username', 'nina')
      .maybeSingle();
    if (!nina) {
      return;
    }
    ninaId = nina.id;

    const { data: queueRows } = await admin
      .from('listen_queue')
      .select('album_id')
      .eq('user_id', ninaId);
    initialQueueAlbumIds = new Set((queueRows ?? []).map((row) => row.album_id));
  });

  test.afterAll(async () => {
    if (!admin || !ninaId) {
      return;
    }
    const { data: currentQueue } = await admin
      .from('listen_queue')
      .select('album_id')
      .eq('user_id', ninaId);
    const addedIds = (currentQueue ?? [])
      .map((row) => row.album_id)
      .filter((id) => !initialQueueAlbumIds.has(id));
    if (addedIds.length > 0) {
      await admin.from('listen_queue').delete().eq('user_id', ninaId).in('album_id', addedIds);
    }
  });

  test('typing shows unified results without Enter and + adds to queue with focus on ✓', async ({
    page,
  }) => {
    await devLoginAsNina(page);
    await page.goto('/buscar');

    // Initial state has no filter chips and shows Em alta preview (when available).
    await expect(page.getByRole('navigation', { name: 'Tipo de busca' })).toHaveCount(0);

    const searchInput = page.getByRole('searchbox', {
      name: /buscar disco, artista, música ou pessoa/i,
    });
    await searchInput.fill('Gal Costa');

    // Debounced live search navigates without pressing Enter.
    await expect(page).toHaveURL(/\/buscar\?q=Gal\+Costa/);
    const filterNav = page.getByRole('navigation', { name: 'Tipo de busca' });
    await expect(filterNav).toBeVisible();
    await expect(filterNav.getByRole('link', { name: 'Tudo', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await expect(page.getByRole('list', { name: 'Artistas encontrados' })).toBeVisible();
    const albumsList = page.getByRole('list', { name: 'Resultados da busca de álbuns' });
    await expect(albumsList).toBeVisible();
    await expect(page.getByRole('list', { name: 'Resultados da busca de músicas' })).toBeVisible();

    // Find an album with a + button and add it to the queue.
    const addButton = albumsList.getByRole('button', { name: /^Pôr .* na fila$/ }).first();
    await expect(addButton).toBeVisible();
    const addLabel = (await addButton.getAttribute('aria-label')) ?? '';
    const albumTitle = addLabel.replace(/^Pôr /, '').replace(/ na fila$/, '');

    await addButton.click();

    const inQueueLink = albumsList.getByRole('link', {
      name: new RegExp(`${albumTitle}.*na fila`, 'i'),
    });
    await expect(inQueueLink).toHaveAttribute('href', '/fila');
    await expect(inQueueLink).toBeFocused();

    // Confirm it appears on /fila.
    await page.goto('/fila');
    await expect(page.getByRole('heading', { level: 1, name: 'Fila' })).toBeVisible();
    await expect(page.getByText(albumTitle).first()).toBeVisible();
  });

  test('recent searches record on Enter and result click, promote repeats, delete, and clear on sign out', async ({
    page,
  }) => {
    await devLoginAsNina(page);
    await page.goto('/buscar');
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();

    const searchInput = page.getByRole('searchbox', {
      name: /buscar disco, artista, música ou pessoa/i,
    });

    // 1. Enter records the query.
    await searchInput.fill('clube da esquina');
    await searchInput.press('Enter');
    await expect(page).toHaveURL(/\/buscar\?q=clube\+da\+esquina/);

    await page.goto('/buscar');
    const centerRecents = page.getByTestId('recent-searches-center');
    await expect(centerRecents).toBeVisible();
    await expect(centerRecents.getByRole('link')).toHaveText(['clube da esquina']);

    // 2. Clicking a result records the query.
    await searchInput.fill('gal costa');
    await expect(page).toHaveURL(/\/buscar\?q=gal\+costa/);
    const artistLink = page
      .getByRole('list', { name: 'Artistas encontrados' })
      .getByRole('link', { name: /Gal Costa/i })
      .first();
    await expect(artistLink).toBeVisible();
    await artistLink.click();
    await expect(page).toHaveURL(/\/artista\/\d+$/);

    await page.goto('/buscar');
    await expect(centerRecents.getByRole('link')).toHaveText(['gal costa', 'clube da esquina']);

    // 3. Repeating promotes to the top.
    await searchInput.fill('clube da esquina');
    await searchInput.press('Enter');
    await page.goto('/buscar');
    await expect(centerRecents.getByRole('link')).toHaveText(['clube da esquina', 'gal costa']);

    // 4. Removing one keeps the rest; Limpar clears all.
    await centerRecents.getByRole('button', { name: /Remover busca “gal costa”/i }).click();
    await expect(centerRecents.getByRole('link')).toHaveText(['clube da esquina']);

    await centerRecents.getByRole('button', { name: 'Limpar' }).click();
    await expect(centerRecents).toHaveCount(0);

    // 5. Signing out clears all lado-b:buscas:* keys on /login.
    await searchInput.fill('theo');
    await searchInput.press('Enter');
    await page.goto('/buscar');
    await expect(centerRecents.getByRole('link')).toHaveText(['theo']);

    await page.locator('aside').first().getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);

    const remainingKeys = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((key) => key.startsWith('lado-b:buscas:')),
    );
    expect(remainingKeys).toEqual([]);
  });

  test('nonsense query shows Nada com and @theo prioritizes people only', async ({ page }) => {
    await devLoginAsNina(page);
    await page.goto('/buscar');

    const searchInput = page.getByRole('searchbox', {
      name: /buscar disco, artista, música ou pessoa/i,
    });
    await searchInput.fill('zzxqwv');
    await searchInput.press('Enter');

    await expect(page).toHaveURL(/\/buscar\?q=zzxqwv/);
    await expect(page.getByRole('heading', { name: 'Nada com “zzxqwv”' })).toBeVisible();
    await expect(page.getByText(/Confira a grafia/i)).toBeVisible();
    await expect(page.getByTestId('search-trending-preview')).toBeVisible();

    const closestLink = page.getByRole('link', { name: 'Ver os álbuns mais próximos' });
    if ((await closestLink.count()) > 0) {
      await closestLink.click();
      await expect(page).toHaveURL(/\/buscar\?tipo=albuns&q=zzxqwv/);
      await expect(page.getByText('Nada com “zzxqwv”. O mais próximo:')).toBeVisible();
      await expect(page.getByRole('list', { name: 'Resultados da busca de álbuns' })).toBeVisible();
    }

    await searchInput.fill('@theo');
    await searchInput.press('Enter');

    await expect(page).toHaveURL(/\/buscar\?.*q=%40theo/);
    // When on Tudo, @theo shows only people.
    await page.getByRole('link', { name: 'Tudo', exact: true }).click();
    await expect(page).toHaveURL(/\/buscar\?q=%40theo/);
    const peopleList = page.getByRole('list', { name: 'Resultados da busca de pessoas' });
    await expect(peopleList).toBeVisible();
    await expect(peopleList.getByRole('link', { name: /Theo.*@theo/i })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Resultados da busca de álbuns' })).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Resultados da busca de músicas' })).toHaveCount(0);
  });

  test('browser back restores the search input value', async ({ page }) => {
    await devLoginAsNina(page);
    await page.goto('/buscar?q=gal+costa');

    const searchInput = page.getByRole('searchbox', {
      name: /buscar disco, artista, música ou pessoa/i,
    });
    await expect(searchInput).toHaveValue('gal costa');

    await page.getByRole('link', { name: 'Álbuns', exact: true }).click();
    await expect(page).toHaveURL(/\/buscar\?tipo=albuns&q=gal\+costa/);

    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(searchInput).toBeFocused();
    await expect(searchInput).toHaveValue('');
    await expect(page).toHaveURL(/\/buscar\?tipo=albuns$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/buscar\?q=gal\+costa/);
    await expect(searchInput).toHaveValue('gal costa');
  });

  test('typing and undoing a letter during a slow search keeps results in step with the field', async ({
    page,
  }) => {
    await devLoginAsNina(page);
    await page.goto('/buscar?q=gal+costa');
    const searchInput = page.getByRole('searchbox', {
      name: /buscar disco, artista, música ou pessoa/i,
    });
    await expect(page.getByRole('list', { name: 'Artistas encontrados' })).toBeVisible();

    // Slow down only the search for the extra letter, so it is still pending when it is undone.
    let slowRequests = 0;
    await page.route(/\/buscar\?.*q=gal\+costax/, async (route) => {
      slowRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue().catch(() => {});
    });
    await searchInput.fill('gal costax');
    await expect.poll(() => slowRequests).toBeGreaterThan(0);
    await searchInput.fill('gal costa');
    await page.waitForTimeout(6000);

    await expect(searchInput).toHaveValue('gal costa');
    await expect(page).toHaveURL(/\/buscar\?q=gal\+costa$/);

    // Same while a filter is still loading: typing must keep the chosen filter.
    await page.getByRole('link', { name: 'Músicas', exact: true }).click();
    await searchInput.fill('gal costa baby');
    await expect(page).toHaveURL(/\/buscar\?tipo=musicas&q=gal\+costa\+baby$/);
  });

  test('group mode shows only albums without filters or +, and mobile 375px has no horizontal overflow', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: 'pt-BR',
    });
    const page = await context.newPage();

    try {
      await devLoginAsNina(page);

      // 375px initial state + search results overflow check
      await page.goto('/buscar');
      await expect(page.getByRole('heading', { level: 1, name: 'Buscar' })).toBeVisible();
      let overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      await page.goto('/buscar?q=Gal+Costa');
      await expect(page.getByRole('list', { name: 'Resultados da busca de álbuns' })).toBeVisible();
      overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      // Group mode
      await page.goto('/grupos');
      const domingoHref = await page
        .getByRole('link', { name: /Domingo de Disco/i })
        .first()
        .getAttribute('href');
      const groupId = domingoHref?.split('/').pop();
      expect(groupId).toBeTruthy();

      await page.goto(`/buscar?grupo=${groupId}`);
      await expect(page.getByRole('navigation', { name: 'Tipo de busca' })).toHaveCount(0);
      await expect(page.getByTestId('recent-searches-center')).toHaveCount(0);

      const groupInput = page.getByRole('searchbox', { name: /buscar por álbum ou artista/i });
      await groupInput.fill('Rumours');
      await expect(page).toHaveURL(new RegExp(`/buscar\\?grupo=${groupId}&q=Rumours`));
      const results = page.getByRole('list', { name: 'Resultados da busca de álbuns' });
      await expect(results).toBeVisible();
      await expect(results.getByRole('button', { name: /^Pôr .* na fila$/ })).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
