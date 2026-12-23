import { expect, test } from '@playwright/test';

test.describe('M8f phase D — profile and match pages in English (NEXT_LOCALE=en)', () => {
  test('renders profile not-found UI in English for visitors with NEXT_LOCALE=en cookie', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    const resolvedBaseUrl = baseURL ?? 'http://127.0.0.1:3180';

    await context.addCookies([
      {
        name: 'NEXT_LOCALE',
        value: 'en',
        url: resolvedBaseUrl,
      },
    ]);

    const page = await context.newPage();

    try {
      await page.goto('/u/usuario_inexistente_en_phase_d_999');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(
        page.getByRole('heading', { name: 'Profile not found', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('main').getByRole('link', { name: 'Sign in to Lado B' }),
      ).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('renders profile, followers, following, and match pages in English when NEXT_LOCALE=en cookie is set', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    const resolvedBaseUrl = baseURL ?? 'http://127.0.0.1:3180';

    await context.addCookies([
      {
        name: 'NEXT_LOCALE',
        value: 'en',
        url: resolvedBaseUrl,
      },
    ]);

    const page = await context.newPage();

    try {
      await page.goto('/login');
      const ninaButton = page.getByRole('button', { name: /Nina/i });
      const hasDevLogin = (await ninaButton.count()) > 0;
      test.skip(!hasDevLogin, 'Dev login / Supabase env not configured in this worktree');

      await ninaButton.click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      // Own profile (/u/nina)
      await page.goto('/u/nina');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('heading', { name: 'Nina', exact: true })).toBeVisible();
      // The sidebar nav also has a 'Recap' link; target the profile one.
      await expect(page.locator('main').getByRole('link', { name: 'Recap' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Edit profile' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Numbers' })).toBeVisible();
      await expect(page.getByText('Score distribution').filter({ visible: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Taste by genre' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Reviews' })).toBeVisible();

      // Followers & Following pages in English
      await page.goto('/u/nina/seguidores');
      await expect(page.getByRole('heading', { name: 'Nina', exact: true })).toBeVisible();
      const followTabs = page.getByRole('navigation', { name: 'Followers and following' });
      await expect(followTabs.getByRole('link', { name: /follower/i })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await followTabs.getByRole('link', { name: /following/i }).click();
      await expect(page).toHaveURL(/\/u\/nina\/seguindo$/);
      await expect(followTabs.getByRole('link', { name: /following/i })).toHaveAttribute(
        'aria-current',
        'page',
      );

      // Other user profile (/u/rafa)
      await page.goto('/u/rafa');
      await expect(page.getByRole('heading', { name: 'Rafa', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Match with you' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'See comparison' })).toBeVisible();

      // Match page (/match/rafa)
      await page.getByRole('link', { name: 'See comparison' }).click();
      await expect(page).toHaveURL(/\/match\/rafa$/);
      await expect(page.getByRole('heading', { name: 'You and Rafa' })).toBeVisible();
      await expect(page.getByText('how it’s calculated')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Biggest clash' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'You agree on' })).toBeVisible();
      await expect(
        page.getByRole('heading', { name: 'Genres' }).filter({ visible: true }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();

      // Recap page (/retrospectiva)
      await page.goto('/retrospectiva');
      await expect(page.getByRole('heading', { name: 'Your recap' })).toBeVisible();
      const periodNav = page.getByRole('navigation', { name: 'Recap period' });
      await expect(periodNav.getByRole('link', { name: 'Week' })).toBeVisible();
      await expect(periodNav.getByRole('link', { name: 'Month' })).toBeVisible();
      await expect(periodNav.getByRole('link', { name: 'Year' })).toBeVisible();
      await expect(periodNav.getByRole('link', { name: 'All time' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
