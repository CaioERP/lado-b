import { expect, test } from '@playwright/test';

test('login page renders Google sign-in button', async ({ page }) => {
  await page.goto('/login');

  await expect(page.getByText('Lado')).toBeVisible();
  const googleButton = page.getByRole('button', { name: /entrar com google/i });
  await expect(googleButton).toBeVisible();
  await expect(googleButton).toBeEnabled();
});

test('unauthenticated visit to home redirects to /login', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  await expect(page.getByRole('button', { name: /entrar com google/i })).toBeVisible();
});
