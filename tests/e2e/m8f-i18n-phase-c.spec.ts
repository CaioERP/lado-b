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

      // 2. Group page in English (tabs, header actions, ⋯ Manage menu, controversy badge)
      await page.goto(domingoHref!);
      await expect(page.getByRole('link', { name: 'Back to groups' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Recommend album' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Manage group' })).toBeVisible();

      const tabsNav = page.getByRole('navigation', { name: 'Group sections' });
      await expect(tabsNav.getByRole('link', { name: 'Rounds' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Picks' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Ranking' })).toBeVisible();
      await expect(tabsNav.getByRole('link', { name: 'Members' })).toBeVisible();

      await expect(page.getByTestId('group-polemica')).toHaveCount(0);
      const round3Row = page
        .getByRole('list', { name: 'Rounds history' })
        .locator('> li')
        .filter({ hasText: 'Round 3' });
      await expect(round3Row.getByTestId('group-score-polemica')).toHaveText('Controversy');

      // Recap link moved inside Ranking tab
      await tabsNav.getByRole('link', { name: 'Ranking' }).click();
      await expect(page.locator('main').getByRole('link', { name: 'See recap' })).toBeVisible();

      // 3. Closed round reveal (Round 3: BRAT — complete + controversial) in English
      await page.goto(`${domingoHref}/rodadas/3`);
      await expect(page.getByRole('link', { name: /Domingo de Disco · Round 3/i })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: /BRAT/i })).toBeVisible();
      await expect(page.getByTestId('round-status-chip')).toHaveText('closed');

      await scrollRevealIntoView(page);
      const revealSection = page.getByTestId('round-reveal');
      await expect(revealSection).toBeVisible();
      await expect(
        revealSection.getByRole('heading', { level: 2, name: 'Full reviews' }),
      ).toBeVisible();

      const groupScoreBadge = page.getByTestId('group-score-badge');
      await expect(groupScoreBadge).toBeVisible();
      await expect(groupScoreBadge).toContainText('Group score');
      await expect(groupScoreBadge).toContainText('6 of 6 rated');
      await expect(groupScoreBadge).toContainText('divided group');

      const roundPolemica = page.getByTestId('round-polemica');
      await expect(roundPolemica).toBeVisible();
      await expect(roundPolemica).toContainText(/Controversy:/);
      await roundPolemica.click();
      const polemicaDialog = page.locator('dialog[open]');
      await expect(polemicaDialog).toBeVisible();
      await expect(polemicaDialog).toContainText('Round controversy');
      await page.keyboard.press('Escape');
      await expect(polemicaDialog).toBeHidden();

      await expect(revealSection.getByRole('button', { name: 'React' }).first()).toBeVisible();

      // 4. Notifications page in English
      await page.goto('/notificacoes');
      await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
