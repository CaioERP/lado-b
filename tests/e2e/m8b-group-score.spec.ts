import { expect, test, type Page } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo' | 'Theo' | 'Você'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function getGroupHrefByName(page: Page, name: string): Promise<string> {
  await page.goto('/grupos');
  const link = page.getByRole('link', { name: new RegExp(name, 'i') }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^\/grupos\/[0-9a-f-]+$/);
  return href!;
}

test.describe.serial('M8b Nota do grupo (joint group score when all current members rated)', () => {
  test('shows Nota do grupo only for complete albums across group list, rounds, round reveal, and album comparison', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');

    // 1. Group page — Indicações tab (non-round albums only)
    await page.goto(`${domingoHref}?aba=indicacoes`);
    const albumsList = page.getByRole('list', { name: 'Discos indicados ao grupo' });
    await expect(albumsList).toBeVisible();

    const sobreRow = albumsList
      .locator('> li')
      .filter({ hasText: /Sobrevivendo no Inferno/i })
      .first();
    await expect(sobreRow).toBeVisible();
    const sobreBadge = sobreRow.getByTestId('group-score-badge');
    await expect(sobreBadge).toBeVisible();
    await expect(sobreBadge).toHaveAttribute('data-group-score', '8.4');
    await expect(sobreBadge).toContainText('Nota do grupo');
    await expect(sobreRow.getByTestId('group-score-polemica')).toHaveCount(0);

    // Incomplete non-round albums (Kind Of Blue 5/6, Discovery 4/6) must NOT show Nota do grupo
    for (const incompleteTitle of [/Kind Of Blue/i, /Discovery/i]) {
      const row = albumsList.locator('> li').filter({ hasText: incompleteTitle }).first();
      await expect(row).toBeVisible();
      await expect(row.getByTestId('group-score-badge')).toHaveCount(0);
    }

    // Round albums stay in Rodadas and do not duplicate in Indicações
    for (const roundAlbumTitle of [/Clube Da Esquina/i, /Blonde/i, /BRAT/i, /Acabou Chorare/i]) {
      await expect(albumsList.locator('> li').filter({ hasText: roundAlbumTitle })).toHaveCount(0);
    }

    // 2. Group page — Rodadas tab
    await page.goto(`${domingoHref}?aba=rodadas`);
    const roundsList = page.getByRole('list', { name: 'Histórico de rodadas' });
    await expect(roundsList).toBeVisible();

    const expectedRounds = [
      { round: 'Rodada 1', score: '9.0', controversial: false },
      { round: 'Rodada 2', score: '8.2', controversial: false },
      { round: 'Rodada 3', score: '6.3', controversial: true },
      { round: 'Rodada 4', score: '8.6', controversial: false },
    ];
    for (const item of expectedRounds) {
      const roundRow = roundsList.locator('> li').filter({ hasText: item.round });
      await expect(roundRow.getByTestId('group-score-badge')).toHaveAttribute(
        'data-group-score',
        item.score,
      );
      if (item.controversial) {
        await expect(roundRow.getByTestId('group-score-polemica')).toBeVisible();
      } else {
        await expect(roundRow.getByTestId('group-score-polemica')).toHaveCount(0);
      }
    }

    const round5Row = roundsList.locator('> li').filter({ hasText: 'Rodada 5' });
    await expect(round5Row.getByTestId('group-score-badge')).toHaveCount(0);

    // 3. Round reveal views: closed complete Round 1 (9.0), closed controversial Round 3 (6.3), open partial Round 5 (none)
    await page.goto(`${domingoHref}/rodadas/1`);
    await scrollRevealIntoView(page, { skip: true });
    const r1Badge = page.getByTestId('group-score-badge');
    await expect(r1Badge).toBeVisible();
    await expect(r1Badge).toHaveAttribute('data-group-score', '9.0');
    await expect(r1Badge).toContainText('Nota do grupo');
    await expect(r1Badge).toContainText('6 de 6 avaliaram');

    await page.goto(`${domingoHref}/rodadas/3`);
    await scrollRevealIntoView(page, { skip: true });
    const r3Badge = page.getByTestId('group-score-badge');
    await expect(r3Badge).toBeVisible();
    await expect(r3Badge).toHaveAttribute('data-group-score', '6.3');
    // Round page keeps the full PolemicaBlock and omits the duplicate pill inside GroupScoreBadge (F26)
    await expect(r3Badge.getByTestId('group-score-polemica')).toHaveCount(0);
    await expect(page.getByTestId('round-polemica')).toBeVisible();
    await expect(r3Badge).toContainText('grupo dividido');

    await page.goto(`${domingoHref}/rodadas/5`);
    await scrollRevealIntoView(page, { skip: true });
    await expect(page.getByTestId('round-reveal')).toBeVisible();
    await expect(page.getByTestId('group-score-badge')).toHaveCount(0);
    await expect(page.getByText('4 de 6 avaliaram')).toBeVisible();
    await expect(page.getByText('Faltam 2 membros para a nota do grupo')).toBeVisible();

    // 4. Album page group comparison — Blonde switches between Domingo de Disco (8.2) and Clube do vinil (8.8)
    const clubeHref = await getGroupHrefByName(page, 'Clube do vinil');
    await page.goto(`${clubeHref}?aba=indicacoes`);
    await page
      .getByRole('list', { name: 'Discos indicados ao grupo' })
      .getByRole('link', { name: /Blonde/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);

    const groupNav = page.getByRole('navigation', { name: 'Escolher grupo para comparar' });
    await groupNav.getByRole('link', { name: 'Domingo de Disco' }).click();
    const domingoBlondeBadge = page.getByTestId('group-score-badge');
    await expect(domingoBlondeBadge).toBeVisible();
    await expect(domingoBlondeBadge).toHaveAttribute('data-group-score', '8.2');
    await expect(domingoBlondeBadge).toContainText('6 de 6 avaliaram');

    await groupNav.getByRole('link', { name: 'Clube do vinil' }).click();
    const clubeBlondeBadge = page.getByTestId('group-score-badge');
    await expect(clubeBlondeBadge).toBeVisible();
    await expect(clubeBlondeBadge).toHaveAttribute('data-group-score', '8.8');
    await expect(clubeBlondeBadge).toContainText('3 de 3 avaliaram');

    // 5. Album page for incomplete album (Kind Of Blue: 5/6 in Domingo de Disco) hides Nota do grupo
    await page.goto(`${domingoHref}?aba=indicacoes`);
    await page
      .getByRole('list', { name: 'Discos indicados ao grupo' })
      .getByRole('link', { name: /Kind Of Blue/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
    await expect(page.getByTestId('group-score-badge')).toHaveCount(0);
    await expect(page.getByText('5 de 6 avaliaram')).toBeVisible();
    await expect(page.getByText('Falta 1 membro para a nota do grupo')).toBeVisible();
  });

  test('never leaks Nota do grupo to an unrated member in an open blind round', async ({
    page,
  }) => {
    // Léo has NOT rated Round 5 (Acabou Chorare) and is read-only across all E2E specs.
    await devLoginAs(page, 'Léo');
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');

    // Group page Indicações tab excludes round albums (Acabou Chorare is Round 5),
    // and the Rodadas tab shows zero group score badge for open Round 5
    await page.goto(`${domingoHref}?aba=indicacoes`);
    const indicationsList = page.getByRole('list', { name: 'Discos indicados ao grupo' });
    await expect(indicationsList).toBeVisible();
    await expect(indicationsList.locator('> li').filter({ hasText: /Acabou Chorare/i })).toHaveCount(
      0,
    );
    await page.goto(domingoHref);
    const round5Row = page
      .getByRole('list', { name: 'Histórico de rodadas' })
      .locator('> li')
      .filter({ hasText: 'Rodada 5' });
    await expect(round5Row.getByTestId('group-score-badge')).toHaveCount(0);

    // Round 5 page: blind state must not contain Nota do grupo or any hidden average
    await page.goto(`${domingoHref}/rodadas/5`);
    await scrollRevealIntoView(page, { skip: true });
    await expect(page.getByTestId('blind-round-progress')).toBeVisible();
    await expect(page.getByTestId('group-score-badge')).toHaveCount(0);
    const blindRoundHtml = await page.content();
    expect(blindRoundHtml).not.toContain('data-testid="group-score-badge"');
    // The label may exist in the shipped translation catalog; what must never appear is a
    // rendered group score, so check the visible text rather than the raw payload.
    expect(await page.locator('main').innerText()).not.toContain('Nota do grupo');

    // Album page for Acabou Chorare: blind notice and zero group score badge
    const albumHref = await page.locator('main a[href^="/album/"]').first().getAttribute('href');
    expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);
    await page.goto(albumHref!);
    await expect(page.getByText(/estão ocultas na Rodada 5/i)).toBeVisible();
    await expect(page.getByTestId('group-score-badge')).toHaveCount(0);
  });

  test('disappears when a new member joins without reviewing and reappears when all current members have reviewed', async ({
    browser,
    page,
  }) => {
    const groupName = `Nota Grupo E2E ${Date.now().toString().slice(-6)}`;
    let createdGroupId: string | null = null;
    let groupDeleted = false;

    const theoContext = await browser.newContext();
    const voceContext = await browser.newContext();
    const theoPage = await theoContext.newPage();
    const vocePage = await voceContext.newPage();

    try {
      // Nina (rated Kind Of Blue = 8.5) creates a temporary group
      await devLoginAs(page, 'Nina');
      await page.goto('/grupos');
      await page.getByRole('button', { name: 'Criar grupo' }).click();
      await page.getByLabel('Nome do grupo').fill(groupName);
      await page.locator('dialog[open]').getByRole('button', { name: 'Criar grupo' }).click();

      await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?criado=1$/);
      createdGroupId = page.url().match(/\/grupos\/([0-9a-f-]+)/)?.[1] ?? null;
      expect(createdGroupId).toBeTruthy();

      // Add Kind Of Blue (Nina = 8.5, Theo = 10.0, Você = unrated) to the temporary group
      const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');
      await page.goto(`${domingoHref}?aba=indicacoes`);
      await page
        .getByRole('list', { name: 'Discos indicados ao grupo' })
        .getByRole('link', { name: /Kind Of Blue/i })
        .first()
        .click();
      await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
      const kindOfBlueUrl = page.url();

      await page.getByTestId('album-more-actions').click();
      await page.getByRole('button', { name: 'Indicar ao grupo' }).click();
      const dialog = page.locator('dialog[open]');
      const tempGroupRow = dialog.getByRole('listitem').filter({ hasText: groupName });
      await expect(tempGroupRow).toBeVisible();
      await tempGroupRow.getByRole('radio').check();
      await dialog.getByRole('button', { name: 'Indicar ao grupo' }).click();
      await expect(tempGroupRow.getByText('Já está no grupo')).toBeVisible();

      // 1-member group: NO Nota do grupo badge yet
      await page.goto(`/grupos/${createdGroupId}?aba=indicacoes`);
      await expect(page.getByTestId('group-score-badge')).toHaveCount(0);

      // Create an invite link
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

      // Theo (rated Kind Of Blue = 10.0) joins -> 2/2 complete -> Nota do grupo = (8.5 + 10.0) / 2 = 9.25 -> 9.3!
      await devLoginAs(theoPage, 'Theo');
      await theoPage.goto(invitePath!);
      await theoPage.getByRole('button', { name: 'Entrar no grupo' }).click();
      await expect(theoPage).toHaveURL(new RegExp(`/grupos/${createdGroupId}$`));
      await theoPage.goto(`/grupos/${createdGroupId}?aba=indicacoes`);

      const groupBadgeAfterTheo = theoPage.getByTestId('group-score-badge');
      await expect(groupBadgeAfterTheo).toBeVisible();
      await expect(groupBadgeAfterTheo).toHaveAttribute('data-group-score', '9.3');

      await page.goto(`${kindOfBlueUrl}?grupo=${createdGroupId}`);
      const albumBadgeAfterTheo = page.getByTestId('group-score-badge');
      await expect(albumBadgeAfterTheo).toBeVisible();
      await expect(albumBadgeAfterTheo).toHaveAttribute('data-group-score', '9.3');
      await expect(albumBadgeAfterTheo).toContainText('2 de 2 avaliaram');

      // Você (has NOT rated Kind Of Blue) joins -> 2/3 -> Nota do grupo DISAPPEARS!
      await devLoginAs(vocePage, 'Você');
      await vocePage.goto(invitePath!);
      await vocePage.getByRole('button', { name: 'Entrar no grupo' }).click();
      await expect(vocePage).toHaveURL(new RegExp(`/grupos/${createdGroupId}$`));
      await vocePage.goto(`/grupos/${createdGroupId}?aba=indicacoes`);
      await expect(vocePage.getByTestId('group-score-badge')).toHaveCount(0);

      await page.goto(`${kindOfBlueUrl}?grupo=${createdGroupId}`);
      await expect(page.getByTestId('group-score-badge')).toHaveCount(0);
      await expect(page.getByText('2 de 3 avaliaram')).toBeVisible();
      await expect(page.getByText('Falta 1 membro para a nota do grupo')).toBeVisible();

      // Você leaves -> back to 2/2 -> Nota do grupo REAPPEARS as 9.3!
      await vocePage.goto(`/grupos/${createdGroupId}?aba=membros`);
      await vocePage.getByRole('button', { name: 'Sair do grupo' }).click();
      await vocePage.locator('dialog[open]').getByRole('button', { name: 'Sair do grupo' }).click();
      await expect(vocePage).toHaveURL(/\/grupos$/);

      await page.goto(`/grupos/${createdGroupId}?aba=indicacoes`);
      const restoredBadge = page.getByTestId('group-score-badge');
      await expect(restoredBadge).toBeVisible();
      await expect(restoredBadge).toHaveAttribute('data-group-score', '9.3');

      // Delete temporary group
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
      await voceContext.close();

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
