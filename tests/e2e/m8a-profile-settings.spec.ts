import { expect, test, type Page } from '@playwright/test';

async function devLoginAsBia(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Bia/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Oi, Bia' })).toBeVisible();
}

test.describe.serial('M8a profile settings: Top 4 mode and public profile toggle (Bia)', () => {
  test('Bia switches Top 4 mode to auto and toggles public profile off, verifies owner + visitor views, then restores seeded state', async ({
    browser,
    page,
  }) => {
    await devLoginAsBia(page);

    const visitorContext = await browser.newContext();
    const visitorPage = await visitorContext.newPage();

    try {
      // Ensure clean seeded starting point in case a previous interrupted run left dirty settings.
      await page.goto('/perfil/editar');
      const manualRadio = page.getByRole('radio', { name: '4 discos que eu escolho' });
      const autoRadio = page.getByRole('radio', { name: 'Minhas maiores notas' });
      const publicSwitch = page.getByRole('switch', { name: 'Perfil público' });

      await expect(page.getByRole('group', { name: 'O que aparece no seu Top 4' })).toBeVisible();
      await expect(
        page.getByText(
          'Quando ativado, qualquer pessoa com o link (e buscadores) pode ver seu perfil e suas avaliações. Reviews de rodadas às cegas abertas e seus grupos nunca aparecem para visitantes.',
        ),
      ).toBeVisible();

      if (!(await manualRadio.isChecked())) {
        await manualRadio.click();
        await expect(manualRadio).toBeChecked();
        await expect(
          page.getByText('Seu perfil agora mostra os 4 discos que você escolher.'),
        ).toBeVisible();
      }
      if (!(await publicSwitch.isChecked())) {
        await publicSwitch.click();
        await expect(publicSwitch).toBeChecked();
        await expect(page.getByText('Seu perfil agora está público.')).toBeVisible();
      }

      // 1. Verify manual mode on Bia's own profile (/u/bia)
      await page.goto('/u/bia');
      await expect(page.getByRole('heading', { name: 'Top 4', exact: true })).toBeVisible();
      const manualList = page.getByRole('list', { name: 'Top 4 discos' });
      await expect(manualList).toBeVisible();
      await expect(manualList.getByRole('listitem')).toHaveCount(4);
      // F14: Remover buttons stay hidden until edit mode ("Editar") is toggled
      await expect(manualList.getByRole('button', { name: /Remover .* do Top 4/i })).toHaveCount(0);
      await page.getByRole('button', { name: 'Editar Top 4' }).click();
      await expect(manualList.getByRole('button', { name: /Remover .* do Top 4/i })).toHaveCount(4);

      // 2. Switch Top 4 mode to "Minhas maiores notas" (auto)
      await page.goto('/perfil/editar');
      await autoRadio.click();
      await expect(autoRadio).toBeChecked();
      await expect(page.getByText('Seu perfil agora mostra suas maiores notas.')).toBeVisible();

      // 3. Verify auto mode on Bia's own profile: "Maiores notas", scores, owner hint, no Remover
      await page.goto('/u/bia');
      await expect(page.getByRole('heading', { name: 'Maiores notas', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Top 4', exact: true })).toHaveCount(0);

      const autoList = page.getByRole('list', { name: 'Maiores notas' });
      await expect(autoList).toBeVisible();
      await expect(autoList.getByRole('listitem')).toHaveCount(4);
      await expect(autoList.getByText('Nota 9.5 de 10').first()).toBeVisible();
      await expect(autoList.getByText('Nota 8.5 de 10')).toBeVisible();
      await expect(autoList.getByRole('button', { name: /Remover/i })).toHaveCount(0);

      const switchHintLink = page.getByRole('link', {
        name: /Escolher manualmente em Editar perfil/i,
      });
      await expect(switchHintLink).toBeVisible();
      await expect(switchHintLink).toHaveAttribute('href', '/perfil/editar#top-albums-mode');

      // 4. Verify logged-out visitor sees Bia's "Maiores notas" WITHOUT open-round Acabou Chorare
      await visitorPage.goto('/u/bia');
      await expect(visitorPage.getByRole('heading', { name: 'Bia', exact: true })).toBeVisible();
      await expect(
        visitorPage.getByRole('heading', { name: 'Maiores notas', exact: true }),
      ).toBeVisible();
      const visitorAutoList = visitorPage.getByRole('list', { name: 'Maiores notas' });
      await expect(visitorAutoList.getByRole('listitem')).toHaveCount(4);
      await expect(visitorAutoList.getByText('BRAT')).toBeVisible();
      await expect(visitorAutoList.getByText('Sobrevivendo no Inferno')).toBeVisible();
      await expect(
        visitorPage.getByRole('link', { name: /Escolher manualmente em Editar perfil/i }),
      ).toHaveCount(0);
      expect(await visitorPage.content()).not.toContain('Acabou Chorare');

      // 5. Toggle "Perfil público" OFF via the switch
      await page.goto('/perfil/editar');
      await expect(autoRadio).toBeChecked();
      await expect(publicSwitch).toBeChecked();

      await publicSwitch.click();
      await expect(publicSwitch).not.toBeChecked();
      await expect(
        page.getByText('Seu perfil agora aparece apenas para quem tem conta no Lado B.'),
      ).toBeVisible();

      // Logged-out visitor now gets not-found + noindex
      await visitorPage.goto('/u/bia');
      await expect(
        visitorPage.getByRole('heading', { name: 'Perfil não encontrado' }),
      ).toBeVisible();
      await expect(
        visitorPage.locator('meta[name="robots"][content*="noindex"]').first(),
      ).toBeAttached();

      // Logged-in owner still sees her own profile normally
      await page.goto('/u/bia');
      await expect(page.getByRole('heading', { name: 'Bia', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Maiores notas', exact: true })).toBeVisible();

      // 6. Restore both settings back to seeded defaults (manual + public)
      await page.goto('/perfil/editar');
      await manualRadio.click();
      await expect(manualRadio).toBeChecked();
      await expect(
        page.getByText('Seu perfil agora mostra os 4 discos que você escolher.'),
      ).toBeVisible();

      await publicSwitch.click();
      await expect(publicSwitch).toBeChecked();
      await expect(page.getByText('Seu perfil agora está público.')).toBeVisible();

      // Confirm visitor can view /u/bia publicly again in manual Top 4 mode
      await visitorPage.goto('/u/bia');
      await expect(visitorPage.getByRole('heading', { name: 'Bia', exact: true })).toBeVisible();
      await expect(visitorPage.getByRole('heading', { name: 'Top 4', exact: true })).toBeVisible();
    } finally {
      // Guaranteed best-effort restoration so seed data always ends in its initial state.
      try {
        await page.goto('/perfil/editar');
        const manualRadio = page.getByRole('radio', { name: '4 discos que eu escolho' });
        const publicSwitch = page.getByRole('switch', { name: 'Perfil público' });

        if ((await manualRadio.isVisible({ timeout: 3000 })) && !(await manualRadio.isChecked())) {
          await manualRadio.click();
          await expect(manualRadio).toBeChecked({ timeout: 5000 });
        }
        if (
          (await publicSwitch.isVisible({ timeout: 3000 })) &&
          !(await publicSwitch.isChecked())
        ) {
          await publicSwitch.click();
          await expect(publicSwitch).toBeChecked({ timeout: 5000 });
        }
      } catch {
        // Best-effort cleanup
      }

      await visitorContext.close();
    }
  });
});
