import fs from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test('GET /api/conta/exportar returns 401 JSON when unauthenticated', async ({ request }) => {
  const response = await request.get('/api/conta/exportar');
  expect(response.status()).toBe(401);
  const body = (await response.json()) as { error?: string };
  expect(body.error).toBe('Não autenticado');
});

test('signed-in user exports their account JSON from /perfil/editar and sees delete confirmation step', async ({
  page,
}) => {
  await devLoginAsNina(page);

  await page.goto('/perfil/editar');
  await expect(page.getByRole('heading', { name: 'Editar perfil' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Exportar meus dados' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Excluir conta' })).toBeVisible();

  // Trigger the JSON export download from the edit-profile page.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Exportar meus dados' }).click(),
  ]);

  expect(download.suggestedFilename()).toMatch(/^lado-b-nina-\d{4}-\d{2}-\d{2}\.json$/);

  const filePath = await download.path();
  expect(filePath).toBeTruthy();

  const rawJson = await fs.readFile(filePath!, 'utf8');
  const data = JSON.parse(rawJson) as Record<string, unknown>;

  expect(data.schema_version).toBe(2);
  expect(typeof data.exported_at).toBe('string');

  const profile = data.profile as Record<string, unknown>;
  expect(profile).toBeTruthy();
  expect(profile.username).toBe('nina');
  expect(profile.display_name).toBe('Nina');

  expect(Array.isArray(data.reviews)).toBe(true);
  const reviews = data.reviews as Array<Record<string, unknown>>;
  if (reviews.length > 0) {
    const firstReview = reviews[0]!;
    expect(typeof firstReview.score).toBe('number');
    expect(Array.isArray(firstReview.tags)).toBe(true);
    const album = firstReview.album as Record<string, unknown>;
    expect(typeof album.title).toBe('string');
    expect(typeof album.artist).toBe('string');
    expect('year' in album).toBe(true);
  }

  expect(Array.isArray(data.top_albums)).toBe(true);

  const follows = data.follows as Record<string, unknown>;
  expect(Array.isArray(follows.following)).toBe(true);
  expect(Array.isArray(follows.followers)).toBe(true);

  expect(Array.isArray(data.groups)).toBe(true);
  const groups = data.groups as Array<Record<string, unknown>>;
  if (groups.length > 0) {
    expect(typeof groups[0]!.group_name).toBe('string');
  }

  expect(Array.isArray(data.listen_queue)).toBe(true);
  expect(Array.isArray(data.comments)).toBe(true);
  expect(Array.isArray(data.reactions)).toBe(true);
  expect(Array.isArray(data.round_picks)).toBe(true);
  expect(Array.isArray(data.group_albums)).toBe(true);

  const albumTags = data.album_tags as Record<string, unknown>;
  expect(Array.isArray(albumTags.given)).toBe(true);
  expect(Array.isArray(albumTags.received)).toBe(true);

  const mentions = data.mentions as Record<string, unknown>;
  expect(Array.isArray(mentions.made)).toBe(true);
  expect(Array.isArray(mentions.received)).toBe(true);

  expect(Array.isArray(data.notifications)).toBe(true);

  const push = data.push as Record<string, unknown>;
  expect('preferences' in push).toBe(true);
  expect(Array.isArray(push.devices)).toBe(true);

  expect('discovery_snapshot' in data).toBe(true);
  expect(Array.isArray(data.group_invites_created)).toBe(true);

  expect(rawJson).not.toContain('"p256dh"');
  expect(rawJson).not.toContain('"endpoint"');
  expect(rawJson).not.toContain('"token"');

  // Verify the destructive confirmation dialog gates submission on typing @nina (without submitting!).
  await page.getByRole('button', { name: 'Excluir conta' }).click();
  const dialog = page.getByRole('dialog', { name: 'Excluir conta permanentemente?' });
  await expect(dialog).toBeVisible();

  const confirmInput = dialog.getByLabel('Confirme seu @username');
  const submitDeleteButton = dialog.getByRole('button', { name: 'Excluir conta' });
  await expect(submitDeleteButton).toBeDisabled();

  await confirmInput.fill('@outro');
  await expect(submitDeleteButton).toBeDisabled();

  await confirmInput.fill('@nina');
  await expect(submitDeleteButton).toBeEnabled();

  // Close without deleting the seed account!
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
});
