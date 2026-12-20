import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo' | 'Rafa' | 'Você'): Promise<void> {
  await page.goto('/login');
  const btn = page.getByRole('button', { name: new RegExp(userName, 'i') });
  test.skip((await btn.count()) === 0, 'Dev login / Supabase env not configured in this worktree');
  await btn.click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Notifications (/notificacoes) rework', () => {
  test('renders header gear link, responsive Para fazer + xl right rail, single lime CTA, and blind-safe Atividade', async ({
    page,
  }) => {
    await devLoginAs(page, 'Léo');

    // Desktop xl+ (1360x900)
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.goto('/notificacoes');

    await expect(page.getByRole('heading', { level: 1, name: 'Notificações' })).toBeVisible();
    const prefsLink = page.getByRole('link', { name: 'Preferências de avisos' });
    await expect(prefsLink).toBeVisible();
    await expect(prefsLink).toHaveAttribute('href', '/perfil/editar#notificacoes');

    // Custom xl+ right rail replaces Em alta
    const railAside = page.locator('aside[aria-label="Para fazer e avisos no celular"]');
    await expect(railAside).toBeVisible();
    await expect(page.getByTestId('trending-rail')).toHaveCount(0);
    await expect(page.getByTestId('notifications-rail')).toBeVisible();

    const phoneCard = page.getByTestId('notifications-rail-phone');
    await expect(phoneCard).toBeVisible();
    await expect(phoneCard.getByRole('heading', { name: 'Avisos no celular' })).toBeVisible();
    await expect(phoneCard.getByRole('link', { name: 'Ajustar' })).toHaveAttribute(
      'href',
      '/perfil/editar#notificacoes',
    );

    // Main-column Para fazer is hidden on xl+ so it never duplicates the rail
    const mainTodo = page.getByTestId('notifications-todo-main');
    if ((await mainTodo.count()) > 0) {
      await expect(mainTodo).toBeHidden();
    }

    // At most one primary lime CTA visible in Para fazer on xl+
    const railTodo = page.getByTestId('notifications-todo-rail');
    if ((await railTodo.count()) > 0) {
      await expect(railTodo).toBeVisible();
      expect(await railTodo.locator('[data-primary-cta="true"]').count()).toBe(1);
    }

    // Task notification kinds are never shown in Atividade
    for (const kind of ['your_turn_to_pick', 'pick_deadline_soon', 'round_closing_soon']) {
      await expect(page.locator(`[data-notification-kind="${kind}"]`)).toHaveCount(0);
    }

    // Unread rows do not use the old lime left border
    const unreadRows = page.locator('li[data-unread="true"]');
    const unreadCount = await unreadRows.count();
    for (let i = 0; i < unreadCount; i += 1) {
      await expect(unreadRows.nth(i)).not.toHaveClass(/border-agulha/);
    }

    // No nested interactive elements
    await expect(page.locator('a a, a button, button a')).toHaveCount(0);

    // Axe WCAG 2.2 AA check on desktop
    const desktopAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(desktopAxe.violations).toEqual([]);

    // Mobile (375x812): Para fazer moves to main column, zero horizontal overflow, passes axe
    await page.setViewportSize({ width: 375, height: 812 });
    if ((await mainTodo.count()) > 0) {
      await expect(mainTodo).toBeVisible();
      expect(await mainTodo.locator('[data-primary-cta="true"]').count()).toBe(1);
    }
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const mobileAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(mobileAxe.violations).toEqual([]);
  });
});
