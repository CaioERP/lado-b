import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe('Rating flow & album rework (read-only)', () => {
  test('desktop album page shows header Avaliar drawer, anti-anchoring gate with raters, inline global avg, and full tracklist in right rail', async ({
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

    // Desktop right rail shows the full tracklist instead of Em alta
    await expect(page.getByTestId('trending-rail')).toHaveCount(0);
    const tracksRail = page.getByTestId('album-tracks-rail-section');
    await expect(tracksRail).toBeVisible();
    const tracksText = await tracksRail.innerText();
    expect(tracksText).not.toContain('(Remastered)');
    await expect(tracksRail.getByText('Miserere Nobis', { exact: true })).toBeVisible();
    await expect(tracksRail.getByText('Baby', { exact: true })).toBeVisible();
    await expect(
      tracksRail.getByText('Três Caravelas (Las Tres Carabelas)', { exact: true }),
    ).toBeVisible();

    // Header actions: Ouvir, Quero ouvir, and ⋯ menu with Indicar ao grupo
    await expect(page.getByRole('button', { name: 'Ouvir', exact: true })).toBeVisible();
    await expect(page.getByTestId('album-more-actions')).toBeVisible();

    // Header Avaliar opens the rating drawer with empty score, 3 visible tags + "+ tags", and disabled Publish
    const headerScore = page.getByTestId('album-header-score');
    await expect(headerScore).toBeVisible();
    await headerScore.getByRole('button', { name: 'Avaliar', exact: true }).click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Publicar nota' })).toBeDisabled();
    await expect(dialog.getByTestId('composer-score-status')).toHaveText(
      'Escolha uma nota de 0 a 10',
    );

    // 3 quick tags visible initially + "+ tags" expands the remaining tags
    const moreTagsBtn = dialog.getByTestId('toggle-more-tags');
    await expect(moreTagsBtn).toHaveText('+ tags');
    await moreTagsBtn.click();
    await expect(dialog.getByRole('button', { name: 'Clássico', exact: true })).toBeVisible();

    // Closing with unsaved draft asks for confirmation and keeps draft when reopened
    const draftText = 'Rascunho que não deve sumir ao fechar';
    await dialog.getByLabel('Comentário').fill(draftText);
    await page.keyboard.press('Escape');
    const unsavedConfirm = dialog.getByTestId('rating-unsaved-confirm');
    await expect(unsavedConfirm).toBeVisible();
    await unsavedConfirm.getByRole('button', { name: 'Fechar e guardar rascunho' }).click();
    await expect(dialog).toBeHidden();

    // Reopening restores the draft text
    await headerScore.getByRole('button', { name: 'Avaliar', exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Comentário')).toHaveValue(draftText);

    // Draft and Rascunho badge survive a full page reload on the same device
    await expect(unsavedConfirm).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(unsavedConfirm).toBeVisible();
    await expect(unsavedConfirm).toContainText('Seu rascunho fica guardado neste aparelho.');
    await unsavedConfirm.getByRole('button', { name: 'Fechar e guardar rascunho' }).click();
    await expect(dialog).toBeHidden();
    await expect(headerScore.getByText('Rascunho', { exact: true })).toBeVisible();

    await page.reload();
    const headerAfterReload = page.getByTestId('album-header-score');
    await expect(headerAfterReload.getByText('Rascunho', { exact: true })).toBeVisible();
    await headerAfterReload.getByRole('button', { name: 'Avaliar', exact: true }).click();
    const dialogAfterReload = page.locator('dialog[open]');
    await expect(dialogAfterReload).toBeVisible();
    await expect(dialogAfterReload.getByLabel('Comentário')).toHaveValue(draftText);

    // Clear draft so Escape closes cleanly and read-only fixture stays untouched
    await dialogAfterReload.getByLabel('Comentário').fill('');
    await page.keyboard.press('Escape');
    await expect(dialogAfterReload).toBeHidden();

    // Friends' scores gate shows who rated count + avatars without leaking scores
    const gate = page.getByTestId('friends-scores-gate');
    await expect(gate).toBeVisible();
    await expect(gate).toContainText(/já avaliou|já avaliaram/);
    const peekBtn = gate.getByRole('button', {
      name: 'Ver notas dos amigos (pode influenciar)',
    });
    await expect(peekBtn).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Notas no grupo' })).toHaveCount(0);
    await expect(page.getByTestId('group-dot-plot')).toHaveCount(0);

    // Clicking the opt-in button reveals group scores + inline global average + dot plot
    await peekBtn.click();
    await expect(page.getByTestId('friends-scores-gate')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Notas no grupo' })).toBeVisible();
    await expect(page.getByTestId('album-global-average')).toContainText(/média geral/i);
    await expect(page.getByTestId('group-dot-plot')).toBeVisible();
  });

  test('mobile album page shows sticky Sua nota bar, 5-track preview with "Ver todas as N", and auto-opens sheet with ?avaliar=1', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Nina');

      await page.goto('/buscar?q=Tropicalia');
      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await expect(resultsList).toBeVisible();
      await resultsList
        .getByRole('link', { name: /Tropicália/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      const albumUrl = page.url();

      // Mobile sticky bar is visible; desktop header score is hidden
      const stickyBar = page.getByTestId('album-sticky-rating-bar');
      await expect(stickyBar).toBeVisible();
      await expect(stickyBar).toContainText('Sua nota');
      await expect(stickyBar.getByRole('button', { name: 'Avaliar', exact: true })).toBeVisible();

      // Track preview shows 5 tracks + "Ver todas as N"
      const tracksSection = page.getByTestId('album-tracks-section');
      await expect(tracksSection).toBeVisible();
      await expect(tracksSection.locator('ol li[data-track-id]')).toHaveCount(5);
      const seeAllBtn = tracksSection.getByTestId('tracks-see-all');
      await expect(seeAllBtn).toBeVisible();
      await expect(seeAllBtn).toContainText(/Ver todas as \d+/);
      await seeAllBtn.click();
      expect(await tracksSection.locator('ol li[data-track-id]').count()).toBeGreaterThan(5);

      // ?avaliar=1 opens the rating sheet automatically
      await page.goto(`${albumUrl}?avaliar=1`);
      const dialog = page.locator('dialog[open]');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Publicar nota' })).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(albumUrl);
    } finally {
      await context.close();
    }
  });

  test('F8 & F32: ?avaliar=1 opens shared rating sheet for unrated member on open round and is ignored on closed rounds', async ({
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
