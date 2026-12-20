import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test('artist page: opening Caetano Veloso from Tropicália shows No Lado B and Discografia', async ({
  page,
}) => {
  await devLoginAsNina(page);

  await page.goto('/buscar?q=Tropicalia');
  const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
  await expect(resultsList).toBeVisible();

  const tropicaliaRow = resultsList
    .getByRole('link', { name: /Tropicália.*Caetano Veloso/i })
    .first();
  await expect(tropicaliaRow).toBeVisible();
  await tropicaliaRow.click();

  await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { level: 1, name: /Tropicália/i })).toBeVisible();

  const artistLink = page.getByRole('link', { name: 'Caetano Veloso' });
  await expect(artistLink).toBeVisible();
  await artistLink.click();

  await expect(page).toHaveURL(/\/artista\/\d+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Caetano Veloso' })).toBeVisible();

  const ladoBSection = page.locator('section', {
    has: page.getByRole('heading', { name: 'No Lado B' }),
  });
  await expect(ladoBSection).toBeVisible();
  await expect(ladoBSection.getByRole('link', { name: /Tropicália/i }).first()).toBeVisible();

  const discographySection = page.locator('section', {
    has: page.getByRole('heading', { name: 'Discografia' }),
  });
  await expect(discographySection).toBeVisible();
  const discographyLinks = discographySection.getByRole('link');
  await expect(discographyLinks.first()).toBeVisible();
  expect(await discographyLinks.count()).toBeGreaterThanOrEqual(1);
});

test('search: a matching artist is listed before the album results and opens its page', async ({
  page,
}) => {
  await devLoginAsNina(page);

  await page.goto('/buscar?q=caetano');
  const artistResults = page.getByRole('list', { name: 'Artistas encontrados' });
  const albumResults = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
  await expect(artistResults).toBeVisible();
  await expect(albumResults).toBeVisible();

  // The artist block comes first in the document, above the albums.
  const artistTop = (await artistResults.boundingBox())?.y ?? Number.POSITIVE_INFINITY;
  const albumsTop = (await albumResults.boundingBox())?.y ?? 0;
  expect(artistTop).toBeLessThan(albumsTop);

  await artistResults
    .getByRole('link', { name: /Caetano Veloso/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/artista\/232$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Caetano Veloso' })).toBeVisible();

  // Searching an album title owned by someone else does not push a namesake artist on top.
  await page.goto('/buscar?q=Blonde');
  await expect(page.getByRole('list', { name: /Resultados da busca de álbuns/i })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Artistas encontrados' })).toHaveCount(0);
});
