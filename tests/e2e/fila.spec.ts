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
    throw new Error('Missing Supabase admin env vars for the fila e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAsVoce(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Você/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

// Seeded catalog albums that Você has not rated and that no other spec relies on in a queue.
const SHORT_RECOMMENDED = 'Construção'; // 31 min, recommended by Theo
const SHORT_PLAIN = 'Rumours'; // 40 min
const LONG_RECOMMENDED = 'Kind Of Blue'; // 46 min, recommended by Nina
const TO_REMOVE = 'To Pimp A Butterfly';
const TO_RATE = 'Mr. Morale & The Big Steppers';

test.describe.serial('Fila: estante de capas', () => {
  const admin = createServiceClient();
  let voceId = '';
  const albumIds = new Map<string, string>();

  function albumId(title: string): string {
    const id = albumIds.get(title);
    if (!id) throw new Error(`Album ${title} not found in the dev catalog.`);
    return id;
  }

  async function cleanup(): Promise<void> {
    const ids = [...albumIds.values()];
    if (!voceId || ids.length === 0) return;
    const { error: queueError } = await admin
      .from('listen_queue')
      .delete()
      .eq('user_id', voceId)
      .in('album_id', ids);
    if (queueError) throw queueError;
    const { error: reviewError } = await admin
      .from('reviews')
      .delete()
      .eq('user_id', voceId)
      .eq('album_id', albumId(TO_RATE));
    if (reviewError) throw reviewError;
  }

  test.beforeAll(async () => {
    const { data: voce, error: voceError } = await admin
      .from('profiles')
      .select('id')
      .eq('username', 'voce')
      .single();
    if (voceError) throw voceError;
    voceId = voce.id;

    const { data: people, error: peopleError } = await admin
      .from('profiles')
      .select('id, username')
      .in('username', ['theo', 'nina']);
    if (peopleError) throw peopleError;
    const personId = (username: string) => people.find((p) => p.username === username)?.id ?? null;

    const titles = [SHORT_RECOMMENDED, SHORT_PLAIN, LONG_RECOMMENDED, TO_REMOVE, TO_RATE];
    const { data: albums, error: albumsError } = await admin
      .from('albums')
      .select('id, title')
      .in('title', titles);
    if (albumsError) throw albumsError;
    for (const album of albums) albumIds.set(album.title, album.id);

    await cleanup();

    const { error: seedError } = await admin.from('listen_queue').insert([
      {
        user_id: voceId,
        album_id: albumId(SHORT_RECOMMENDED),
        recommended_by: personId('theo'),
      },
      { user_id: voceId, album_id: albumId(SHORT_PLAIN), recommended_by: null },
      {
        user_id: voceId,
        album_id: albumId(LONG_RECOMMENDED),
        recommended_by: personId('nina'),
      },
      { user_id: voceId, album_id: albumId(TO_REMOVE), recommended_by: null },
      { user_id: voceId, album_id: albumId(TO_RATE), recommended_by: null },
    ]);
    if (seedError) throw seedError;
  });

  test.afterAll(async () => {
    await cleanup();
  });

  test('shows the shelf with accessible covers, short filters and no recommendations block', async ({
    page,
  }) => {
    await devLoginAsVoce(page);
    await page.goto('/fila');
    await expect(page.getByRole('heading', { level: 1, name: 'Fila', exact: true })).toBeVisible();
    await expect(page.getByText('Só você vê esta lista.')).toBeVisible();

    // The match recommendations moved out of the screen.
    await expect(page.getByRole('list', { name: 'Recomendados pelo seu match' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Editar fila' })).toHaveCount(0);

    const shelf = page.getByRole('list', { name: 'Sua fila para ouvir' });
    await expect(shelf).toBeVisible();
    const covers = shelf.getByRole('button');
    await expect(covers.first()).toBeVisible();
    expect(await covers.count()).toBeGreaterThanOrEqual(5);

    // Touch targets of at least 44px.
    for (const box of await covers.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().height),
    )) {
      expect(box).toBeGreaterThanOrEqual(44);
    }

    const recommendedCover = shelf.getByRole('button', {
      name: /^Construção.*Indicado por Theo/,
    });
    await expect(recommendedCover).toBeVisible();

    // Filters: only recommended albums, then back to everything.
    const filters = page.getByRole('group', { name: 'Filtrar a fila' });
    const all = filters.getByRole('button', { name: 'Todos' });
    const recommended = filters.getByRole('button', { name: /^Indicados · \d+$/ });
    const short = filters.getByRole('button', { name: /^Até 45 min · \d+$/ });
    await expect(all).toHaveAttribute('aria-pressed', 'true');

    await recommended.click();
    await expect(recommended).toHaveAttribute('aria-pressed', 'true');
    await expect(all).toHaveAttribute('aria-pressed', 'false');
    await expect(shelf.getByRole('button', { name: /^Construção/ })).toBeVisible();
    await expect(shelf.getByRole('button', { name: /^Rumours/ })).toHaveCount(0);

    await short.click();
    await expect(shelf.getByRole('button', { name: /^Rumours/ })).toBeVisible();
    await expect(shelf.getByRole('button', { name: /^Kind Of Blue/ })).toHaveCount(0);

    await all.click();
    await expect(shelf.getByRole('button', { name: /^Kind Of Blue/ })).toBeVisible();
  });

  test('the panel lists where to listen, closes with Escape and gives the focus back to the cover', async ({
    page,
  }) => {
    await devLoginAsVoce(page);
    await page.goto('/fila');
    const cover = page
      .getByRole('list', { name: 'Sua fila para ouvir' })
      .getByRole('button', { name: /^Kind Of Blue/ });
    await cover.click();

    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Kind Of Blue' })).toBeVisible();
    await expect(dialog).toContainText('Nina indicou');
    await expect(dialog.getByRole('link', { name: 'Abrir página do disco' })).toHaveAttribute(
      'href',
      `/album/${albumId(LONG_RECOMMENDED)}`,
    );
    await expect(dialog.getByRole('button', { name: 'Já ouvi, dar nota' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Tirar da fila' })).toBeVisible();

    const listen = dialog.getByRole('button', { name: 'Ouvir', exact: true });
    await expect(listen).toHaveAttribute('aria-expanded', 'false');
    await listen.click();
    await expect(listen).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Deezer', 'Spotify', 'YouTube Music']) {
      await expect(dialog.getByRole('link', { name })).toHaveAttribute('href', /^https:\/\//);
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(cover).toBeFocused();
  });

  test('"Tirar da fila" removes the album, announces it and moves the focus to the heading', async ({
    page,
  }) => {
    await devLoginAsVoce(page);
    await page.goto('/fila');
    const shelf = page.getByRole('list', { name: 'Sua fila para ouvir' });
    await shelf.getByRole('button', { name: new RegExp(`^${TO_REMOVE}`) }).click();

    const dialog = page.locator('dialog[open]');
    await dialog.getByRole('button', { name: 'Tirar da fila' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: 'saiu da fila' })).toContainText(
      `${TO_REMOVE} saiu da fila.`,
    );
    await expect(shelf.getByRole('button', { name: new RegExp(`^${TO_REMOVE}`) })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Fila', exact: true })).toBeFocused();

    const { data } = await admin
      .from('listen_queue')
      .select('album_id')
      .eq('user_id', voceId)
      .eq('album_id', albumId(TO_REMOVE));
    expect(data).toHaveLength(0);

    await page.reload();
    await expect(shelf.getByRole('button', { name: new RegExp(`^${TO_REMOVE}`) })).toHaveCount(0);
  });

  test('the first rating takes the album out of the queue; the legacy and relisten rules', async ({
    page,
  }) => {
    await devLoginAsVoce(page);
    await page.goto('/fila');
    const shelf = page.getByRole('list', { name: 'Sua fila para ouvir' });
    const toRate = shelf.getByRole('button', { name: /^Mr\. Morale/ });
    await toRate.click();

    const panel = page.locator('dialog[open]');
    await panel.getByRole('button', { name: 'Já ouvi, dar nota' }).click();

    const rating = page.locator('dialog[open]').filter({ hasText: 'Publicar nota' });
    await expect(rating).toBeVisible();
    await expect(rating.getByRole('heading', { name: /Avaliar Mr\. Morale/ })).toBeVisible();
    await rating
      .getByRole('radiogroup', { name: 'Nota de 0 a 10' })
      .getByRole('radio', { name: 'Nota 8', exact: true })
      .click();
    await rating.getByRole('button', { name: 'Publicar nota' }).click();

    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Nota publicada' })).toContainText(
      'Nota publicada. Mr. Morale & The Big Steppers saiu da fila.',
    );
    await expect(shelf.getByRole('button', { name: /^Mr\. Morale/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Fila', exact: true })).toBeFocused();

    const { data: queued } = await admin
      .from('listen_queue')
      .select('album_id')
      .eq('user_id', voceId)
      .eq('album_id', albumId(TO_RATE));
    expect(queued).toHaveLength(0);

    // Relisten: putting the album back after the rating keeps it visible and offers "Rever minha nota".
    const { error: readdError } = await admin
      .from('listen_queue')
      .insert({ user_id: voceId, album_id: albumId(TO_RATE) });
    if (readdError) throw readdError;
    await page.reload();
    const relisten = shelf.getByRole('button', { name: /^Mr\. Morale/ });
    await expect(relisten).toBeVisible();
    await relisten.click();
    const relistenPanel = page.locator('dialog[open]');
    await expect(relistenPanel).toContainText('Você já deu 8.0');
    await expect(relistenPanel.getByRole('link', { name: 'Rever minha nota' })).toHaveAttribute(
      'href',
      `/album/${albumId(TO_RATE)}`,
    );
    await expect(relistenPanel.getByRole('button', { name: 'Já ouvi, dar nota' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(relistenPanel).toBeHidden();

    // Legacy rule: a queue row that predates the rating (rated while it sat in the queue) is hidden.
    const { data: review, error: reviewError } = await admin
      .from('reviews')
      .select('created_at')
      .eq('user_id', voceId)
      .eq('album_id', albumId(TO_RATE))
      .single();
    if (reviewError) throw reviewError;
    const earlier = new Date(Date.parse(review.created_at) - 24 * 60 * 60 * 1000).toISOString();
    const { error: backdateError } = await admin
      .from('listen_queue')
      .update({ added_at: earlier })
      .eq('user_id', voceId)
      .eq('album_id', albumId(TO_RATE));
    if (backdateError) throw backdateError;
    await page.reload();
    await expect(shelf).toBeVisible();
    await expect(shelf.getByRole('button', { name: /^Mr\. Morale/ })).toHaveCount(0);
  });

  test('the grid and the panel fit narrow and wide viewports', async ({ browser }) => {
    for (const viewport of [
      { width: 360, height: 800 },
      { width: 768, height: 900 },
      { width: 1440, height: 900 },
    ]) {
      const context = await browser.newContext({ viewport, locale: 'pt-BR' });
      const page = await context.newPage();
      try {
        await devLoginAsVoce(page);
        await page.goto('/fila');
        const shelf = page.getByRole('list', { name: 'Sua fila para ouvir' });
        await expect(shelf).toBeVisible();

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `no horizontal scroll at ${viewport.width}px`).toBeLessThanOrEqual(0);

        await shelf.getByRole('button').first().click();
        const dialog = page.locator('dialog[open]');
        await expect(dialog).toBeVisible();
        const box = await dialog.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      } finally {
        await context.close();
      }
    }
  });
});
