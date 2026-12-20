import { expect, test } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

test.describe('M8f Phase C — Groups, rounds reveal, social, and notifications in English', () => {
  test('renders group page, closed round reveal, and notifications in English with NEXT_LOCALE=en', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await context.addCookies([
        {
          name: 'NEXT_LOCALE',
          value: 'en',
          url: baseURL ?? 'http://127.0.0.1:3100',
        },
      ]);

      await page.goto('/login');
      const ninaButton = page.getByRole('button', { name: /Nina/i });
      const hasDevLogin = (await ninaButton.count()) > 0;
      test.skip(!hasDevLogin, 'Dev login / Supabase env not configured in this worktree');

      await ninaButton.click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();

      // 1. Groups list page in English
      await page.goto('/grupos');
      await expect(page.getByRole('heading', { level: 1, name: 'Groups' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Create group' })).toBeVisible();

      const domingoLink = page.getByRole('link', { name: /Domingo de Disco/i }).first();
      await expect(domingoLink).toBeVisible();
      const domingoHref = await domingoLink.getAttribute('href');
      expect(domingoHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

      // 2. Group page in English (tabs, header actions, Manage menu, controversy block)
      await page.goto(domingoHref!);
      await expect(page.getByRole('link', { name: 'Back to groups' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Add album' })).toBeVisible();
      // The sidebar nav also has a 'Recap' link; target the group header one.
      await expect(page.locator('main').getByRole('link', { name: 'Recap' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Manage' })).toBeVisible();

      const tabsNav = page.getByRole('navigation', { name: 'Group sections' });
      await expect(tabsNav.getByRole('link', { name: 'Rounds' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Albums' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Activity' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Awards' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Members' })).toBeVisible();

      const groupPolemica = page.getByTestId('group-polemica');
      await expect(groupPolemica).toBeVisible();
      await expect(groupPolemica).toContainText('Group controversy');

      // 3. Closed round reveal (Round 3: BRAT — complete + controversial) in English
      await page.goto(`${domingoHref}/rodadas/3`);
      await expect(page.getByRole('heading', { level: 1, name: 'Round 3' })).toBeVisible();
      await expect(page.getByText('Closed', { exact: true })).toBeVisible();

      await scrollRevealIntoView(page);
      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toBeVisible();

      const skipButton = revealSection.getByRole('button', { name: 'Flip all' });
      if (await skipButton.isVisible({ timeout: 3000 }).catch(() => false)) {
        await skipButton.click();
      }

      await expect(page.getByTestId('round-reveal-status')).toHaveText('Side B is open');
      await expect(revealSection.getByRole('heading', { level: 2, name: 'Reviews' })).toBeVisible();

      const groupScoreBadge = page.getByTestId('group-score-badge');
      await expect(groupScoreBadge).toBeVisible();
      await expect(groupScoreBadge).toContainText('Group score');
      await expect(groupScoreBadge).toContainText('6 of 6 rated');
      await expect(groupScoreBadge).toContainText('divided group');

      const roundPolemica = page.getByTestId('round-polemica');
      await expect(roundPolemica).toBeVisible();
      await expect(roundPolemica).toContainText('Round controversy');

      await expect(page.getByRole('heading', { level: 2, name: 'Round summary' })).toBeVisible();
      await expect(revealSection.getByRole('button', { name: 'React' }).first()).toBeVisible();

      // 4. Notifications page in English
      await page.goto('/notificacoes');
      await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
