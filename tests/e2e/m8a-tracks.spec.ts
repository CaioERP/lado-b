import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Oi, Nina' })).toBeVisible();
}

test.describe.serial('M8a optional per-track ratings on album page', () => {
  test('Nina rates a track on an album outside an open round, sees the average, persists across reload, and removes it', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    // Navigate to Discovery (Daft Punk), a seeded album NOT in an open round.
    await page.goto('/buscar?q=Discovery+Daft+Punk');
    const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
    await expect(resultsList).toBeVisible();

    const discoveryRow = resultsList.getByRole('link', { name: /Discovery.*Daft Punk/i }).first();
    await expect(discoveryRow).toBeVisible();
    await discoveryRow.click();

    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
    await expect(page.getByRole('heading', { name: /Discovery/i })).toBeVisible();

    const tracksSection = page.locator('section', {
      has: page.getByRole('heading', { name: 'Faixas' }),
    });
    await expect(tracksSection).toBeVisible();

    const firstTrackRow = tracksSection.locator('ol li[data-track-id]').first();
    await expect(firstTrackRow).toBeVisible();
    const trackId = await firstTrackRow.getAttribute('data-track-id');
    expect(trackId).toBeTruthy();

    const scoreSelect = firstTrackRow.locator('select');
    await expect(scoreSelect).toBeVisible();

    // Clean start in case a previous interrupted run left a track rating for Nina.
    const existingValue = await scoreSelect.inputValue();
    if (existingValue !== '') {
      await firstTrackRow.getByRole('button', { name: /Remover nota de/i }).click();
      await expect(tracksSection.getByRole('status')).toContainText('Nota removida de');
      await expect(scoreSelect).toHaveValue('');
    }

    let ratedTrack = false;

    try {
      // Rate track 1 as 9.0 (completely independent from album review).
      await scoreSelect.selectOption('9.0');
      ratedTrack = true;

      await expect(tracksSection.getByRole('status')).toContainText('Nota 9.0 salva para');
      await expect(scoreSelect).toHaveValue('9.0');
      const avgBadge = firstTrackRow.getByTestId(`track-average-${trackId}`);
      await expect(avgBadge).toBeVisible();
      await expect(avgBadge).toContainText('9.0');
      await expect(avgBadge).toContainText('(1)');

      // Reload page to verify persistence from Supabase.
      await page.reload();

      const reloadedTracksSection = page.locator('section', {
        has: page.getByRole('heading', { name: 'Faixas' }),
      });
      const reloadedRow = reloadedTracksSection.locator(`li[data-track-id="${trackId}"]`);
      const reloadedSelect = reloadedRow.locator('select');
      await expect(reloadedSelect).toHaveValue('9.0');
      const reloadedAvg = reloadedRow.getByTestId(`track-average-${trackId}`);
      await expect(reloadedAvg).toBeVisible();
      await expect(reloadedAvg).toContainText('9.0');
      await expect(reloadedAvg).toContainText('(1)');

      // Remove the rating via the accessible clear button and verify cleanup.
      await reloadedRow.getByRole('button', { name: /Remover nota de/i }).click();
      ratedTrack = false;

      await expect(reloadedTracksSection.getByRole('status')).toContainText('Nota removida de');
      await expect(reloadedSelect).toHaveValue('');
      await expect(reloadedAvg).toHaveCount(0);

      // Reload once more to verify deletion persisted in DB (leaving demo data unchanged).
      await page.reload();
      const finalRow = page.locator(`li[data-track-id="${trackId}"]`);
      await expect(finalRow.locator('select')).toHaveValue('');
      await expect(finalRow.getByTestId(`track-average-${trackId}`)).toHaveCount(0);
    } finally {
      if (ratedTrack) {
        const cleanupSection = page.locator('section', {
          has: page.getByRole('heading', { name: 'Faixas' }),
        });
        const cleanupRow = cleanupSection.locator(`li[data-track-id="${trackId}"]`);
        const removeBtn = cleanupRow.getByRole('button', { name: /Remover nota de/i });
        if (await removeBtn.isVisible().catch(() => false)) {
          await removeBtn.click();
          await expect(cleanupSection.getByRole('status')).toContainText('Nota removida de');
          await expect(cleanupRow.locator('select')).toHaveValue('');
        }
      }
    }
  });
});
