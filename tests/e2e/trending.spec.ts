import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function deleteOwnReviewIfPresent(page: Page): Promise<void> {
  const headerScore = page.getByTestId('album-header-score');
  const editBtn = headerScore.getByRole('button', { name: 'Editar', exact: true });
  const rateBtn = headerScore.getByRole('button', { name: 'Avaliar', exact: true });
  await expect(editBtn.or(rateBtn)).toBeVisible();
  if (await editBtn.isVisible()) {
    await editBtn.click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
    await dialog
      .getByTestId('rating-delete-confirm')
      .getByRole('button', { name: 'Apagar avaliação', exact: true })
      .click();
    await expect(rateBtn).toBeVisible({ timeout: 10_000 });
  }
}

test.describe.serial('Em alta — weekly trending albums & reviewers', () => {
  test('new review appears on /em-alta with reviewer avatar link, people section, sort toggle, and home preview', async ({
    browser,
    page,
  }) => {
    const leoContext = await browser.newContext();
    const leoPage = await leoContext.newPage();

    let albumUrl: string | null = null;
    let reviewPublished = false;

    try {
      // Nina rates Rumours (seeded in catalog, left unreviewed by Nina for E2E).
      await devLoginAs(page, 'Nina');
      await page.goto('/buscar?q=Rumours+Fleetwood+Mac');

      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await expect(resultsList).toBeVisible();
      const rumoursRow = resultsList.getByRole('link', { name: /Rumours.*Fleetwood Mac/i }).first();
      await expect(rumoursRow).toBeVisible();
      await rumoursRow.click();

      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      albumUrl = page.url();
      await expect(page.getByRole('heading', { level: 1, name: /Rumours/i })).toBeVisible();

      // Clean up any leftover review from an interrupted prior run.
      await deleteOwnReviewIfPresent(page);

      await page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Avaliar', exact: true })
        .click();
      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();

      const scoreGroup = ratingDialog.getByRole('radiogroup', { name: 'Nota de 0 a 10' });
      await scoreGroup.getByRole('radio', { name: 'Nota 9', exact: true }).click();

      const reviewBody = `Clássico absoluto do início ao fim, cada faixa brilha (e2e-trending ${Date.now()}).`;
      await ratingDialog.getByLabel('Comentário').fill(reviewBody);

      const publishBtn = ratingDialog.getByRole('button', { name: 'Publicar nota' });
      await expect(publishBtn).toBeEnabled();
      await publishBtn.click();
      reviewPublished = true;
      await expect(ratingDialog).toBeHidden();
      await expect(page.getByTestId('album-rating-notice')).toContainText('Nota publicada');

      // Another user (Léo) opens /em-alta and sees Rumours + Nina's avatar link + Nina in "Quem está avaliando".
      await devLoginAs(leoPage, 'Léo');
      await leoPage.goto('/em-alta');
      await expect(leoPage.getByRole('heading', { level: 1, name: 'Em alta' })).toBeVisible();

      const rankedList = leoPage.getByRole('list', { name: 'Discos em alta na semana' });
      await expect(rankedList).toBeVisible();

      const rumoursTrendingRow = rankedList.locator('[data-testid="trending-album-row"]', {
        hasText: /Rumours/i,
      });
      await expect(rumoursTrendingRow).toBeVisible();
      await expect(
        rumoursTrendingRow.getByRole('link', { name: /Rumours/i }).first(),
      ).toHaveAttribute('href', /\/album\/[0-9a-f-]+$/);

      const ninaAvatarLink = rumoursTrendingRow.getByRole('link', { name: 'Perfil de Nina' });
      await expect(ninaAvatarLink).toBeVisible();
      await expect(ninaAvatarLink).toHaveAttribute('href', '/u/nina');

      const peopleSection = leoPage.locator('section', {
        has: leoPage.getByRole('heading', { name: 'Quem está avaliando' }),
      });
      await expect(peopleSection).toBeVisible();
      const ninaPersonRow = peopleSection.getByRole('listitem').filter({ hasText: /@nina/i });
      await expect(ninaPersonRow).toBeVisible();
      await expect(
        ninaPersonRow.getByRole('button', { name: /^(Seguir|Seguindo) Nina$/ }),
      ).toBeVisible();

      // Sort toggle sets aria-current and updates the URL.
      const sortNav = leoPage.getByRole('navigation', { name: 'Ordenar discos em alta' });
      const mostReviewedLink = sortNav.getByRole('link', { name: 'Mais avaliados' });
      const topScoreLink = sortNav.getByRole('link', { name: 'Melhor nota' });

      await expect(mostReviewedLink).toHaveAttribute('aria-current', 'page');
      await expect(topScoreLink).not.toHaveAttribute('aria-current', 'page');

      await topScoreLink.click();
      await expect(leoPage).toHaveURL(/\/em-alta\?ordem=nota$/);
      await expect(topScoreLink).toHaveAttribute('aria-current', 'page');
      await expect(mostReviewedLink).not.toHaveAttribute('aria-current', 'page');

      await mostReviewedLink.click();
      await expect(leoPage).toHaveURL(/\/em-alta$/);
      await expect(mostReviewedLink).toHaveAttribute('aria-current', 'page');

      // Desktop (1280px = xl): Início shows the home rail (open rounds + who to follow), while
      // other routes keep the trending rail.
      await leoPage.goto('/');
      await expect(leoPage.getByTestId('home-rail')).toBeVisible();
      await expect(leoPage.getByTestId('trending-rail')).toHaveCount(0);

      // The Descobrir tab shows up to 5 covers of Em alta with "Ver tudo" -> /em-alta.
      await leoPage
        .getByRole('navigation', { name: 'Seções do início' })
        .getByRole('link', { name: 'Descobrir' })
        .click();
      await expect(leoPage).toHaveURL(/\/\?aba=descobrir$/);
      const desktopDiscoverTrending = leoPage.locator('section', {
        has: leoPage.locator('#home-trending-heading'),
      });
      await expect(desktopDiscoverTrending).toBeVisible();
      const desktopCoverCount = await desktopDiscoverTrending
        .getByRole('list', { name: 'Em alta na semana' })
        .getByRole('listitem')
        .count();
      expect(desktopCoverCount).toBeGreaterThanOrEqual(1);
      expect(desktopCoverCount).toBeLessThanOrEqual(5);

      // On other pages (e.g. /grupos), the desktop right rail shows weekly trending + who to follow.
      await leoPage.goto('/grupos');
      const rail = leoPage.getByTestId('trending-rail');
      await expect(rail).toBeVisible();

      const railList = rail.getByRole('list', { name: 'Discos mais avaliados na semana' });
      await expect(railList.getByRole('listitem').first()).toBeVisible();
      const railCount = await railList.getByRole('listitem').count();
      expect(railCount).toBeGreaterThanOrEqual(1);
      expect(railCount).toBeLessThanOrEqual(5);

      const seeAllLink = rail.getByRole('link', { name: 'Ver tudo' });
      await expect(seeAllLink).toHaveAttribute('href', '/em-alta');
      await seeAllLink.click();
      await expect(leoPage).toHaveURL(/\/em-alta$/);
      await expect(leoPage.getByRole('heading', { level: 1, name: 'Em alta' })).toBeVisible();
      // The rail is redundant on /em-alta itself.
      await expect(leoPage.getByTestId('trending-rail')).toHaveCount(0);

      // Mobile width: no rail, the Descobrir tab shows up to 5 covers of Em alta.
      await leoPage.setViewportSize({ width: 390, height: 844 });
      await leoPage.goto('/?aba=descobrir');
      const homeTrendingSection = leoPage.locator('section', {
        has: leoPage.locator('#home-trending-heading'),
      });
      await expect(homeTrendingSection).toBeVisible();
      await expect(leoPage.getByTestId('home-rail')).toBeHidden();
      const homeTrendingCount = await homeTrendingSection
        .getByRole('list', { name: 'Em alta na semana' })
        .getByRole('listitem')
        .count();
      expect(homeTrendingCount).toBeGreaterThanOrEqual(1);
      expect(homeTrendingCount).toBeLessThanOrEqual(5);
    } finally {
      await leoContext.close().catch(() => undefined);
      if (reviewPublished && albumUrl) {
        try {
          await page.goto(albumUrl);
          await deleteOwnReviewIfPresent(page);
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });

  test('open blind-round album reviews are hidden on /em-alta for a member who has not rated', async ({
    browser,
    page,
  }) => {
    const leoContext = await browser.newContext();
    const leoPage = await leoContext.newPage();

    try {
      // In Domingo de Disco, Round 5 (Acabou Chorare) is open: Nina rated it, Léo has not.
      await devLoginAs(page, 'Nina');
      await page.goto('/em-alta');
      await expect(page.getByRole('heading', { level: 1, name: 'Em alta' })).toBeVisible();

      const ninaSeesRound5Album = await page
        .locator('[data-testid="trending-album-row"]', { hasText: /Acabou Chorare/i })
        .waitFor({ state: 'visible', timeout: 5000 })
        .then(() => true)
        .catch(() => false);

      // Only assert differential visibility when the seeded Round 5 reviews fall inside the 7-day window.
      test.skip(
        !ninaSeesRound5Album,
        'Seeded open Round 5 (Acabou Chorare) reviews are outside the rolling 7-day window',
      );

      await devLoginAs(leoPage, 'Léo');
      // The seeded round has a fixed closes_at: once it passes, the reviews are no longer blind.
      // HomeRail streams inside Suspense, so waitFor is needed rather than instant isVisible().
      const round5StillOpen = await leoPage
        .getByTestId('home-rail-rounds')
        .getByTestId('home-round-row')
        .filter({ hasText: /Acabou Chorare/i })
        .waitFor({ state: 'visible', timeout: 5000 })
        .then(() => true)
        .catch(() => false);
      test.skip(!round5StillOpen, 'Seeded Round 5 (Acabou Chorare) is no longer open');

      await leoPage.goto('/em-alta');
      await expect(leoPage.getByRole('heading', { level: 1, name: 'Em alta' })).toBeVisible();
      await expect(
        leoPage.locator('[data-testid="trending-album-row"]', { hasText: /Acabou Chorare/i }),
      ).toHaveCount(0);
    } finally {
      await leoContext.close().catch(() => undefined);
    }
  });
});
