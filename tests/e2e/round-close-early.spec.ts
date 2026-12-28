import { expect, test, type Page } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

async function devLoginAs(page: Page, userName: 'Nina' | 'Rafa' | 'Léo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function pickRumoursForRound(
  page: Page,
  groupId: string,
  roundNumber: number,
): Promise<string> {
  await page.goto(`/grupos/${groupId}/rodadas/${roundNumber}`);
  const pickLink = page.getByRole('link', { name: 'Escolher disco' });
  await expect(pickLink).toBeVisible();
  await pickLink.click();

  await expect(page).toHaveURL(new RegExp(`/buscar\\?grupo=${groupId}&rodada=`));

  const searchInput = page.getByRole('searchbox');
  await searchInput.fill('Rumours');
  await searchInput.press('Enter');

  const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
  await expect(resultsList).toBeVisible();
  const rumoursRow = resultsList
    .locator('> li')
    .filter({ hasText: /Rumours/i })
    .first();
  await expect(rumoursRow).toBeVisible();
  await rumoursRow.getByRole('button', { name: 'Escolher disco' }).click();

  const confirmDialog = page.locator('dialog[open]');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Confirmar escolha' }).click();

  await expect(page).toHaveURL(new RegExp(`/grupos/${groupId}/rodadas/${roundNumber}$`));

  const albumHref = await page.locator('main a[href^="/album/"]').first().getAttribute('href');
  expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
  return albumHref!;
}

async function deleteOwnReviewIfPresent(page: Page, albumHref: string): Promise<void> {
  await page.goto(albumHref);
  const headerScore = page.getByTestId('album-header-score');
  const editBtn = headerScore.getByRole('button', { name: 'Editar', exact: true });
  const rateBtn = headerScore.getByRole('button', { name: 'Avaliar', exact: true });
  await expect(editBtn.or(rateBtn)).toBeVisible();

  if (await editBtn.isVisible()) {
    await editBtn.click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Apagar avaliação', exact: true }).click();
    await dialog
      .getByTestId('rating-delete-confirm')
      .getByRole('button', { name: 'Apagar avaliação', exact: true })
      .click();
    await expect(rateBtn).toBeVisible();
  }
}

