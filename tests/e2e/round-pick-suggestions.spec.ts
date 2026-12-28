import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo' | 'Rafa'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test('round pick shows group suggestions, toggles with search, and picks from suggestion', async ({
  page,
}) => {
  const groupName = `Sugestoes E2E ${Date.now().toString().slice(-6)}`;
  let createdGroupId: string | null = null;
  let groupDeleted = false;

  try {
    await devLoginAs(page, 'Nina');

    await page.goto('/grupos');
    await page.getByRole('button', { name: 'Criar grupo' }).click();
    await page.getByLabel('Nome do grupo').fill(groupName);
    await page.locator('dialog[open]').getByRole('button', { name: 'Criar grupo' }).click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?criado=1$/);
    createdGroupId = page.url().match(/\/grupos\/([0-9a-f-]+)/)?.[1] ?? null;
    expect(createdGroupId).toBeTruthy();

    await page.goto(`/grupos/${createdGroupId}/configuracoes`);
    await page.getByRole('button', { name: 'Iniciar rodadas' }).click();
    await expect(page.getByText('Rodadas iniciadas')).toBeVisible();

    // Indicate "Rumours" to the temporary group
    await page.goto(`/grupos/${createdGroupId}`);
    await page.getByRole('link', { name: 'Indicar disco' }).click();
    await expect(page).toHaveURL(new RegExp(`/buscar\\?grupo=${createdGroupId}$`));

    const addSearchInput = page.getByLabel('Buscar por álbum ou artista');
    await addSearchInput.fill('Rumours');
    await addSearchInput.press('Enter');

    const addResultsList = page.getByRole('list', { name: 'Resultados da busca de álbuns' });
    await expect(addResultsList).toBeVisible();
    const rumoursAddRow = addResultsList.locator('li').filter({ hasText: 'Rumours' }).first();
    await expect(rumoursAddRow).toBeVisible();
    await rumoursAddRow.getByRole('button', { name: 'Indicar', exact: true }).click();

    await page.locator('dialog[open]').getByRole('button', { name: 'Indicar disco' }).click();
    await expect(rumoursAddRow).toContainText(`Já está no grupo ${groupName}`);

    // Open round 1 pick screen via its link
    await page.goto(`/grupos/${createdGroupId}/rodadas/1`);
    await page.getByRole('link', { name: 'Escolher disco', exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/buscar\\?grupo=${createdGroupId}&rodada=[0-9a-f-]+$`),
    );

    // Suggestions appear with "Indicações do grupo" containing Rumours
    const suggestions = page.getByTestId('round-pick-suggestions');
    await expect(suggestions).toBeVisible();
    const indicationsList = suggestions.getByRole('list', { name: 'Indicações do grupo' });
    await expect(indicationsList).toBeVisible();
    await expect(indicationsList).toContainText('Rumours');

    // Searching hides suggestions; clearing brings them back
    const pickSearchInput = page.getByLabel('Buscar por álbum ou artista');
    await pickSearchInput.fill('Blonde');
    await pickSearchInput.press('Enter');
    await expect(suggestions).toBeHidden();
    await expect(page.getByRole('list', { name: 'Resultados da busca de álbuns' })).toBeVisible();

    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(suggestions).toBeVisible();
    await expect(indicationsList).toContainText('Rumours');

    // Pick Rumours from suggestion and confirm
    const suggestedRumoursRow = indicationsList
      .locator('li')
      .filter({ hasText: 'Rumours' })
      .first();
    await suggestedRumoursRow.getByRole('button', { name: 'Escolher disco', exact: true }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Confirmar escolha' }).click();

    await expect(page).toHaveURL(new RegExp(`/grupos/${createdGroupId}/rodadas/1$`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Rumours');

    // Clean up temporary group
    await page.goto(`/grupos/${createdGroupId}/configuracoes`);
    await page.getByRole('button', { name: 'Excluir grupo' }).click();
    await page.locator('dialog[open]').getByLabel('Nome do grupo').fill(groupName);
    await page.locator('dialog[open]').getByRole('button', { name: 'Confirmar exclusão' }).click();
    groupDeleted = true;
    await expect(page).toHaveURL(/\/grupos$/);
  } finally {
    if (createdGroupId && !groupDeleted) {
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
    }
  }
});
