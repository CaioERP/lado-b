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

const E2E_EMAIL_PATTERN = /^e2e-email-\d+@example\.com$/;

async function deleteTestAuthUsers(emails: readonly string[]): Promise<void> {
  const targets = new Set(
    emails
      .map((email) => email.trim().toLowerCase())
      .filter((email) => E2E_EMAIL_PATTERN.test(email)),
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

test.describe.serial('M8b e-mail + password login, onboarding, and password change', () => {
  const timestamp = Date.now();
  const testEmail = `e2e-email-${timestamp}@example.com`;
  const testUsername = `e2e_${String(timestamp).slice(-10)}`;
  const initialPassword = 'LadoB-Initial-2026!';
  const updatedPassword = 'LadoB-Updated-2026!';
  const createdEmails = [testEmail];

  test.afterAll(async () => {
    await deleteTestAuthUsers(createdEmails);
  });

  test('sign up → onboarding → sign out → wrong password → sign in → change password → sign in with new password', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Open /login with a safe `next` query param and verify layout hierarchy
    await page.goto('/login?next=%2Ffila');

    const signInTab = page.getByRole('tab', { name: 'Entrar' });
    const signUpTab = page.getByRole('tab', { name: 'Criar conta' });

    // Google stays hidden until ENABLE_GOOGLE_LOGIN is set (provider not configured yet).
    await expect(page.getByRole('button', { name: /entrar com google/i })).toHaveCount(0);
    await expect(signInTab).toBeVisible();
    await expect(signInTab).toHaveAttribute('aria-selected', 'true');
    await expect(signUpTab).toBeVisible();
    await expect(
      page.getByText('Esqueceu a senha? Fale com quem administra o grupo.'),
    ).toBeVisible();

    // 2. Switch to "Criar conta" and check validation + password visibility toggle
    await signUpTab.click();
    await expect(signUpTab).toHaveAttribute('aria-selected', 'true');

    const emailInput = page.getByLabel('E-mail', { exact: true });
    const passwordInput = page.getByLabel('Senha', { exact: true });
    const confirmInput = page.getByLabel('Confirmar senha', { exact: true });
    const showPasswordBtn = page.getByRole('button', { name: 'Mostrar senha' });

    await expect(passwordInput).toHaveAttribute('type', 'password');
    await showPasswordBtn.click();
    await expect(passwordInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Ocultar senha' }).click();
    await expect(passwordInput).toHaveAttribute('type', 'password');

    // Submit short password + mismatched confirmation to verify pt-BR field errors
    await emailInput.fill(testEmail);
    await passwordInput.fill('curta');
    await confirmInput.fill('diferente');
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeVisible();
    await expect(page.getByText('As senhas não coincidem.')).toBeVisible();

    // 3. Submit valid sign-up → redirects straight to /bem-vindo preserving ?next=%2Ffila
    await passwordInput.fill(initialPassword);
    await confirmInput.fill(initialPassword);
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page).toHaveURL(/\/bem-vindo\?next=%2Ffila$/);
    await expect(page.getByRole('heading', { name: 'Escolha seu @username' })).toBeVisible();

    // Complete onboarding by choosing a unique @username → shows first-time tour preserving `next`
    const usernameInput = page.getByLabel('Seu @username');
    await usernameInput.fill(testUsername);
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page).toHaveURL(/\/como-funciona\?next=%2Ffila$/);
    await expect(page.getByRole('heading', { name: 'Como funciona o Lado B' })).toBeVisible();
    await page.getByRole('link', { name: 'Pular' }).click();

    await expect(page).toHaveURL(/\/fila$/);
    await expect(page.getByRole('heading', { name: /Fila/i })).toBeVisible();

    // 4. Sign out via Perfil -> Editar perfil → returns to /login
    await page.goto('/perfil/editar');
    await page.getByTestId('edit-profile-signout').click();
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
    await page.waitForLoadState('networkidle');

    // 5. Attempting to sign up again with the same e-mail shows the existing-account message
    const signUpTabAfterSignout = page.getByRole('tab', { name: 'Criar conta' });
    await signUpTabAfterSignout.click();
    await expect(signUpTabAfterSignout).toHaveAttribute('aria-selected', 'true');
    await page.getByLabel('E-mail', { exact: true }).fill(testEmail);
    await page.getByLabel('Senha', { exact: true }).fill(initialPassword);
    await page.getByLabel('Confirmar senha', { exact: true }).fill(initialPassword);
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(
      page.getByText('Esse e-mail já tem conta. Use a aba Entrar com sua senha.'),
    ).toBeVisible();

    // 6. Wrong password on sign-in shows generic pt-BR error (and honors unsafe next fallback)
    await page.goto('/login?next=https%3A%2F%2Fevil.example%2Fphish');
    await page.getByLabel('E-mail', { exact: true }).fill(testEmail);
    await page.getByLabel('Senha', { exact: true }).fill('SenhaErrada999!');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();

    // 7. Sign in with the right password → unsafe external `next` falls back safely to `/`
    await page.getByLabel('Senha', { exact: true }).fill(initialPassword);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();

    // 8. Change password in /perfil/editar (requires verifying current password first)
    await page.goto('/perfil/editar');
    const passwordSection = page.locator('section#senha');
    await expect(passwordSection.getByRole('heading', { name: 'Senha' })).toBeVisible();

    // Wrong current password is rejected
    await passwordSection.getByLabel('Senha atual', { exact: true }).fill('SenhaErrada999!');
    await passwordSection.getByLabel('Nova senha', { exact: true }).fill(updatedPassword);
    await passwordSection.getByLabel('Confirmar nova senha', { exact: true }).fill(updatedPassword);
    await passwordSection.getByRole('button', { name: 'Alterar senha' }).click();

    await expect(passwordSection.getByText('A senha atual está incorreta.')).toBeVisible();

    // Valid current password updates the password
    await passwordSection.getByLabel('Senha atual', { exact: true }).fill(initialPassword);
    await passwordSection.getByLabel('Nova senha', { exact: true }).fill(updatedPassword);
    await passwordSection.getByLabel('Confirmar nova senha', { exact: true }).fill(updatedPassword);
    await passwordSection.getByRole('button', { name: 'Alterar senha' }).click();

    await expect(passwordSection.getByText('Senha atualizada com sucesso.')).toBeVisible();

    // 9. Sign out from Editar perfil, confirm old password fails, and sign in with the updated password + safe `next`
    await page.getByTestId('edit-profile-signout').click();
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);

    await page.goto('/login?next=%2Fdescobrir');
    await page.getByLabel('E-mail', { exact: true }).fill(testEmail);
    await page.getByLabel('Senha', { exact: true }).fill(initialPassword);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();

    await page.getByLabel('Senha', { exact: true }).fill(updatedPassword);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page).toHaveURL(/\/descobrir$/);
    await expect(page.getByRole('heading', { name: /Descobrir/i })).toBeVisible();
  });
});
