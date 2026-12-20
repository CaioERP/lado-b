import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Missing Supabase admin env vars for profile-appearance e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAs(page: Page, displayName: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('Profile appearance (Personalizar)', () => {
  test('Nina changes the banner color, hides Músicas, saves, and her profile reflects it', async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000);
    const admin = createServiceClient();

    const { data: nina } = await admin
      .from('profiles')
      .select('id, banner_mode, banner_color, banner_pattern, section_order, hidden_sections')
      .eq('username', 'nina')
      .single();
    expect(nina).toBeTruthy();

    try {
      await devLoginAs(page, 'Nina');

      // Own profile links to Personalizar
      await page.goto('/u/nina');
      await page.getByRole('link', { name: 'Personalizar', exact: true }).click();
      await expect(page).toHaveURL(/\/perfil\/personalizar$/);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Aparência do perfil' }),
      ).toBeVisible();

      // Banner: color mode, a palette color and no grooves
      // The radios are sr-only inside their labels: click the label, as a person would.
      await page.locator('label', { has: page.getByTestId('banner-mode-cor') }).click();
      await expect(page.getByTestId('banner-mode-cor')).toBeChecked();
      await page.getByTestId('banner-color-7fb8ff').click();
      await page.locator('label', { has: page.getByTestId('banner-pattern-liso') }).click();
      await expect(page.getByTestId('banner-pattern-liso')).toBeChecked();

      // The live preview follows the form before anything is saved
      await expect(page.getByTestId('look-preview').getByTestId('profile-banner')).toHaveAttribute(
        'data-banner-color',
        '#7FB8FF',
      );

      // Sections: hide Músicas
      const musicToggle = page.getByTestId('section-toggle-musicas');
      await expect(musicToggle).toHaveAttribute('aria-checked', 'true');
      await musicToggle.click();
      await expect(musicToggle).toHaveAttribute('aria-checked', 'false');

      // Move Notas up one place (buttons are the keyboard/touch way to reorder)
      await page.getByRole('button', { name: 'Subir Notas' }).click();

      await page.getByTestId('personalize-save').click();
      await expect(page).toHaveURL(/\/u\/nina$/);

      // The profile uses the chosen banner and no longer shows the hidden section
      const banner = page.getByTestId('profile-banner').first();
      await expect(banner).toHaveAttribute('data-banner-kind', 'cor');
      await expect(banner).toHaveAttribute('data-banner-color', '#7FB8FF');
      await expect(banner).toHaveAttribute('data-banner-pattern', 'liso');
      await expect(page.locator('#perfil-musicas')).toHaveCount(0);
      await expect(page.locator('#perfil-notas')).toHaveCount(1);

      // A visitor sees the same banner and no hidden section
      const visitorContext = await browser.newContext();
      try {
        const visitorPage = await visitorContext.newPage();
        await visitorPage.goto('/u/nina');
        await expect(visitorPage.getByTestId('profile-banner').first()).toHaveAttribute(
          'data-banner-color',
          '#7FB8FF',
        );
        await expect(visitorPage.locator('#perfil-musicas')).toHaveCount(0);
      } finally {
        await visitorContext.close();
      }
    } finally {
      if (nina) {
        await admin
          .from('profiles')
          .update({
            banner_mode: nina.banner_mode,
            banner_color: nina.banner_color,
            banner_pattern: nina.banner_pattern,
            section_order: nina.section_order,
            hidden_sections: nina.hidden_sections,
          })
          .eq('id', nina.id);
      }
    }
  });

  test('visitors who open Personalizar are sent to login', async ({ browser }) => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto('/perfil/personalizar');
      await expect(page).toHaveURL(/\/login\?next=/);
    } finally {
      await context.close();
    }
  });
});
