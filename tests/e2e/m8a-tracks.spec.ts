import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M8a optional per-track ratings on album page', () => {
  test('Nina rates a track via compact chips in the desktop right rail, sees visible "Salvo" per row, derived favorite, persists across reload, and removes it', async ({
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

    // At 1280px (xl), the full tracklist sits directly visible in the right rail
    const tracksSection = page.getByTestId('album-tracks-rail-section');
    await expect(tracksSection).toBeVisible();

    // F17: compact chips instead of <select> dropdowns
    await expect(tracksSection.locator('select')).toHaveCount(0);

    const firstTrackRow = tracksSection.locator('ol li[data-track-id]').first();
    await expect(firstTrackRow).toBeVisible();
    const trackId = await firstTrackRow.getAttribute('data-track-id');
    expect(trackId).toBeTruthy();

    const triggerBtn = firstTrackRow.getByTestId(`track-rate-trigger-${trackId}`);
    await expect(triggerBtn).toBeVisible();

    // Clean start in case a previous interrupted run left a track rating for Nina.
    if ((await triggerBtn.textContent())?.trim() !== '—') {
      await triggerBtn.click();
      await firstTrackRow.getByRole('button', { name: /Remover nota de/i }).click();
      await expect(triggerBtn).toHaveText('—');
    }

    let ratedTrack = false;

    try {
      // Expand inline chips and rate track 1 as 9.0, then nudge +0.5 => 9.5
      await triggerBtn.click();
      const picker = firstTrackRow.getByTestId(`track-picker-${trackId}`);
      await expect(picker).toBeVisible();

      await picker.getByRole('radio', { name: /^Nota 9 para /i }).click();
      ratedTrack = true;

      // Visible "Salvo" confirmation on that track row
      const savedStatus = firstTrackRow.getByRole('status');
      await expect(savedStatus).toBeVisible();
      await expect(savedStatus).toHaveText('Salvo');
      await expect(triggerBtn).toHaveText('9.0');

      // Half-step adjustment works via +0.5 -> 9.5
      await picker.getByRole('button', { name: /Aumentar nota de .* em 0\.5/i }).click();
      await expect(triggerBtn).toHaveText('9.5');
      await expect(savedStatus).toHaveText('Salvo');

      const avgBadge = firstTrackRow.getByTestId(`track-average-${trackId}`);
      await expect(avgBadge).toBeVisible();
      await expect(avgBadge).toContainText('9.5');
      await expect(avgBadge).toContainText('(1)');

      // Favorite track is derived from highest track rating
      await expect(tracksSection.getByTestId('derived-favorite-track')).toContainText('9.5');

      // Reload page to verify persistence from Supabase.
      await page.reload();

      const reloadedTracksSection = page.getByTestId('album-tracks-rail-section');
      await expect(reloadedTracksSection).toBeVisible();
      const reloadedRow = reloadedTracksSection.locator(`li[data-track-id="${trackId}"]`);
      const reloadedTrigger = reloadedRow.getByTestId(`track-rate-trigger-${trackId}`);
      await expect(reloadedTrigger).toHaveText('9.5');
      const reloadedAvg = reloadedRow.getByTestId(`track-average-${trackId}`);
      await expect(reloadedAvg).toBeVisible();
      await expect(reloadedAvg).toContainText('9.5');
      await expect(reloadedAvg).toContainText('(1)');

      // Remove the rating via the expanded strip and verify cleanup.
      await reloadedTrigger.click();
      await reloadedRow.getByRole('button', { name: /Remover nota de/i }).click();
      ratedTrack = false;

      await expect(reloadedRow.getByRole('status')).toHaveText('Removida');
      await expect(reloadedTrigger).toHaveText('—');
      await expect(reloadedAvg).toHaveCount(0);

      // Reload once more to verify deletion persisted in DB (leaving demo data unchanged).
      await page.reload();
      const finalSection = page.getByTestId('album-tracks-rail-section');
      await expect(finalSection).toBeVisible();
      const finalRow = finalSection.locator(`li[data-track-id="${trackId}"]`);
      await expect(finalRow.getByTestId(`track-rate-trigger-${trackId}`)).toHaveText('—');
      await expect(finalRow.getByTestId(`track-average-${trackId}`)).toHaveCount(0);
    } finally {
      if (ratedTrack) {
        const cleanupSection = page.getByTestId('album-tracks-rail-section');
        const cleanupRow = cleanupSection.locator(`li[data-track-id="${trackId}"]`);
        const cleanupTrigger = cleanupRow.getByTestId(`track-rate-trigger-${trackId}`);
        if ((await cleanupTrigger.textContent().catch(() => '—'))?.trim() !== '—') {
          await cleanupTrigger.click();
          const removeBtn = cleanupRow.getByRole('button', { name: /Remover nota de/i });
          if (await removeBtn.isVisible().catch(() => false)) {
            await removeBtn.click();
            await expect(cleanupTrigger).toHaveText('—');
          }
        }
      }
    }
  });

  test('keyboard navigation (ArrowRight) picks a track score and persists across reload', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/buscar?q=Discovery+Daft+Punk');
    const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
    await expect(resultsList).toBeVisible();
    await resultsList
      .getByRole('link', { name: /Discovery.*Daft Punk/i })
      .first()
      .click();

    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
    const tracksSection = page.getByTestId('album-tracks-rail-section');
    await expect(tracksSection).toBeVisible();

    const firstTrackRow = tracksSection.locator('ol li[data-track-id]').first();
    const trackId = await firstTrackRow.getAttribute('data-track-id');
    expect(trackId).toBeTruthy();

    const triggerBtn = firstTrackRow.getByTestId(`track-rate-trigger-${trackId}`);
    if ((await triggerBtn.textContent())?.trim() !== '—') {
      await triggerBtn.click();
      await firstTrackRow.getByRole('button', { name: /Remover nota de/i }).click();
      await expect(triggerBtn).toHaveText('—');
    }

    let ratedTrack = false;

    try {
      await triggerBtn.click();
      const picker = firstTrackRow.getByTestId(`track-picker-${trackId}`);
      await expect(picker).toBeVisible();

      const cell0 = picker.getByRole('radio', { name: /^Nota 0 para /i });
      await cell0.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      ratedTrack = true;

      const cell3 = picker.getByRole('radio', { name: /^Nota 3 para /i });
      await expect(cell3).toHaveAttribute('aria-checked', 'true');
      await expect(firstTrackRow.getByRole('status')).toHaveText('Salvo');

      await page.reload();

      const reloadedSection = page.getByTestId('album-tracks-rail-section');
      const reloadedRow = reloadedSection.locator(`li[data-track-id="${trackId}"]`);
      const reloadedTrigger = reloadedRow.getByTestId(`track-rate-trigger-${trackId}`);
      await expect(reloadedTrigger).toHaveText('3.0');
    } finally {
      if (ratedTrack) {
        const cleanupSection = page.getByTestId('album-tracks-rail-section');
        const cleanupRow = cleanupSection.locator(`li[data-track-id="${trackId}"]`);
        const cleanupTrigger = cleanupRow.getByTestId(`track-rate-trigger-${trackId}`);
        if ((await cleanupTrigger.textContent().catch(() => '—'))?.trim() !== '—') {
          await cleanupTrigger.click();
          const removeBtn = cleanupRow.getByRole('button', { name: /Remover nota de/i });
          if (await removeBtn.isVisible().catch(() => false)) {
            await removeBtn.click();
            await expect(cleanupTrigger).toHaveText('—');
          }
        }
      }
    }
  });
});
