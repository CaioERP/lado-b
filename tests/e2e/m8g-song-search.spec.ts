import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe('M8g song search lands on the album with the song ready to rate', () => {
  test('Nina searches a song on the Músicas tab and the album opens on that song with its rating picker', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    // Discovery (Daft Punk) is seeded in the dev catalog, like in m8a-tracks.
    await page.goto('/buscar?tipo=musicas&q=Aerodynamic+Daft+Punk');
    const results = page.getByRole('list', { name: 'Resultados da busca de músicas' });
    await expect(results).toBeVisible();
    const songLink = results.getByRole('link', { name: /Aerodynamic/i }).first();
    await expect(songLink).toBeVisible();
    await songLink.click();

    await expect(page).toHaveURL(/\/album\/[0-9a-f-]{36}\?faixa=/);
    const tracksSection = page.getByTestId('album-tracks-rail-section');
    await expect(tracksSection).toBeVisible();
    const highlighted = tracksSection.locator('li[data-highlighted="true"]');
    await expect(highlighted).toHaveCount(1);
    await expect(highlighted).toContainText(/Aerodynamic/i);

    const trackId = await highlighted.getAttribute('data-track-id');
    expect(trackId).toBeTruthy();
    const picker = tracksSection.getByTestId(`track-picker-${trackId}`);
    await expect(picker).toBeVisible();
    // Focus lands on the roving cell (the current score, or 0 when unrated), never a
    // stale first cell: from there an arrow key would overwrite the saved score.
    await expect(picker.locator('[role="radio"][tabindex="0"]')).toBeFocused();
  });
});
