import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe('Share cards carry a link to the app', () => {
  test('review share falls back to download and copies the text with the app link', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await devLoginAs(page, 'Nina');

    // Seeded group "Domingo de Disco": round 4 (In Rainbows) was rated by Nina.
    await page.goto('/grupos');
    await page
      .getByRole('link', { name: /Domingo de Disco/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+/);
    const groupPath = new URL(page.url()).pathname;
    await page.goto(`${groupPath}/rodadas/4`);
    const albumHref = await page.locator('main a[href^="/album/"]').first().getAttribute('href');
    expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
    await page.goto(albumHref!);

    // Open the rating edit drawer where "Compartilhar" lives after the album rework.
    await page
      .getByTestId('album-header-score')
      .getByRole('button', { name: 'Editar', exact: true })
      .click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();

    // Headless Chromium cannot share files, so the button downloads the card instead.
    const downloadPromise = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Compartilhar', exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.png$/);

    await expect(page.getByText('Imagem baixada e texto com o link copiado')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    // Text, then the app origin on its own line (Windows clipboards turn \n into \r\n).
    expect(copied).toMatch(/^Avaliei .+ no Lado B\r?\nhttps?:\/\/[^\s/]+$/);
  });
});
