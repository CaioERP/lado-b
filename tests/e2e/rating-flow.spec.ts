import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe('Rating flow design fixes (F4, F7, F8, F16, F23, F32 — read-only)', () => {
  test('F7 & F23: outside a round, album hides friends scores behind opt-in gate until revealed and strips (Remastered) from track titles', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');

    // Open Tropicália Ou Panis Et Circensis (seeded, rated by Theo, unrated by Nina, not in an open round)
    await page.goto('/buscar?q=Tropicalia');
    const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
    await expect(resultsList).toBeVisible();
    await resultsList
      .getByRole('link', { name: /Tropicália/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);

    // F4: composer starts empty and Publish is disabled
    const reviewRegion = page.getByRole('region', { name: 'Sua avaliação' });
    await expect(reviewRegion.getByRole('button', { name: 'Publicar nota' })).toBeDisabled();
    await expect(reviewRegion.getByTestId('composer-score-status')).toHaveText(
      'Escolha uma nota de 0 a 10',
    );

    // F7: friends' average and reviews are hidden behind the anti-anchoring button
    const gate = page.getByTestId('friends-scores-gate');
    await expect(gate).toBeVisible();
    const peekBtn = gate.getByRole('button', {
      name: 'Ver notas dos amigos (pode influenciar)',
    });
    await expect(peekBtn).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Notas no grupo' })).toHaveCount(0);
    await expect(page.getByTestId('group-dot-plot')).toHaveCount(0);

    // Clicking the opt-in button reveals friends' stats and reviews
    await peekBtn.click();
    await expect(page.getByTestId('friends-scores-gate')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Notas no grupo' })).toBeVisible();
    await expect(page.getByTestId('group-dot-plot')).toBeVisible();

    // F23: tracklist strips trailing "(Remastered)" while preserving real subtitles
    const tracksSection = page.locator('section', {
      has: page.getByRole('heading', { name: 'Faixas' }),
    });
    await expect(tracksSection).toBeVisible();
    // Tracklist starts collapsed; open it to read the titles.
    await page.getByRole('button', { name: /^Faixas/ }).click();
    const tracksText = await tracksSection.innerText();
    expect(tracksText).not.toContain('(Remastered)');
    await expect(tracksSection.getByText('Miserere Nobis', { exact: true })).toBeVisible();
    await expect(tracksSection.getByText('Baby', { exact: true })).toBeVisible();
    await expect(
      tracksSection.getByText('Três Caravelas (Las Tres Carabelas)', { exact: true }),
    ).toBeVisible();
  });

  test('F8 & F32: ?avaliar=1 opens rating sheet for unrated member on open round and is ignored on closed rounds', async ({
    page,
  }) => {
    // Léo has NOT rated Round 5 (open) and HAS rated Round 3 (closed) — read-only across all specs.
    await devLoginAs(page, 'Léo');
    await page.goto('/grupos');
    const domingoLink = page.getByRole('link', { name: /Domingo de Disco/i }).first();
    await expect(domingoLink).toBeVisible();
    const groupHref = await domingoLink.getAttribute('href');
    expect(groupHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

    // Open Round 5 with ?avaliar=1 -> Sheet opens automatically with empty score & disabled publish
    await page.goto(`${groupHref}/rodadas/5?avaliar=1`);
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: /Avaliar Acabou Chorare/i })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Publicar nota' })).toBeDisabled();

    // The sheet also lists the tracks (collapsed), rateable, with no other member's track scores.
    const tracksToggle = dialog.getByRole('button', { name: /^Faixas/ });
    await expect(tracksToggle).toHaveAttribute('aria-expanded', 'false');
    await tracksToggle.click();
    await expect(tracksToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.locator('li[data-track-id]').first()).toBeVisible();
    await expect(
      dialog.locator('button[data-testid^="track-rate-trigger-"]').first(),
    ).toBeVisible();
    await expect(dialog.locator('[data-testid^="track-average-"]')).toHaveCount(0);

    // Escape closes the sheet cleanly without leaking scores
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('blind-round-progress')).toBeVisible();

    // Closed Round 3 with ?avaliar=1 -> query param is ignored, no dialog opens
    await page.goto(`${groupHref}/rodadas/3?avaliar=1`);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.getByTestId('round-reveal')).toBeVisible();
  });
});
