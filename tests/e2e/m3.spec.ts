import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Theo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M3 groups, invite links, group albums, and access control', () => {
  test('Nina creates a group and invite; signed-out Theo accepts via login with next preserved, leaves, and Nina deletes the group', async ({
    browser,
    page,
  }) => {
    const groupName = `Clube E2E ${Date.now().toString().slice(-6)}`;
    let createdGroupId: string | null = null;
    let groupDeleted = false;

    const theoContext = await browser.newContext();
    const theoPage = await theoContext.newPage();

    try {
      await devLoginAs(page, 'Nina');

      // Open /grupos and create a new group via Sheet
      await page.goto('/grupos');
      await expect(page.getByRole('heading', { name: 'Grupos' })).toBeVisible();
      await page.getByRole('button', { name: 'Criar grupo' }).click();

      const groupNameInput = page.getByLabel('Nome do grupo');
      await expect(groupNameInput).toBeVisible();
      await groupNameInput.fill(groupName);
      await page.locator('dialog[open]').getByRole('button', { name: 'Criar grupo' }).click();

      await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?criado=1$/);
      const match = page.url().match(/\/grupos\/([0-9a-f-]+)/);
      createdGroupId = match?.[1] ?? null;
      expect(createdGroupId).toBeTruthy();

      await expect(page.getByRole('heading', { name: groupName })).toBeVisible();
      await expect(page.getByRole('main').getByRole('status')).toContainText('Grupo criado');

      // Open Gerenciar grupo (⋯) menu -> Configurações -> Invites manager, create an invite link, and copy it
      await page.getByRole('button', { name: 'Gerenciar grupo' }).click();
      await page.getByRole('link', { name: 'Configurações' }).click();
      await expect(page).toHaveURL(new RegExp(`/grupos/${createdGroupId}/configuracoes$`));

      const invitesSection = page.getByRole('region', { name: 'Convites' });
      await invitesSection.getByRole('button', { name: 'Criar link de convite' }).click();
      await expect(invitesSection.getByRole('status')).toContainText('Link de convite criado');

      const inviteItem = page
        .getByRole('list', { name: 'Links de convite ativos' })
        .getByRole('listitem')
        .first();
      const invitePath = await inviteItem
        .locator('[data-invite-path]')
        .getAttribute('data-invite-path');
      expect(invitePath).toMatch(/^\/convite\/.+/);

      await inviteItem.getByRole('button', { name: 'Copiar link' }).click();
      await expect(inviteItem.getByRole('button', { name: 'Link copiado' })).toBeVisible();

      // Second browser context (signed out) opens the invite link
      await theoPage.goto(invitePath!);
      await expect(theoPage.getByRole('heading', { name: groupName })).toBeVisible();
      await expect(theoPage.getByText(/Nina te chamou para/i)).toBeVisible();
      await expect(theoPage.getByText('1 membro')).toBeVisible();

      // Click "Entrar para aceitar" -> lands on /login with ?next=/convite/... preserved
      await theoPage.getByRole('link', { name: 'Entrar para aceitar' }).click();
      await expect(theoPage).toHaveURL(/\/login\?next=%2Fconvite%2F/);

      // Dev login as Theo -> returns directly to /convite/...
      await theoPage.getByRole('button', { name: /Theo/i }).click();
      await expect(theoPage).toHaveURL(
        new RegExp(`${invitePath!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
      );

      // Accept invite -> lands inside the group as a member
      await theoPage.getByRole('button', { name: 'Entrar no grupo' }).click();
      await expect(theoPage).toHaveURL(new RegExp(`/grupos/${createdGroupId}$`));
      await expect(theoPage.getByRole('heading', { name: groupName })).toBeVisible();
      await expect(theoPage.getByText('2 membros')).toBeVisible();

      // Theo goes to Membros tab and leaves the group
      await theoPage.getByRole('link', { name: 'Membros' }).click();
      await expect(theoPage.getByRole('list', { name: 'Lista de membros' })).toContainText('Theo');
      await theoPage.getByRole('button', { name: 'Sair do grupo' }).click();
      await theoPage.locator('dialog[open]').getByRole('button', { name: 'Sair do grupo' }).click();

      await expect(theoPage).toHaveURL(/\/grupos$/);

      // Nina deletes the group using typed confirmation
      await page.goto(`/grupos/${createdGroupId}/configuracoes`);
      await page.getByRole('button', { name: 'Excluir grupo' }).click();
      await page.locator('dialog[open]').getByLabel('Nome do grupo').fill(groupName);
      await page
        .locator('dialog[open]')
        .getByRole('button', { name: 'Confirmar exclusão' })
        .click();
      groupDeleted = true;

      await expect(page).toHaveURL(/\/grupos$/);
    } finally {
      await theoContext.close();

      if (createdGroupId && !groupDeleted) {
        try {
          await page.goto(`/grupos/${createdGroupId}/configuracoes`);
          const deleteBtn = page.getByRole('button', { name: 'Excluir grupo' });
          if (await deleteBtn.isVisible({ timeout: 3000 })) {
            await deleteBtn.click();
            await page.locator('dialog[open]').getByLabel('Nome do grupo').fill(groupName);
            await page
              .locator('dialog[open]')
              .getByRole('button', { name: 'Confirmar exclusão' })
              .click();
            await expect(page).toHaveURL(/\/grupos$/, { timeout: 5000 });
          }
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });

  test('adding an album to a group from the album page marks it as "Já está no grupo"', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');

    let addedToDomingo = false;
    let domingoGroupHref: string | null = null;

    try {
      // Find Domingo de Disco URL from /grupos
      await page.goto('/grupos');
      const domingoLink = page.getByRole('link', { name: /Domingo de Disco/i }).first();
      await expect(domingoLink).toBeVisible();
      domingoGroupHref = await domingoLink.getAttribute('href');
      expect(domingoGroupHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

      // Search for Rumours (seeded in catalog, NOT in Domingo de Disco) and open its album page
      await page.goto('/buscar?q=Rumours+Fleetwood+Mac');
      const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
      await expect(resultsList).toBeVisible();
      await resultsList
        .getByRole('link', { name: /Rumours/i })
        .first()
        .click();

      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      await expect(page.getByRole('heading', { name: /Rumours/i })).toBeVisible();

      // Open "Indicar ao grupo" Sheet via the album header "⋯" menu
      await page.getByTestId('album-more-actions').click();
      await page.getByRole('button', { name: 'Indicar ao grupo' }).click();
      const dialog = page.locator('dialog[open]');
      await expect(dialog.getByRole('heading', { name: 'Indicar ao grupo' })).toBeVisible();

      const domingoRow = dialog.getByRole('listitem').filter({ hasText: 'Domingo de Disco' });
      await expect(domingoRow).toBeVisible();

      // If a prior interrupted run left Rumours in Domingo de Disco, still mark for cleanup
      if (await domingoRow.getByText('Já está no grupo').isVisible()) {
        addedToDomingo = true;
      } else {
        await domingoRow.getByRole('radio').check();
        await dialog.getByLabel(/Mensagem para o grupo/i).fill('Clássico de domingo.');
        await dialog.getByRole('button', { name: 'Indicar ao grupo' }).click();
        addedToDomingo = true;
      }

      await expect(domingoRow.getByText('Já está no grupo')).toBeVisible();
    } finally {
      if (addedToDomingo && domingoGroupHref) {
        try {
          await page.goto(`${domingoGroupHref}?aba=indicacoes`);
          const albumsList = page.getByRole('list', { name: 'Discos indicados ao grupo' });
          await expect(albumsList).toBeVisible({ timeout: 5000 });
          const rumoursItem = albumsList.getByRole('listitem').filter({ hasText: /Rumours/i });
          if ((await rumoursItem.count()) > 0) {
            await page.getByRole('button', { name: 'Editar lista de indicações do grupo' }).click();
            await rumoursItem
              .first()
              .getByRole('button', { name: /Remover/i })
              .click();
            await page
              .locator('dialog[open]')
              .getByRole('button', { name: 'Remover disco' })
              .click();
            await expect(rumoursItem).toHaveCount(0, { timeout: 5000 });
          }
        } catch {
          // Best-effort cleanup
        }
      }
    }
  });

  test('non-member receives 404 when visiting a private group URL', async ({ browser, page }) => {
    // Get "Clube do vinil" URL as Nina (member), then visit as Theo (non-member)
    await devLoginAs(page, 'Nina');
    await page.goto('/grupos');
    const clubeLink = page.getByRole('link', { name: /Clube do vinil/i }).first();
    await expect(clubeLink).toBeVisible();
    const clubeHref = await clubeLink.getAttribute('href');
    expect(clubeHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

    const theoContext = await browser.newContext();
    const theoPage = await theoContext.newPage();

    try {
      await devLoginAs(theoPage, 'Theo');
      // These routes have a loading.tsx, so the response starts streaming (status 200) before the
      // page calls notFound(); Next 16 then renders the not-found UI with a robots "noindex" tag
      // (documented in node_modules/next/dist/docs/.../loading.md "Status codes"). Assert that
      // instead of the HTTP status.
      await theoPage.goto(clubeHref!);
      await expect(theoPage.getByRole('heading', { name: 'Grupo não encontrado' })).toBeVisible();
      await expect(
        theoPage.locator('meta[name="robots"][content*="noindex"]').first(),
      ).toBeAttached();
      // Nothing about the private group leaks into the page.
      await expect(theoPage.getByText('Clube do vinil')).toHaveCount(0);
    } finally {
      await theoContext.close();
    }
  });
});
