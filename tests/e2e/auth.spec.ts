import { expect, test } from '@playwright/test';

test('login page renders Google sign-in button and handles disabled provider gracefully', async ({
  page,
}) => {
  await page.goto('/login');

  await expect(page.getByText('Lado')).toBeVisible();
  const googleButton = page.getByRole('button', { name: /entrar com google/i });
  await expect(googleButton).toBeVisible();
  await expect(googleButton).toBeEnabled();

  await googleButton.click();

  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    /google ainda não está ativado/i,
  );
});

test('unauthenticated visit to home redirects to /login with next param', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/login\?next=%2F$/);
  await expect(page.getByRole('button', { name: /entrar com google/i })).toBeVisible();
});

test('dev login as Nina authenticates against cloud Supabase and signout returns to /login', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);

  await page.getByRole('button', { name: /Nina/i }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Oi, Nina' })).toBeVisible();

  // Authenticated visit to /login should be redirected back to / by proxy.ts
  await page.goto('/login');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Oi, Nina' })).toBeVisible();

  await page.getByRole('button', { name: 'Sair' }).click();

  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  await expect(page.getByRole('button', { name: /entrar com google/i })).toBeVisible();

  // After signout, visiting / must redirect to /login again
  await page.goto('/');
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
});
