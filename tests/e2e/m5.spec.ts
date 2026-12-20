import { expect, test, type Page } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

async function devLoginAs(page: Page, userName: 'Você' | 'Nina'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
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
  await scrollRevealIntoView(page);
  const albumHref = await page.locator('main a[href^="/album/"]').first().getAttribute('href');
  expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
  await page.goto(albumHref!);
  const albumUrl = page.url();

  const headerScore = page.getByTestId('album-header-score');
  const editBtn = headerScore.getByRole('button', { name: 'Editar', exact: true });
  const rateBtn = headerScore.getByRole('button', { name: 'Avaliar', exact: true });
  await expect(editBtn.or(rateBtn)).toBeVisible();

  if (await editBtn.isVisible()) {
    await editBtn.click();
    const dialog = page.locator('dialog[open]');
    await dialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
    await dialog
      .getByTestId('rating-delete-confirm')
      .getByRole('button', { name: 'Apagar avaliação', exact: true })
      .click();
    await expect(rateBtn).toBeVisible();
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

      // Group page shows open Round 5 Surface with "4 de 6" and "Avaliar" linking to ?avaliar=1
      const roundBlock = page.getByTestId('featured-round-card');
      await expect(roundBlock).toBeVisible();
      await expect(roundBlock.getByRole('heading', { name: /Rodada 5/ })).toBeVisible();
      await expect(roundBlock).toContainText('4 de 6');
      const groupRateLink = roundBlock.getByRole('link', { name: 'Avaliar', exact: true });
      await expect(groupRateLink).toBeVisible();
      await expect(groupRateLink).toHaveAttribute('href', `${groupHref}/rodadas/5?avaliar=1`);

      // Open Round 5 page directly — compact avatar strip (F10)
      await page.goto(`${groupHref}/rodadas/5`);
      await scrollRevealIntoView(page);
      await expect(page.getByRole('heading', { name: 'Rodada 5' })).toBeVisible();
      await expect(page.getByText('4 de 6 já avaliaram')).toBeVisible();
      const blindStrip = page.getByTestId('blind-round-progress');
      await expect(blindStrip).toBeVisible();
      await expect(blindStrip.locator('[data-blind-member="rated"]')).toHaveCount(4);
      await expect(blindStrip.locator('[data-blind-member="pending"]')).toHaveCount(2);
      await expect(blindStrip).toContainText('Léo ainda não');
      await expect(blindStrip).toContainText('Bia já avaliou');

      // SECURITY ASSERTION: hidden scores and review bodies must NOT exist anywhere in the HTML!
      const blindHtml = await page.content();
      expect(blindHtml).not.toContain('Nota 9.5 de 10');
      expect(blindHtml).not.toContain('Nota 8.5 de 10');
      expect(blindHtml).not.toContain('Nota 9.0 de 10');
      expect(blindHtml).not.toContain('Sol em forma de disco');
      expect(blindHtml).not.toContain('Alegria pura e guitarra afiada');
      expect(blindHtml).not.toContain('Energia solar do primeiro ao último acorde');
      expect(blindHtml).not.toContain('Samba-rock com energia solar');
      expect(blindHtml).not.toContain('data-testid="round-reveal"');

      // F8: Clicking "Avaliar" on the open round opens an accessible rating Sheet in-place;
      // Esc closes it, and publishing reloads directly into the reveal.
      const rateBtn = page.getByRole('button', { name: 'Avaliar', exact: true });
      await expect(rateBtn).toBeVisible();
      await rateBtn.click();

      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();
      await expect(
        ratingDialog.getByRole('heading', { name: /Avaliar Acabou Chorare/i }),
      ).toBeVisible();
      await expect(ratingDialog.getByRole('button', { name: 'Publicar nota' })).toBeDisabled();

      // Esc closes the sheet cleanly
      await page.keyboard.press('Escape');
      await expect(ratingDialog).toBeHidden();

      // Open again and publish Você's rating (8.5) directly from the round sheet
      await rateBtn.click();
      await expect(ratingDialog).toBeVisible();
      await ratingDialog
        .getByRole('radiogroup', { name: 'Nota de 0 a 10' })
        .getByRole('radio', { name: 'Nota 8', exact: true })
        .click();
      await ratingDialog.getByRole('button', { name: 'Aumentar nota em 0.5' }).click();
      await expect(ratingDialog.getByTestId('composer-score-status')).toHaveText('Nota 8.5 de 10');
      await ratingDialog.getByRole('button', { name: 'Publicar nota' }).click();
      publishedReview = true;

      await expect(ratingDialog).toBeHidden();
      await expect(page).toHaveURL(new RegExp(`${groupHref}/rodadas/5$`));

      // First view plays THE REVEAL ("virar o disco") in ascending score order
      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toBeVisible();
      await scrollRevealIntoView(page);
      // The server renders 'static'; 'animating' appears after hydration + IntersectionObserver.
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'animating', {
        timeout: 15_000,
      });
      await expect(revealSection.getByTestId('round-reveal-status')).toHaveText('Virando o disco');
      await expect(revealSection.getByRole('button', { name: 'Virar tudo' })).toBeVisible();
      await expect(revealSection.locator('[data-flip-animated="true"]')).toHaveCount(4);

      const cardScores = await revealSection
        .locator('[data-reveal-score]')
        .evaluateAll((nodes) =>
          nodes.map((node) => Number(node.getAttribute('data-reveal-score'))),
        );
      expect(cardScores).toHaveLength(5);
      for (let i = 1; i < cardScores.length; i += 1) {
        expect(cardScores[i]).toBeGreaterThanOrEqual(cardScores[i - 1]!);
      }

      // After the last card finishes flipping, status changes to "Lado B aberto",
      // revealed cards stay on screen face-up, the reviews list appears below, and stats appear.
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'static');
      await expect(revealSection.getByTestId('round-reveal-status')).toHaveText('Lado B aberto');
      await expect(revealSection.getByTestId('round-reveal-cards')).toBeVisible();
      await expect(revealSection.locator('[data-flip-animated="true"]')).toHaveCount(0);
      await expect(revealSection.getByTestId('round-reviews-list')).toBeVisible();
      await expect(revealSection.getByRole('button', { name: 'Ver de novo' })).toBeVisible();

      // All 5 scores, dot plot, and reviews are now visible
      await expect(page.getByTestId('group-dot-plot')).toBeVisible();
      await expect(page.getByText('5 de 6 avaliaram')).toBeVisible();
      await expect(page.getByText('Sol em forma de disco')).toBeVisible();

      // Reloading the round page shows static result immediately (reveal remembered in localStorage)
      await page.reload();
      await expect(page.getByTestId('round-reveal')).toHaveAttribute('data-reveal-mode', 'static');
      await expect(page.getByTestId('round-reveal-status')).toHaveText('Lado B aberto');
      await expect(page.getByTestId('round-reveal-cards')).toBeVisible();
      await expect(
        page.getByTestId('round-reveal').locator('[data-flip-animated="true"]'),
      ).toHaveCount(0);
      await expect(page.getByTestId('round-reviews-list')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ver de novo' })).toBeVisible();

      // F32: ?avaliar=1 is ignored when the viewer has already rated the open round
      await page.goto(`${groupHref}/rodadas/5?avaliar=1`);
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(page.getByTestId('round-reveal')).toBeVisible();
    } finally {
      if (publishedReview && groupHref) {
        // Not swallowed: a failed cleanup must fail the run instead of silently
        // leaving the shared demo round at "5 de 6".
        await removeOwnRoundReview(page, groupHref);
      }
    }
  });

  test('F6: album page shows open-round banner at top of composer and redirects straight to round reveal on publish', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');

    let groupHref: string | null = null;
    let publishedReview = false;

    try {
      groupHref = await openDomingoDeDisco(page);
      const albumUrl = await removeOwnRoundReview(page, groupHref);

      await page.goto(albumUrl);
      const pageBanner = page.getByTestId('album-open-round-banner');
      await expect(pageBanner).toBeVisible();
      await expect(pageBanner).toContainText(
        'Conta para a Rodada 5 · Domingo de Disco. As notas dos amigos viram quando você publicar.',
      );

      // Open rating drawer -> same banner sits above the score picker inside the sheet
      await page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Avaliar', exact: true })
        .click();
      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();
      const sheetBanner = ratingDialog.getByTestId('composer-open-round-banner');
      await expect(sheetBanner).toBeVisible();
      await expect(sheetBanner).toContainText(
        'Conta para a Rodada 5 · Domingo de Disco. As notas dos amigos viram quando você publicar.',
      );

      const bannerBox = await sheetBanner.boundingBox();
      const scoreGroupBox = await ratingDialog
        .getByRole('radiogroup', { name: 'Nota de 0 a 10' })
        .boundingBox();
      expect(bannerBox).not.toBeNull();
      expect(scoreGroupBox).not.toBeNull();
      expect(bannerBox!.y).toBeLessThan(scoreGroupBox!.y);

      // Publish redirects directly to Round 5 reveal
      await ratingDialog
        .getByRole('radiogroup', { name: 'Nota de 0 a 10' })
        .getByRole('radio', { name: 'Nota 9', exact: true })
        .click();
      await ratingDialog.getByRole('button', { name: 'Publicar nota' }).click();
      publishedReview = true;

      await expect(page).toHaveURL(new RegExp(`${groupHref}/rodadas/5$`));
      await scrollRevealIntoView(page);
      await expect(page.getByTestId('round-reveal')).toBeVisible();
    } finally {
      if (publishedReview && groupHref) {
        await removeOwnRoundReview(page, groupHref);
      }
    }
  });

  test('a member who already rated (Nina) sees the scores immediately on Round 5 and past rounds in Rodadas tab', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    const groupHref = await openDomingoDeDisco(page);

    // Rodadas tab is first and default (F18), listing all 5 rounds immediately
    await expect(page.getByRole('link', { name: 'Rodadas', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const roundsList = page.getByRole('list', { name: 'Histórico de rodadas' });
    await expect(roundsList).toBeVisible();
    await expect(roundsList.getByRole('listitem')).toHaveCount(5);

    // Open Round 5 (Nina has already rated Acabou Chorare)
    await page.goto(`${groupHref}/rodadas/5`);
    await scrollRevealIntoView(page, { skip: true });
    await expect(page.getByTestId('round-reveal')).toBeVisible();
    await expect(page.getByTestId('group-dot-plot')).toBeVisible();
    await expect(page.getByText('4 de 6 avaliaram')).toBeVisible();
    await expect(page.getByText('Sol em forma de disco')).toBeVisible();
  });

  test('with prefers-reduced-motion emulated, revealed scores and group finale render immediately without animation', async ({
    browser,
  }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Nina');
      const groupHref = await openDomingoDeDisco(page);

      await page.goto(`${groupHref}/rodadas/3`);
      await scrollRevealIntoView(page);
      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toBeVisible();
      await expect(revealSection).toHaveAttribute('data-reduced-motion', 'true');
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'static');
      await expect(revealSection.getByTestId('round-reveal-status')).toHaveText('Lado B aberto');
      await expect(revealSection.locator('[data-flip-animated="true"]')).toHaveCount(0);
      await expect(revealSection.getByTestId('round-reveal-cards')).toBeVisible();
      await expect(revealSection.getByTestId('round-reviews-list')).toBeVisible();
      await expect(revealSection.getByRole('button', { name: 'Ver de novo' })).toHaveCount(0);

      // Group score and polêmica block are visible immediately without animation,
      // and duplicate "Polêmica" pill is hidden on the round page (F2, F26).
      const badge = page.getByTestId('group-score-badge');
      await expect(badge).toBeVisible();
      await expect(badge.getByTestId('group-score-polemica')).toHaveCount(0);
      await expect(page.getByTestId('round-polemica')).toBeVisible();

      // Ascending order and strong disagreement coral tone (Léo 3.5 & Bia 9.5 vs mean 6.3)
      const listScores = await page.locator('[data-review-score]').evaluateAll((nodes) =>
        nodes.map((node) => ({
          score: Number(node.getAttribute('data-review-score')),
          tone: node.getAttribute('data-score-tone'),
        })),
      );
      expect(listScores.map((item) => item.score)).toEqual([3.5, 5, 5.5, 7, 7.5, 9.5]);
      expect(listScores[0]!.tone).toBe('conflict');
      expect(listScores[listScores.length - 1]!.tone).toBe('conflict');
    } finally {
      await context.close();
    }
  });

  test('closed round reveals in ascending order, holds Nota do grupo until after the last card, supports "Virar tudo", and shows "Você escolheu" for picker', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      // Você picked Round 3 (BRAT) in Domingo de Disco
      await devLoginAs(page, 'Você');
      const groupHref = await openDomingoDeDisco(page);

      // 1. Round 3: picker sees "Você escolheu", Nota do grupo & Polêmica are hidden during flip,
      // and clicking "Virar tudo" skips straight to the final unified list + finale.
      await page.goto(`${groupHref}/rodadas/3`);
      await scrollRevealIntoView(page);
      await expect(page.getByTestId('round-picker-label')).toHaveText('Você escolheu');

      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'animating');
      await expect(revealSection.getByTestId('round-reveal-status')).toHaveText('Virando o disco');

      // Group score and polêmica MUST NOT spoil the reveal while cards are still flipping (F2)
      await expect(page.getByTestId('group-score-badge')).toHaveCount(0);
      await expect(page.getByTestId('round-polemica')).toHaveCount(0);

      // Flip cards are ordered in ascending score order (F3)
      const flipScores = await revealSection
        .locator('[data-reveal-score]')
        .evaluateAll((nodes) =>
          nodes.map((node) => Number(node.getAttribute('data-reveal-score'))),
        );
      expect(flipScores).toEqual([3.5, 5, 5.5, 7, 7.5, 9.5]);

      // Skip with "Virar tudo" -> immediately transitions to "Lado B aberto", keeping cards visible with finale + list below
      await revealSection.getByRole('button', { name: 'Virar tudo' }).click();
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'static');
      await expect(revealSection.getByTestId('round-reveal-status')).toHaveText('Lado B aberto');
      await expect(revealSection.getByTestId('round-reveal-cards')).toBeVisible();
      await expect(revealSection.locator('[data-flip-animated="true"]')).toHaveCount(0);
      await expect(revealSection.getByTestId('round-reviews-list')).toBeVisible();
      await expect(page.getByTestId('group-score-badge')).toBeVisible();
      await expect(page.getByTestId('round-polemica')).toBeVisible();

      // Replay with "Ver de novo" -> restarts animation, and "Virar tudo" skips back cleanly
      await revealSection.getByRole('button', { name: 'Ver de novo' }).click();
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'animating');
      await expect(revealSection.getByTestId('round-reveal-status')).toHaveText('Virando o disco');
      await revealSection.getByRole('button', { name: 'Virar tudo' }).click();
      await expect(revealSection).toHaveAttribute('data-reveal-mode', 'static');

      // 2. Round 4 (In Rainbows, picked by Bia): let the animation finish naturally;
      // Nota do grupo enters ONLY after the last card finishes flipping, below the revealed cards and above the reviews list.
      await page.goto(`${groupHref}/rodadas/4`);
      await scrollRevealIntoView(page);
      await expect(page.getByTestId('round-picker-label')).toHaveText('Escolhido por Bia');

      const r4Reveal = page.getByTestId('round-reveal');
      await expect(r4Reveal).toHaveAttribute('data-reveal-mode', 'animating');
      await expect(page.getByTestId('group-score-badge')).toHaveCount(0);

      // Wait for natural completion (~7.6s for 6 members)
      await expect(r4Reveal).toHaveAttribute('data-reveal-mode', 'static');
      await expect(r4Reveal.getByTestId('round-reveal-status')).toHaveText('Lado B aberto');
      await expect(page.getByTestId('group-score-badge')).toBeVisible();

      // Finale (Nota do grupo) sits below the revealed cards and above the full reviews list
      const cardsBox = await page.getByTestId('round-reveal-cards').boundingBox();
      const badgeBox = await page.getByTestId('group-score-badge').boundingBox();
      const listBox = await page.getByTestId('round-reviews-list').boundingBox();
      expect(cardsBox).not.toBeNull();
      expect(badgeBox).not.toBeNull();
      expect(listBox).not.toBeNull();
      expect(badgeBox!.y).toBeGreaterThanOrEqual(cardsBox!.y + cardsBox!.height - 2);
      expect(listBox!.y).toBeGreaterThanOrEqual(badgeBox!.y + badgeBox!.height - 2);

      // Bia's 5.0 against 8.6 mean is highlighted in conflict (coral) tone (F11)
      const biaItem = page.locator('[data-review-score="5"]');
      await expect(biaItem).toHaveAttribute('data-score-tone', 'conflict');
    } finally {
      await context.close();
    }
  });
});
