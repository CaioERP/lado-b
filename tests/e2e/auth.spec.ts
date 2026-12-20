import { expect, test } from '@playwright/test';

test('login page offers e-mail + password and hides Google while ENABLE_GOOGLE_LOGIN is off', async ({
  page,
}) => {
  await page.goto('/login');

  await expect(page.getByText('Lado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /entrar com google/i })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Criar conta' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
});

test('unauthenticated visit to protected route redirects to /login with next param', async ({
  page,
}) => {
  await page.goto('/grupos');

  await expect(page).toHaveURL(/\/login\?next=%2Fgrupos$/);
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
});

test('dev login as Nina authenticates against cloud Supabase and signout returns to /login', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);

  await page.getByRole('button', { name: /Nina/i }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();

  // Authenticated visit to /login should be redirected back to / by proxy.ts
  await page.goto('/login');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();

  // Sign out via Perfil -> Editar perfil (F15)
  await page.goto('/perfil/editar');
  await page.getByTestId('edit-profile-signout').click();

  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();

  // After signout, visiting / shows the public landing page and protected routes redirect to /login
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
  ).toBeVisible();

  await page.goto('/grupos');
  await expect(page).toHaveURL(/\/login\?next=%2Fgrupos$/);
});
