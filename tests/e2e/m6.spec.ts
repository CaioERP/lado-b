import { expect, test, type Page } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

async function devLoginAs(page: Page, userName: 'Nina' | 'Rafa' | 'Você'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function getGroupHrefByName(page: Page, name: string): Promise<string> {
  await page.goto('/grupos');
  const link = page.getByRole('link', { name: new RegExp(name, 'i') }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^\/grupos\/[0-9a-f-]+$/);
  return href!;
}

test.describe
  .serial('M6 social: group-scoped reactions/comments, notifications, and polêmica', () => {
  test('Nina reacts and comments on Rafa review on closed Round 2; Rafa sees bell count and notification links to the round', async ({
    browser,
    page,
  }) => {
    const commentBody = `Comentário E2E M6 (${Date.now()})`;
    let domingoHref: string | null = null;
    let reactedRisada = false;
    let postedComment = false;

    const rafaContext = await browser.newContext();
    const rafaPage = await rafaContext.newPage();

    try {
      // 1. Rafa logs in first and marks existing notifications read so we have a clean baseline.
      await devLoginAs(rafaPage, 'Rafa');
      await rafaPage.goto('/notificacoes');
      await expect(rafaPage.getByRole('heading', { name: 'Notificações' })).toBeVisible();
      const markAllBtn = rafaPage.getByRole('button', { name: 'Marcar como lidas' });
      if (await markAllBtn.isVisible()) {
        await markAllBtn.click();
        await expect(markAllBtn).toBeHidden();
      }
      await rafaPage.goto('/');
      const rafaBell = rafaPage
        .getByTestId('notifications-bell-desktop')
        // While the shell streams, a hidden copy of the menu also exists in the page.
        .filter({ visible: true });
      await expect(rafaBell).toHaveAttribute('data-unread-count', '0');

      // 2. Nina logs in, goes to Domingo de Disco -> closed Round 2 (Blonde).
      await devLoginAs(page, 'Nina');
      domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');

      await page.goto(`${domingoHref}/rodadas/2`);
      await scrollRevealIntoView(page, { skip: true });
      await expect(page.getByRole('link', { name: /Domingo de Disco · Rodada 2/i })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: /Blonde/i })).toBeVisible();

      const reviewsList = page.getByRole('list', { name: 'Avaliações da Rodada 2' });
      const rafaReviewItem = reviewsList.locator('> li').filter({ hasText: '@rafa' });
      await expect(rafaReviewItem).toBeVisible();

      // Toggle a fresh reaction (Risada) on Rafa's review via the "Reagir" picker (F13).
      let risadaBtn = rafaReviewItem.getByRole('button', { name: /^Risada/ });
      if (
        (await risadaBtn.count()) > 0 &&
        (await risadaBtn.getAttribute('aria-pressed')) === 'true'
      ) {
        await risadaBtn.click();
        await expect(risadaBtn).toHaveCount(0);
      }
      await rafaReviewItem.getByRole('button', { name: 'Reagir' }).click();
      await rafaReviewItem
        .getByTestId('reaction-picker')
        .getByRole('button', { name: /^Risada/ })
        .click();
      reactedRisada = true;
      risadaBtn = rafaReviewItem.getByRole('button', { name: /^Risada/ });
      await expect(risadaBtn).toHaveAttribute('aria-pressed', 'true');

      // Expand comments and post a new comment on Rafa's review.
      const commentsToggle = rafaReviewItem.getByTestId('review-comments-toggle');
      await commentsToggle.click();
      await expect(rafaReviewItem.getByTestId('review-comments-panel')).toBeVisible();

      const composer = rafaReviewItem.getByPlaceholder('Escreva um comentário...');
      await composer.fill(commentBody);
      await rafaReviewItem.getByRole('button', { name: 'Comentar', exact: true }).click();
      postedComment = true;

      await expect(rafaReviewItem.getByRole('status')).toContainText('Comentário publicado');
      await expect(rafaReviewItem.getByText(commentBody)).toBeVisible();

      // 3. Rafa refreshes and sees the bell unread count >= 2 (reaction + comment).
      await rafaPage.reload();
      const updatedBellCount = Number((await rafaBell.getAttribute('data-unread-count')) ?? '0');
      expect(updatedBellCount).toBeGreaterThanOrEqual(2);

      // Rafa clicks the bell -> opens /notificacoes -> sees notifications linking to Round 2.
      await rafaBell.click();
      await expect(rafaPage).toHaveURL(/\/notificacoes$/);
      await expect(rafaPage.getByRole('heading', { name: 'Hoje' })).toBeVisible();

      const commentNotifLink = rafaPage
        // Comments on the same review are grouped into one row ("comentou N vezes" on reruns).
        .getByRole('link', { name: /Nina comentou(?: \d+ vezes)? na sua avaliação de Blonde/i })
        .first();
      await expect(commentNotifLink).toBeVisible();
      const notifHref = await commentNotifLink.getAttribute('href');
      expect(notifHref).toMatch(new RegExp(`^${domingoHref}/rodadas/2#conversa-`));

      // Clicking the notification navigates to Round 2 (#conversa-<id>) and opens the comments panel automatically.
      await commentNotifLink.click();
      await expect(rafaPage).toHaveURL(new RegExp(`${domingoHref}/rodadas/2#conversa-`));
      await scrollRevealIntoView(rafaPage, { skip: true });
      const rafaOnRoundItem = rafaPage
        .getByRole('list', { name: 'Avaliações da Rodada 2' })
        .locator('> li')
        .filter({ hasText: '@rafa' });
      await expect(rafaOnRoundItem.getByTestId('review-comments-toggle')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      await expect(rafaOnRoundItem.getByTestId('review-comments-panel')).toBeVisible();
      await expect(rafaOnRoundItem.getByText(commentBody)).toBeVisible();

      // Clean up Rafa's unread notifications from this test run.
      await rafaPage.goto('/notificacoes');
      const rafaMarkAll = rafaPage.getByRole('button', { name: 'Marcar como lidas' });
      if (await rafaMarkAll.isVisible()) {
        await rafaMarkAll.click();
        await expect(rafaMarkAll).toBeHidden();
      }
    } finally {
      await rafaContext.close();

      // Not swallowed: any failed cleanup must fail the run so demo data stays clean.
      if (domingoHref && (postedComment || reactedRisada)) {
        await page.goto(`${domingoHref}/rodadas/2`);
        await scrollRevealIntoView(page);
        const rafaReviewItem = page
          .getByRole('list', { name: 'Avaliações da Rodada 2' })
          .locator('> li')
          .filter({ hasText: '@rafa' });

        if (postedComment) {
          const toggle = rafaReviewItem.getByTestId('review-comments-toggle');
          if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
            await toggle.click();
          }
          const testCommentRow = rafaReviewItem
            .getByRole('list', { name: 'Comentários' })
            .locator('> li')
            .filter({ hasText: commentBody });
          if ((await testCommentRow.count()) > 0) {
            await testCommentRow
              .first()
              .getByRole('button', { name: 'Excluir', exact: true })
              .click();
            await page
              .locator('dialog[open]')
              .getByRole('button', { name: 'Excluir comentário', exact: true })
              .click();
            await expect(testCommentRow).toHaveCount(0);
          }
        }

        if (reactedRisada) {
          const risadaBtn = rafaReviewItem.getByRole('button', { name: /^Risada/ });
          if (
            (await risadaBtn.count()) > 0 &&
            (await risadaBtn.getAttribute('aria-pressed')) === 'true'
          ) {
            await risadaBtn.click();
            await expect(risadaBtn).toHaveCount(0);
          }
        }
      }
    }
  });

  test('the same Blonde review shows completely separate comment threads in Domingo de Disco vs Clube do vinil, and none on public profile', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    const clubeHref = await getGroupHrefByName(page, 'Clube do vinil');

    // Open Blonde from Clube do vinil (Indicações tab — in Domingo de Disco it is Round 2)
    await page.goto(`${clubeHref}?aba=indicacoes`);
    await page
      .getByRole('list', { name: 'Discos indicados ao grupo' })
      .getByRole('link', { name: /Blonde/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);

    // Select Domingo de Disco in group comparison switcher
    const groupNav = page.getByRole('navigation', { name: 'Escolher grupo para comparar' });
    await groupNav.getByRole('link', { name: 'Domingo de Disco' }).click();
    await expect(page.getByRole('list', { name: 'Avaliações de Domingo de Disco' })).toBeVisible();

    const rafaInDomingo = page
      .getByRole('list', { name: 'Avaliações de Domingo de Disco' })
      .locator('> li')
      .filter({ hasText: '@rafa' });
    await rafaInDomingo.getByTestId('review-comments-toggle').click();
    await expect(
      rafaInDomingo.getByText(
        'No Domingo de Disco esse foi o disco que mais cresceu depois da segunda audição.',
      ),
    ).toBeVisible();
    await expect(
      rafaInDomingo.getByText(
        'Aqui no Clube do vinil essa prensagem merece audição inteira sem pausa.',
      ),
    ).toHaveCount(0);

    // Switch to Clube do vinil for the EXACT same review
    await groupNav.getByRole('link', { name: 'Clube do vinil' }).click();
    await expect(page.getByRole('list', { name: 'Avaliações de Clube do vinil' })).toBeVisible();

    const rafaInClube = page
      .getByRole('list', { name: 'Avaliações de Clube do vinil' })
      .locator('> li')
      .filter({ hasText: '@rafa' });
    await rafaInClube.getByTestId('review-comments-toggle').click();
    await expect(
      rafaInClube.getByText(
        'Aqui no Clube do vinil essa prensagem merece audição inteira sem pausa.',
      ),
    ).toBeVisible();
    await expect(
      rafaInClube.getByText(
        'No Domingo de Disco esse foi o disco que mais cresceu depois da segunda audição.',
      ),
    ).toHaveCount(0);

    // Outside group context (public profile): ZERO reaction/comment bars
    await page.goto('/u/rafa');
    await expect(page.getByRole('heading', { name: 'Rafa' })).toBeVisible();
    await expect(page.getByTestId('review-social-bar')).toHaveCount(0);
  });

  test('polêmica renders as a badge on Domingo de Disco group page and full block on closed Round 3 reveal', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');

    // Group page replaces standalone PolemicaBlock with the Polêmica badge on the disc row (BRAT / Round 3)
    await page.goto(domingoHref);
    await expect(page.getByTestId('group-polemica')).toHaveCount(0);
    const round3Row = page
      .getByRole('list', { name: 'Histórico de rodadas' })
      .locator('> li')
      .filter({ hasText: 'Rodada 3' });
    await expect(round3Row).toBeVisible();
    await expect(round3Row).toContainText(/BRAT/i);
    await expect(round3Row.getByTestId('group-score-polemica')).toHaveText('Polêmica');

    // Closed Round 3 reveal page shows Polêmica badge that opens the detail sheet on click
    await page.goto(`${domingoHref}/rodadas/3`);
    await scrollRevealIntoView(page, { skip: true });
    const roundPolemica = page.getByTestId('round-polemica');
    await expect(roundPolemica).toBeVisible();
    await expect(roundPolemica).toContainText(/Polêmica:/);
    await roundPolemica.click();
    const polemicaDialog = page.locator('dialog[open]');
    await expect(polemicaDialog).toBeVisible();
    await expect(polemicaDialog).toContainText('Polêmica na rodada');
    await expect(polemicaDialog).toContainText('3.5');
    await expect(polemicaDialog).toContainText('9.5');
    await expect(polemicaDialog).toContainText('Léo');
    await expect(polemicaDialog).toContainText('Bia');
    await page.keyboard.press('Escape');
    await expect(polemicaDialog).toBeHidden();
  });
});