test.describe.serial('Round close early and automatic 24h countdown when all members rate', () => {
  test('picker closes an open round early revealing scores, regular member never sees button, and all-rated countdown appears once everyone rates', async ({
    browser,
    page,
  }) => {
    // Three sessions and two rounds: a timeout here would leave the group open and hide its notes later.
    test.setTimeout(180_000);
    const groupName = `Encerrar E2E ${Date.now().toString().slice(-6)}`;
    let createdGroupId: string | null = null;
    let groupDeleted = false;
    let rumoursAlbumHref: string | null = null;
    let ninaRatedRumours = false;

    const rafaContext = await browser.newContext();
    const leoContext = await browser.newContext();
    const rafaPage = await rafaContext.newPage();
    const leoPage = await leoContext.newPage();

    try {
      // 1. Nina creates a temporary group and invites Rafa and Léo (regular members).
      // In seed data, Rafa (7.5) and Léo (6.0) already rated Rumours; Nina has NOT rated Rumours.
      await devLoginAs(page, 'Nina');
      await page.goto('/grupos');
      await page.getByRole('button', { name: 'Criar grupo' }).click();
      await page.getByLabel('Nome do grupo').fill(groupName);
      await page.locator('dialog[open]').getByRole('button', { name: 'Criar grupo' }).click();

      await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?criado=1$/);
      createdGroupId = page.url().match(/\/grupos\/([0-9a-f-]+)/)?.[1] ?? null;
      expect(createdGroupId).toBeTruthy();

      await page.goto(`/grupos/${createdGroupId}/configuracoes`);
      const invitesSection = page.getByRole('region', { name: 'Convites' });
      await invitesSection.getByRole('button', { name: 'Criar link de convite' }).click();
      await expect(invitesSection.getByRole('status')).toContainText('Link de convite criado');

      const invitePath = await page
        .getByRole('list', { name: 'Links de convite ativos' })
        .getByRole('listitem')
        .first()
        .locator('[data-invite-path]')
        .getAttribute('data-invite-path');
      expect(invitePath).toMatch(/^\/convite\/.+/);

      // Rafa joins (rotation 2, member)
      await devLoginAs(rafaPage, 'Rafa');
      await rafaPage.goto(invitePath!);
      await rafaPage.getByRole('button', { name: 'Entrar no grupo' }).click();
      await expect(rafaPage).toHaveURL(new RegExp(`/grupos/${createdGroupId}$`));

      // Léo joins (rotation 3, member)
      await devLoginAs(leoPage, 'Léo');
      await leoPage.goto(invitePath!);
      await leoPage.getByRole('button', { name: 'Entrar no grupo' }).click();
      await expect(leoPage).toHaveURL(new RegExp(`/grupos/${createdGroupId}$`));

      // Start rounds -> Round 1 awaiting pick by Nina
      await page.goto(`/grupos/${createdGroupId}/configuracoes`);
      await page.getByRole('button', { name: 'Iniciar rodadas' }).click();
      await expect(page.getByText('Rodadas iniciadas')).toBeVisible();

      // Nina picks Rumours for Round 1 (2/3 already rated: Rafa and Léo; Nina is pending & blind)
      rumoursAlbumHref = await pickRumoursForRound(page, createdGroupId!, 1);
      await deleteOwnReviewIfPresent(page, rumoursAlbumHref);

      // 2. Regular member (Rafa, not picker, not admin) does NOT see "Encerrar rodada agora" in the "⋯" menu.
      await rafaPage.goto(`/grupos/${createdGroupId}/rodadas/1`);
      await scrollRevealIntoView(rafaPage);
      await expect(rafaPage.getByTestId('round-reveal')).toBeVisible();
      await rafaPage.getByTestId('round-actions-menu').click();
      await expect(rafaPage.getByRole('button', { name: 'Encerrar rodada agora' })).toHaveCount(0);
      await rafaPage.keyboard.press('Escape');

      // 3. Picker (Nina, blind) sees primary "Avaliar" and "Encerrar rodada agora" inside the "⋯" menu.
      await page.goto(`/grupos/${createdGroupId}/rodadas/1`);
      await expect(page.getByTestId('blind-round-progress')).toBeVisible();
      await expect(page.getByText('2 de 3 já avaliaram')).toBeVisible();

      await page.getByTestId('round-actions-menu').click();
      const closeBtn = page.getByRole('button', { name: 'Encerrar rodada agora' });
      await expect(closeBtn).toBeVisible();
      await closeBtn.click();

      // Confirmation dialog names the missing member (Nina, the viewer, reads "você") and next picker (Rafa).
      const confirmDialog = page.locator('dialog[open]');
      await expect(confirmDialog).toBeVisible();
      await expect(
        confirmDialog.getByRole('heading', { name: 'Encerrar rodada agora?' }),
      ).toBeVisible();
      await expect(confirmDialog).toContainText('Falta 1 nota: você.');
      await expect(confirmDialog).toContainText('a vez de escolher passa para Rafa');

      // Confirm "Encerrar e revelar" -> round closes, notes reveal statically, closed-early label appears.
      await confirmDialog.getByRole('button', { name: 'Encerrar e revelar' }).click();
      await expect(confirmDialog).toBeHidden();

      await scrollRevealIntoView(page);
      await expect(page.getByTestId('round-reveal')).toBeVisible();
      await expect(page.getByTestId('round-closed-early-label')).toHaveText(
        'Encerrada antes do prazo por você',
      );
      await page.getByTestId('round-actions-menu').click();
      await expect(page.getByRole('button', { name: 'Encerrar rodada agora' })).toHaveCount(0);
      await page.keyboard.press('Escape');

      await expect(page.getByTestId('round-reviews-list')).toBeVisible();
      await expect(page.getByTestId('round-reviews-list')).toContainText('Rafa');
      await expect(page.getByTestId('round-reviews-list')).toContainText('Léo');

      // Rafa sees "Encerrada antes do prazo por Nina" on Round 1.
      await rafaPage.reload();
      await expect(rafaPage.getByTestId('round-closed-early-label')).toHaveText(
        'Encerrada antes do prazo por Nina',
      );

      // 4. Round 2 was automatically created for Rafa. Rafa picks Rumours.
      await pickRumoursForRound(rafaPage, createdGroupId!, 2);

      // Nina (the last remaining unrated member) rates Rumours via the round sheet.
      await page.goto(`/grupos/${createdGroupId}/rodadas/2`);
      await page.getByRole('button', { name: 'Avaliar', exact: true }).click();
      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();
      await ratingDialog
        .getByRole('radiogroup', { name: 'Nota de 0 a 10' })
        .getByRole('radio', { name: 'Nota 8', exact: true })
        .click();
      await ratingDialog.getByRole('button', { name: 'Publicar nota' }).click();
      ninaRatedRumours = true;
      await expect(ratingDialog).toBeHidden();

      // 5. All members have now rated -> DB trigger sets all_rated_at & caps closes_at to <= 24h.
      // Nina (owner -> can close) sees the notice with "ou agora, se você encerrar".
      const ninaNotice = page.getByTestId('round-all-rated-notice');
      await expect(ninaNotice).toBeVisible();
      await expect(ninaNotice).toContainText('Todo mundo avaliou.');
      await expect(ninaNotice).toContainText('em até 24 horas');
      await expect(ninaNotice).toContainText('ou agora, se você encerrar');

      // Léo (regular member, not picker, not admin) sees the notice WITHOUT "ou agora" and NO button.
      await leoPage.goto(`/grupos/${createdGroupId}/rodadas/2`);
      const leoNotice = leoPage.getByTestId('round-all-rated-notice');
      await expect(leoNotice).toBeVisible();
      await expect(leoNotice).toContainText('Todo mundo avaliou.');
      await expect(leoNotice).toContainText('em até 24 horas.');
      await expect(leoNotice).not.toContainText('ou agora');
      await expect(leoPage.getByRole('button', { name: 'Revelar agora' })).toHaveCount(0);

      // Rafa (picker of Round 2, regular member role) sees the neutral "Revelar agora" button and all-rated confirmation text.
      await rafaPage.goto(`/grupos/${createdGroupId}/rodadas/2`);
      await expect(rafaPage.getByTestId('round-all-rated-notice')).toContainText(
        'ou agora, se você encerrar',
      );
      await rafaPage.getByRole('button', { name: 'Revelar agora' }).click();
      const rafaConfirm = rafaPage.locator('dialog[open]');
      await expect(rafaConfirm).toBeVisible();
      await expect(rafaConfirm).toContainText(
        'Todo mundo já avaliou. Ao encerrar, as notas são reveladas agora',
      );
      await rafaConfirm.getByRole('button', { name: 'Cancelar' }).click();
      await expect(rafaConfirm).toBeHidden();

      // Cleanup: delete Nina's temporary Rumours review and delete the temporary group.
      await deleteOwnReviewIfPresent(page, rumoursAlbumHref);
      ninaRatedRumours = false;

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
      await rafaContext.close();
      await leoContext.close();

      if (ninaRatedRumours && rumoursAlbumHref) {
        await deleteOwnReviewIfPresent(page, rumoursAlbumHref).catch(() => undefined);
      }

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
});
