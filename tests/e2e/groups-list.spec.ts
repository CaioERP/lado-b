import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo' | 'Theo'): Promise<void> {
  await page.goto('/login');
  const btn = page.getByRole('button', { name: new RegExp(userName, 'i') });
  test.skip((await btn.count()) === 0, 'Dev login / Supabase env not configured in this worktree');
  await btn.click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Groups list (/grupos) rework', () => {
  test('renders cover cards, status, progress bar, single lime action, separate links, and count footer', async ({
    page,
  }) => {
    await devLoginAs(page, 'Léo');
    await page.goto('/grupos');

    // Header: condensed heading + neutral "+ Criar grupo" button, no old subtitle
    await expect(page.getByRole('heading', { level: 1, name: 'Grupos' })).toBeVisible();
    await expect(
      page.getByText('Grupos privados para ouvir discos e comparar notas com amigos.'),
    ).toHaveCount(0);
    const headerCreateBtn = page.locator('header').getByRole('button', { name: 'Criar grupo' });
    await expect(headerCreateBtn).toBeVisible();
    await expect(headerCreateBtn).not.toHaveClass(/bg-agulha/);

    // Cards list + cover hero
    const list = page.getByRole('list', { name: 'Lista de grupos' });
    await expect(list).toBeVisible();
    const cards = list.getByTestId('group-card');
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThanOrEqual(1);

    // Every card has a hero strip
    expect(await list.getByTestId('group-card-hero').count()).toBe(cardCount);

    // Zero nested <a> inside <a>
    await expect(page.locator('a a')).toHaveCount(0);

    // At most one lime (primary) action button across the entire /grupos page
    const primaryActions = page.locator('[data-testid="group-card-action"][data-primary="true"]');
    expect(await primaryActions.count()).toBeLessThanOrEqual(1);

    // Footer "N de 10 grupos" always visible
    const footer = page.getByTestId('groups-count-footer');
    await expect(footer).toBeVisible();
    await expect(footer).toHaveText(`${cardCount} de 10 grupos`);

    // Desktop right rail no longer renders "Em alta" outside /em-alta
    await page.setViewportSize({ width: 1360, height: 900 });
    await expect(page.getByRole('heading', { name: /^Em alta/ })).toHaveCount(0);

    // Mobile viewport has zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Clicking a card action button (when present) goes directly to its action URL, not /grupos/{id}
    const firstAction = list.getByTestId('group-card-action').first();
    if ((await firstAction.count()) > 0) {
      const actionHref = await firstAction.getAttribute('href');
      expect(actionHref).toMatch(
        /^(\/grupos\/[0-9a-f-]+\/rodadas\/\d+\?avaliar=1|\/buscar\?grupo=[0-9a-f-]+&rodada=[0-9a-f-]+)$/,
      );
      await firstAction.click();
      await expect(page).toHaveURL(
        /(\/grupos\/[0-9a-f-]+\/rodadas\/\d+\?avaliar=1|\/buscar\?grupo=[0-9a-f-]+&rodada=[0-9a-f-]+)/,
      );
      await page.goto('/grupos');
    }

    // Clicking the group card opens /grupos/{id}
    const firstCardLink = list.getByTestId('group-card').first().locator('h2 a');
    const cardHref = await firstCardLink.getAttribute('href');
    expect(cardHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);
    await firstCardLink.click();
    await expect(page).toHaveURL(new RegExp(`${cardHref}$`));
  });

  test('renders progress bar with accessible label for open round cards', async ({ page }) => {
    await devLoginAs(page, 'Nina');
    await page.goto('/grupos');

    const progressBars = page.getByTestId('group-card-progress');
    if ((await progressBars.count()) > 0) {
      const bar = progressBars.first();
      await expect(bar).toHaveAttribute('role', 'progressbar');
      await expect(bar).toHaveAttribute('aria-label', /\d+ de \d+ já avaliaram/);
    }
  });
});
