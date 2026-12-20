import { expect, test, type Page } from '@playwright/test';

// The tracklist starts collapsed on the album page; open it before touching rows.
async function openTracklist(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: /^Faixas/ });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M8a optional per-track ratings on album page', () => {
  test('Nina rates a track via compact chips, sees visible "Salvo" per row, derived favorite, persists across reload, and removes it', async ({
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
    await expect(page.getByRole('button', { name: /^Faixas/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(tracksSection.locator('ol li[data-track-id]').first()).toBeHidden();
    await openTracklist(page);

    // F17: compact chips instead of <select> dropdowns
    await expect(tracksSection.locator('select')).toHaveCount(0);

    const firstTrackRow = tracksSection.locator('ol li[data-track-id]').first();
    await expect(firstTrackRow).toBeVisible();
    const trackId = await firstTrackRow.getAttribute('data-track-id');
    expect(trackId).toBeTruthy();

    const triggerBtn = firstTrackRow.getByTestId(`track-rate-trigger-${trackId}`);
    await expect(triggerBtn).toBeVisible();

    // Clean start in case a previous interrupted run left a track rating for Nina.
    if ((await triggerBtn.textContent())?.trim() !== 'Nota') {
      await triggerBtn.click();
      await firstTrackRow.getByRole('button', { name: /Remover nota de/i }).click();
      await expect(triggerBtn).toHaveText('Nota');
    }

    let ratedTrack = false;

    try {
      // Expand inline chips and rate track 1 as 9.0, then nudge +0.5 => 9.5
      await triggerBtn.click();
      const picker = firstTrackRow.getByTestId(`track-picker-${trackId}`);
      await expect(picker).toBeVisible();

      await picker.getByRole('button', { name: /^Nota 9 para /i }).click();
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
      await openTracklist(page);

      const reloadedTracksSection = page.locator('section', {
        has: page.getByRole('heading', { name: 'Faixas' }),
      });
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
      await expect(reloadedTrigger).toHaveText('Nota');
      await expect(reloadedAvg).toHaveCount(0);

      // Reload once more to verify deletion persisted in DB (leaving demo data unchanged).
      await page.reload();
      await openTracklist(page);
      const finalRow = page.locator(`li[data-track-id="${trackId}"]`);
      await expect(finalRow.getByTestId(`track-rate-trigger-${trackId}`)).toHaveText('Nota');
      await expect(finalRow.getByTestId(`track-average-${trackId}`)).toHaveCount(0);
    } finally {
      if (ratedTrack) {
        await openTracklist(page).catch(() => undefined);
        const cleanupSection = page.locator('section', {
          has: page.getByRole('heading', { name: 'Faixas' }),
        });
        const cleanupRow = cleanupSection.locator(`li[data-track-id="${trackId}"]`);
        const cleanupTrigger = cleanupRow.getByTestId(`track-rate-trigger-${trackId}`);
        if ((await cleanupTrigger.textContent().catch(() => 'Nota'))?.trim() !== 'Nota') {
          await cleanupTrigger.click();
          const removeBtn = cleanupRow.getByRole('button', { name: /Remover nota de/i });
          if (await removeBtn.isVisible().catch(() => false)) {
            await removeBtn.click();
            await expect(cleanupTrigger).toHaveText('Nota');
          }
        }
      }
    }
  });
});
