import { expect, test, type Page } from '@playwright/test';

async function openTracklist(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /^Faixas/ });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function devLoginAs(page: Page, displayName: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: `Oi, ${displayName}` })).toBeVisible();
}

test.describe.serial('M8g song ratings in home feed', () => {
  test('Theo rates two songs of an album and Nina sees one grouped line with "2 faixas" on her home feed', async ({
    browser,
    page,
  }) => {
    const ninaContext = await browser.newContext();
    const ninaPage = await ninaContext.newPage();

    let albumUrl = '';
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
      albumUrl = page.url();

      await openTracklist(page);
      const rows = page.locator('section:has(h2:has-text("Faixas")) ol li[data-track-id]');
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

      // Nina opens home feed and sees ONE line for Theo with "2 faixas".
      await devLoginAs(ninaPage, 'Nina');
      await ninaPage.goto('/');

      const theoTrackItems = ninaPage.locator('[data-testid="feed-tracks-item"]', {
        hasText: /Theo.*2 faixas.*Discovery/i,
      });
      await expect(theoTrackItems).toHaveCount(1);
      await expect(theoTrackItems.first()).toContainText('9.0');
    } finally {
      try {
        if (albumUrl && track1Id && track2Id) {
          await page.goto(albumUrl);
          await openTracklist(page);
          for (const tid of [track1Id, track2Id]) {
            const row = page.locator(`li[data-track-id="${tid}"]`);
            const trigger = row.getByTestId(`track-rate-trigger-${tid}`);
            if (
              (await trigger.isVisible({ timeout: 2000 })) &&
              (await trigger.textContent())?.trim() !== 'Nota'
            ) {
              await trigger.click();
              await row.getByRole('button', { name: /Remover nota de/i }).click();
              await expect(trigger).toHaveText('Nota', { timeout: 5000 });
            }
          }
        }
      } catch {
        // Best-effort cleanup
      }

      await ninaContext.close();
    }
  });
});
