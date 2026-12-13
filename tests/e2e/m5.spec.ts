import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Você' | 'Nina'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: `Oi, ${userName}` })).toBeVisible();
}

async function openDomingoDeDisco(page: Page): Promise<string> {
  await page.goto('/grupos');
  const link = page.getByRole('link', { name: /Domingo de Disco/i }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^\/grupos\/[0-9a-f-]+$/);
  await link.click();
  await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+$/);
  return href!;
}

/**
 * Opens the round album (Acabou Chorare) from the round page and deletes the
 * signed-in user's review if one exists, so a previously interrupted run can't leave
 * the shared cloud demo state at "5 de 6". Returns the album URL.
 */
async function removeOwnRoundReview(page: Page, groupHref: string): Promise<string> {
  // The round page always links to its album, whether or not the viewer has rated it.
  await page.goto(`${groupHref}/rodadas/5`);
  const albumHref = await page.locator('main a[href^="/album/"]').first().getAttribute('href');
  expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
  await page.goto(albumHref!);
  const albumUrl = page.url();

  const deleteBtn = page.getByRole('button', { name: 'Excluir', exact: true });
  const publishBtn = page.getByRole('button', { name: 'Publicar nota' });
  await expect(deleteBtn.or(publishBtn)).toBeVisible();

  if (await deleteBtn.isVisible()) {
    await deleteBtn.click();
    await page.getByRole('button', { name: 'Excluir avaliação', exact: true }).click();
    await expect(publishBtn).toBeVisible();
  }

  return albumUrl;
}

test.describe.serial('M5 rounds, blind rule, and vinyl reveal ("virar o disco")', () => {
  test('Você sees face-down scores with ZERO hidden data in HTML, rates the album, sees the reveal, and restores demo state', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');

    let groupHref: string | null = null;
    let publishedReview = false;

    try {
      groupHref = await openDomingoDeDisco(page);

      // Restore the demo state first in case an earlier run was interrupted.
      await removeOwnRoundReview(page, groupHref);
      await page.goto(groupHref);

      // Group page shows open Round 5 Surface with "4 de 6 já avaliaram"
      const roundBlock = page.getByRole('region', { name: 'Rodada do grupo' });
      await expect(roundBlock).toBeVisible();
      await expect(roundBlock.getByRole('heading', { name: 'Rodada 5' })).toBeVisible();
      await expect(roundBlock.getByText('4 de 6 já avaliaram')).toBeVisible();
      await expect(roundBlock.getByRole('link', { name: 'Avaliar', exact: true })).toBeVisible();

      // Open Round 5 page directly
      await page.goto(`${groupHref}/rodadas/5`);
      await expect(page.getByRole('heading', { name: 'Rodada 5' })).toBeVisible();
      await expect(page.getByText('4 de 6 já avaliaram')).toBeVisible();
      await expect(page.getByTestId('blind-round-cards')).toBeVisible();
      await expect(page.locator('[data-blind-card="hidden-score"]')).toHaveCount(4);
      await expect(page.locator('[data-blind-card="pending"]')).toHaveCount(2);

      // SECURITY ASSERTION: hidden scores and review bodies must NOT exist anywhere in the HTML!
      const blindHtml = await page.content();
      expect(blindHtml).not.toContain('Nota 9,5 de 10');
      expect(blindHtml).not.toContain('Nota 8,5 de 10');
      expect(blindHtml).not.toContain('Nota 9,0 de 10');
      expect(blindHtml).not.toContain('Sol em forma de disco');
      expect(blindHtml).not.toContain('Alegria pura e guitarra afiada');
      expect(blindHtml).not.toContain('Energia solar do primeiro ao último acorde');
      expect(blindHtml).not.toContain('Samba-rock com energia solar');
      expect(blindHtml).not.toContain('data-testid="round-reveal"');

      // Click "Avaliar" to go to Acabou Chorare album page
      await page.getByRole('link', { name: 'Avaliar', exact: true }).click();
      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);

      // Publish Você's rating (8.5)
      await page.getByRole('button', { name: 'Aumentar nota em 0,5' }).click();
      await page.getByRole('button', { name: 'Publicar nota' }).click();
      publishedReview = true;

      const reviewRegion = page.getByRole('region', { name: 'Sua avaliação' });
      await expect(reviewRegion.getByRole('status')).toContainText('Nota publicada');

      // CTA offers direct link to the round reveal
      const revealLink = reviewRegion.getByRole('link', { name: 'Ver as notas da rodada' });
      await expect(revealLink).toBeVisible();
      await revealLink.click();

      await expect(page).toHaveURL(new RegExp(`${groupHref}/rodadas/5$`));

      // First view plays THE REVEAL ("virar o disco")
      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toBeVisible();
      // The server renders 'static'; 'animating' appears after hydration, which can take
      // several seconds on a cold dev-server compile.
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'animating', {
        timeout: 15_000,
      });
      await expect(revealSection.locator('[data-flip-animated="true"]')).toHaveCount(4);

      // All 5 scores, dot plot, and reviews are now visible
      await expect(page.getByTestId('group-dot-plot')).toBeVisible();
      await expect(page.getByText('5 de 6 avaliaram')).toBeVisible();
      await expect(page.getByText('Sol em forma de disco')).toBeVisible();

      // Reloading the round page shows static result (reveal remembered in localStorage)
      await page.reload();
      await expect(page.getByTestId('round-reveal')).toHaveAttribute('data-reveal-mode', 'static');
    } finally {
      if (publishedReview && groupHref) {
        // Not swallowed: a failed cleanup must fail the run instead of silently
        // leaving the shared demo round at "5 de 6".
        await removeOwnRoundReview(page, groupHref);
      }
    }
  });

  test('a member who already rated (Nina) sees the scores immediately on Round 5 and past rounds in Rodadas tab', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    const groupHref = await openDomingoDeDisco(page);

    // Check Rodadas tab lists all 5 rounds
    await page.getByRole('link', { name: 'Rodadas', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${groupHref}\\?aba=rodadas$`));
    const roundsList = page.getByRole('list', { name: 'Histórico de rodadas' });
    await expect(roundsList).toBeVisible();
    await expect(roundsList.getByRole('listitem')).toHaveCount(5);

    // Open Round 5 (Nina has already rated Acabou Chorare)
    await page.goto(`${groupHref}/rodadas/5`);
    await expect(page.getByTestId('round-reveal')).toBeVisible();
    await expect(page.getByTestId('group-dot-plot')).toBeVisible();
    await expect(page.getByText('4 de 6 avaliaram')).toBeVisible();
    await expect(page.getByText('Sol em forma de disco')).toBeVisible();
  });

  test('with prefers-reduced-motion emulated, revealed scores render without flip animation', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Nina');
      const groupHref = await openDomingoDeDisco(page);

      await page.goto(`${groupHref}/rodadas/5`);
      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toBeVisible();
      await expect(revealSection).toHaveAttribute('data-reduced-motion', 'true');
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'static');
      await expect(revealSection.locator('[data-flip-animated="true"]')).toHaveCount(0);
      await expect(page.getByText('4 de 6 avaliaram')).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
