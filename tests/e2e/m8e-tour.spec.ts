import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const E2E_TOUR_EMAIL_PATTERN = /^e2e-tour-\d+@example\.com$/;

async function deleteTestAuthUsers(emails: readonly string[]): Promise<void> {
  const targets = new Set(
    emails
      .map((email) => email.trim().toLowerCase())
      .filter((email) => E2E_TOUR_EMAIL_PATTERN.test(email)),
  );
  if (targets.size === 0) {
    return;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    return;
  }

  const admin = createClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const userIdsToDelete: string[] = [];
  for (let page = 1; page <= 20 && userIdsToDelete.length < targets.size; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) {
      break;
    }

    for (const user of data.users) {
      const normalized = user.email?.trim().toLowerCase();
      if (normalized && targets.has(normalized)) {
        userIdsToDelete.push(user.id);
      }
    }

    if (data.users.length < 200) {
      break;
    }
  }

  for (const userId of userIdsToDelete) {
    await admin.auth.admin.deleteUser(userId);
  }
}

test('unauthenticated visit to /como-funciona redirects to /login?next=%2Fcomo-funciona', async ({
  page,
}) => {
  await page.goto('/como-funciona');

  await expect(page).toHaveURL(/\/login\?next=%2Fcomo-funciona$/);
  await expect(page.getByRole('tab', { name: 'Entrar' })).toBeVisible();
});

test('reopening tour from footer supports Próximo, Voltar, keyboard arrows, and Começar', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);

  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/u/nina');

  const footerLink = page.locator('footer').getByRole('link', { name: 'Como funciona' });
  await expect(footerLink).toBeVisible();
  await footerLink.click();

  await expect(page).toHaveURL(/\/como-funciona$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Como funciona o Lado B' }),
  ).toBeVisible();

  const stepHeading = page.getByRole('heading', { level: 2 });
  const backButton = page.getByRole('button', { name: 'Voltar' });
  const nextButton = page.getByRole('button', { name: 'Próximo' });

  // Step 1
  await expect(page.getByText('1 de 4')).toBeVisible();
  await expect(stepHeading).toHaveText('Dê nota aos seus discos');
  await expect(backButton).toBeDisabled();

  // Step 2 via "Próximo"
  await nextButton.click();
  await expect(page.getByText('2 de 4')).toBeVisible();
  await expect(stepHeading).toHaveText('Ouça junto com seus grupos');
  await expect(stepHeading).toBeFocused();
  await expect(backButton).toBeEnabled();

  // Back to step 1 via "Voltar"
  await backButton.click();
  await expect(page.getByText('1 de 4')).toBeVisible();
  await expect(stepHeading).toHaveText('Dê nota aos seus discos');
  await expect(stepHeading).toBeFocused();
  await expect(backButton).toBeDisabled();

  // Step 2 → 3 → 4 via keyboard arrows and buttons
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('2 de 4')).toBeVisible();
  await expect(stepHeading).toHaveText('Ouça junto com seus grupos');

  await nextButton.click();
  await expect(page.getByText('3 de 4')).toBeVisible();
  await expect(stepHeading).toHaveText('Às cegas até a revelação');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('4 de 4')).toBeVisible();
  await expect(stepHeading).toHaveText('Descubra com quem você combina');
  await expect(stepHeading).toBeFocused();

  // Final primary CTA "Começar" goes back to /
  const startLink = page.getByRole('link', { name: 'Começar' });
  await expect(startLink).toBeVisible();
  await startLink.click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
});

test.describe.serial('M8e first-time tour after onboarding', () => {
  const timestamp = Date.now();
  const testEmail = `e2e-tour-${timestamp}@example.com`;
  const testUsername = `e2et_${String(timestamp).slice(-10)}`;
  const password = 'LadoB-Tour-2026!';
  const createdEmails = [testEmail];

  test.afterAll(async () => {
    await deleteTestAuthUsers(createdEmails);
  });

  test('onboarding → /como-funciona preserving next → Pular lands on next', async ({ page }) => {
    test.setTimeout(120_000);

    await page.goto('/login?next=%2Ffila');
    await page.getByRole('tab', { name: 'Criar conta' }).click();

    await page.getByLabel('E-mail', { exact: true }).fill(testEmail);
    await page.getByLabel('Senha', { exact: true }).fill(password);
    await page.getByLabel('Confirmar senha', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page).toHaveURL(/\/bem-vindo\?next=%2Ffila$/);

    // Visiting /como-funciona before setting @username redirects back to /bem-vindo
    await page.goto('/como-funciona?next=%2Ffila');
    await expect(page).toHaveURL(/\/bem-vindo\?next=%2Ffila$/);

    await page.getByLabel('Seu @username').fill(testUsername);
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page).toHaveURL(/\/como-funciona\?next=%2Ffila$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Como funciona o Lado B' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Dê nota aos seus discos' }),
    ).toBeVisible();

    await page.getByRole('link', { name: 'Pular' }).click();

    await expect(page).toHaveURL(/\/fila$/);
    await expect(page.getByRole('heading', { name: /Fila/i })).toBeVisible();
  });
});
