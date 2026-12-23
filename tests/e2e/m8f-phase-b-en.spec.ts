import { expect, test } from '@playwright/test';

test.describe('English UI (Phase B: search, album, queue, discover)', () => {
  test('renders Search and Album pages in English when NEXT_LOCALE=en cookie is set', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    await context.addCookies([
      {
        name: 'NEXT_LOCALE',
        value: 'en',
        url: baseURL ?? 'http://127.0.0.1:3160',
      },
    ]);
    const page = await context.newPage();

    try {
      await page.goto('/login');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      const ninaButton = page.getByRole('button', { name: /Nina/i });
      const hasDevLogin = (await ninaButton.count()) > 0;
      test.skip(!hasDevLogin, 'Dev login / Supabase env not configured in this worktree');

      await ninaButton.click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

      // Search page in English
      await page.goto('/buscar');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('heading', { level: 1, name: 'Search' })).toBeVisible();

      const searchInput = page.getByRole('searchbox', {
        name: /search album, artist, song, or person/i,
      });
      await expect(searchInput).toHaveAttribute('placeholder', 'Album, artist, song, or person');
      await searchInput.fill('Discovery Daft Punk');
      await searchInput.press('Enter');

      await expect(page).toHaveURL(/\/buscar\?q=Discovery/);
      await expect(page.getByRole('link', { name: 'All', exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(page.getByRole('link', { name: 'People' })).toBeVisible();
      const resultsList = page.getByRole('list', { name: 'Album search results' });
      await expect(resultsList).toBeVisible();

      const discoveryRow = resultsList.getByRole('link', { name: /Discovery.*Daft Punk/i }).first();
      await expect(discoveryRow).toBeVisible();
      await discoveryRow.click();

      // Album page in English
      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('heading', { name: /Discovery/i })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Listen', exact: true })).toBeVisible();
      const rateBtn = page
        .getByTestId('album-header-score')
        .getByRole('button', { name: 'Rate', exact: true });
      await expect(rateBtn).toBeVisible();
      await rateBtn.click();
      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();
      await expect(
        ratingDialog.getByRole('radiogroup', { name: 'Score from 0 to 10' }),
      ).toBeVisible();
      await expect(ratingDialog.getByRole('button', { name: 'Publish score' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(ratingDialog).toBeHidden();
      await expect(
        page.getByTestId('album-tracks-rail-section').getByRole('heading', { name: 'Tracks' }),
      ).toBeVisible();

      // Queue & Discover headings in English
      await page.goto('/fila');
      await expect(page.getByRole('heading', { level: 1, name: 'Queue' })).toBeVisible();

      await page.goto('/descobrir');
      await expect(page.getByRole('heading', { level: 1, name: 'Discover' })).toBeVisible();
      const levelNav = page.getByRole('navigation', { name: 'Discovery level' });
      await expect(levelNav.getByRole('link', { name: 'Familiar' })).toBeVisible();
      await expect(levelNav.getByRole('link', { name: 'Balanced' })).toBeVisible();
      await expect(levelNav.getByRole('link', { name: 'Lado B' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
