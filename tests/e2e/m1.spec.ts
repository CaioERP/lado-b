import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test('privacy page loads publicly without login and is linked from /login footer', async ({
  page,
}) => {
  await page.goto('/login');
  const privacyLink = page.getByRole('link', { name: /privacidade e termos/i });
  await expect(privacyLink).toBeVisible();

  await privacyLink.click();
  await expect(page).toHaveURL(/\/privacidade$/);
  await expect(page.getByRole('heading', { name: 'Privacidade e termos' })).toBeVisible();
  await expect(page.getByText(/rascunho para revisão/i)).toBeVisible();
  await expect(page.getByText(/supabase/i)).toBeVisible();
  await expect(page.getByText(/vercel/i)).toBeVisible();
});

test.describe.serial('M1 authenticated profile and follow flows (Nina)', () => {
  test('Nina searches rafa, follows him, sees herself in his followers list, and unfollows cleanly', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    let needUnfollowCleanup = false;

    try {
      // Navigate to people search
      await page.goto('/buscar?tipo=pessoas');
      await expect(page).toHaveURL(/\/buscar\?tipo=pessoas$/);

      const searchInput = page.getByRole('searchbox', {
        name: /buscar disco, artista, música ou pessoa/i,
      });
      await searchInput.fill('rafa');
      await searchInput.press('Enter');

      await expect(page).toHaveURL(/\/buscar\?tipo=pessoas&q=rafa/);
      const rafaRow = page.getByRole('link', { name: /Rafa.*@rafa/i });
      await expect(rafaRow).toBeVisible();

      await rafaRow.click();
      await expect(page).toHaveURL(/\/u\/rafa$/);
      await expect(page.getByRole('heading', { name: 'Rafa' })).toBeVisible();

      // If Nina already followed Rafa from a prior aborted run, reset first so the assertion is deterministic.
      const existingFollowingButton = page.getByRole('button', { name: 'Seguindo', exact: true });
      if (await existingFollowingButton.isVisible()) {
        await existingFollowingButton.click();
        await page.getByRole('button', { name: 'Deixar de seguir', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toBeEnabled();
      }

      const followersLink = page.getByRole('link', { name: /seguidor/i });
      const initialText = (await followersLink.textContent()) ?? '';
      const initialCount = Number.parseInt(initialText.match(/\d+/)?.[0] ?? '0', 10);

      // Follow Rafa
      await page.getByRole('button', { name: 'Seguir', exact: true }).click();
      needUnfollowCleanup = true;

      await expect(page.getByRole('button', { name: 'Seguindo', exact: true })).toBeEnabled();
      await expect(followersLink).toContainText(String(initialCount + 1));

      // Open Rafa's followers list and confirm Nina is listed
      await followersLink.click();
      await expect(page).toHaveURL(/\/u\/rafa\/seguidores$/);
      await expect(page.getByRole('heading', { name: 'Rafa', exact: true })).toBeVisible();
      await expect(
        page
          .getByRole('navigation', { name: 'Seguidores e seguindo' })
          .getByRole('link', { name: /seguidor/i }),
      ).toHaveAttribute('aria-current', 'page');
      await expect(
        page
          .getByRole('list', { name: /Seguidores de Rafa/i })
          .getByRole('link', { name: 'Nina', exact: true }),
      ).toBeVisible();

      // Return to Rafa's profile and unfollow
      await page.getByRole('link', { name: /Voltar para @rafa/i }).click();
      await expect(page).toHaveURL(/\/u\/rafa$/);

      await page.getByRole('button', { name: 'Seguindo', exact: true }).click();
      await page.getByRole('button', { name: 'Deixar de seguir', exact: true }).click();
      needUnfollowCleanup = false;

      await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toBeEnabled();
      await expect(followersLink).toContainText(String(initialCount));
    } finally {
      if (needUnfollowCleanup) {
        try {
          await page.goto('/u/rafa');
          const followingBtn = page.getByRole('button', { name: 'Seguindo', exact: true });
          if (await followingBtn.isVisible({ timeout: 3000 })) {
            await followingBtn.click();
            await page.getByRole('button', { name: 'Deixar de seguir', exact: true }).click();
            await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toBeEnabled({
              timeout: 5000,
            });
          }
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });

  test('Nina edits her bio, sees it on her profile, and restores original bio', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    // /perfil redirects to /u/nina
    await page.goto('/perfil');
    await expect(page).toHaveURL(/\/u\/nina$/);
    await expect(page.getByRole('heading', { name: 'Nina' })).toBeVisible();

    await page.getByRole('link', { name: 'Editar perfil' }).click();
    await expect(page).toHaveURL(/\/perfil\/editar$/);

    const bioInput = page.getByLabel('Bio');
    const originalBio = await bioInput.inputValue();
    const updatedBio = `Ouvindo Clube da Esquina no vinil (${Date.now()})`;
    let bioChanged = false;

    try {
      await bioInput.fill(updatedBio);
      await page.getByRole('button', { name: 'Salvar alterações' }).click();
      bioChanged = true;

      await expect(page).toHaveURL(/\/u\/nina$/);
      await expect(page.getByText(updatedBio)).toBeVisible();
    } finally {
      if (bioChanged) {
        try {
          await page.goto('/perfil/editar');
          const restoreInput = page.getByLabel('Bio');
          await restoreInput.fill(originalBio);
          await page.getByRole('button', { name: 'Salvar alterações' }).click();
          await expect(page).toHaveURL(/\/u\/nina$/);
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });

  test('unknown username returns 404 page', async ({ page }) => {
    await devLoginAsNina(page);

    // These routes have a loading.tsx, so the response starts streaming (status 200) before the
    // page calls notFound(); Next 16 then renders the not-found UI with a robots "noindex" tag
    // (documented in node_modules/next/dist/docs/.../loading.md "Status codes"). Assert that
    // instead of the HTTP status.
    await page.goto('/u/usuario_que_nao_existe_999');
    await expect(page.getByRole('heading', { name: 'Perfil não encontrado' })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });
});
