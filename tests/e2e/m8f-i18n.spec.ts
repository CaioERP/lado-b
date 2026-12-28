import { expect, test } from '@playwright/test';

test.describe('Language switching (pt-BR <-> en)', () => {
  test('switches to English from the public header on /, persists across routes, and switches back to Portuguese', async ({
    page,
  }) => {
    await page.goto('/');

    // Default locale from Playwright config is pt-BR
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
    ).toBeVisible();

    await expect(page.locator('footer').getByTestId('language-switch-link')).toHaveCount(0);
    const switchToEn = page.locator('header').getByTestId('language-switch-link');
    await expect(switchToEn).toBeVisible();
    await expect(switchToEn).toHaveText('English');
    await switchToEn.click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Album scores with friends' }),
    ).toBeVisible();
    await expect(page.locator('header').getByTestId('language-switch-link')).toHaveText(
      'Português',
    );

    // Cookie persists across navigations
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('tab', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible();
    await expect(page.locator('footer').getByTestId('language-switch-link')).toHaveCount(0);
    await expect(page.getByTestId('language-switch-link')).toBeVisible();

    await page.goto('/privacidade');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy & terms' })).toBeVisible();

    // Switch back to Portuguese from /
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.locator('header').getByTestId('language-switch-link').click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
    ).toBeVisible();
    await expect(page.locator('header').getByTestId('language-switch-link')).toHaveText('English');
  });

  test('switches language from /login top-right button and updates html[lang]', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.locator('footer').getByTestId('language-switch-link')).toHaveCount(0);

    const switchBtn = page.getByTestId('language-switch-link');
    await expect(switchBtn).toBeVisible();
    await expect(switchBtn).toHaveText('English');
    await switchBtn.click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(switchBtn).toHaveText('Português');
    await switchBtn.click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(switchBtn).toHaveText('English');
  });

  test('auto-detects English from Accept-Language when no NEXT_LOCALE cookie is set', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      locale: 'en-US',
    });
    const page = await context.newPage();

    try {
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Album scores with friends' }),
      ).toBeVisible();
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
    } finally {
      await context.close();
    }
  });

  test('authenticated user can switch language from the desktop sidebar on home and back', async ({
    page,
  }) => {
    await page.goto('/login');
    const ninaButton = page.getByRole('button', { name: /Nina/i });
    const hasDevLogin = (await ninaButton.count()) > 0;
    test.skip(!hasDevLogin, 'Dev login / Supabase env not configured in this worktree');

    await ninaButton.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.locator('footer').getByTestId('language-switch-link')).toHaveCount(0);

    const sidebarSwitch = page.getByRole('complementary').getByTestId('language-switch-link');
    await expect(sidebarSwitch).toBeVisible();
    await sidebarSwitch.click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

    await sidebarSwitch.click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
  });

  test('authenticated mobile user sees language switch and sign out only on own profile bar', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();

    try {
      await page.goto('/login');
      const ninaButton = page.getByRole('button', { name: /Nina/i });
      const hasDevLogin = (await ninaButton.count()) > 0;
      test.skip(!hasDevLogin, 'Dev login / Supabase env not configured in this worktree');

      await ninaButton.click();
      await expect(page).toHaveURL(/\/$/);

      await page.goto('/u/nina');
      const accountBar = page.getByTestId('profile-account-bar');
      await expect(accountBar).toBeVisible();
      await expect(accountBar.getByRole('button', { name: 'Sair' })).toBeVisible();

      const switchBtn = accountBar.getByTestId('language-switch-link');
      await expect(switchBtn).toHaveText('English');
      await switchBtn.click();

      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(switchBtn).toHaveText('Português');
      await expect(accountBar.getByRole('button', { name: 'Sign out' })).toBeVisible();

      await switchBtn.click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
      await expect(switchBtn).toHaveText('English');

      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(375);

      await page.goto('/u/leo');
      await expect(page.getByTestId('profile-account-bar')).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
});
