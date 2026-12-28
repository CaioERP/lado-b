import { expect, test, type Page } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

async function devLoginAs(page: Page, userName: 'Você' | 'Nina' | 'Theo' | 'Léo'): Promise<void> {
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

test.describe
  .serial('M7 retention: recommendations, awards, retrospectives, and shareable cards', () => {
  test('/fila no longer carries the match recommendations (neither there nor on home)', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');
    await expect(page.getByRole('list', { name: 'Recomendados pelo seu match' })).toHaveCount(0);

    await page.goto('/fila');
    await expect(page.getByRole('heading', { name: 'Fila', exact: true })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Recomendados pelo seu match' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Quero ouvir/i })).toHaveCount(0);
    // The queue itself is covered by fila.spec.ts.
  });

  test('group Ranking tab shows season winners, switches seasons, and redirects legacy ?aba=premios', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');

    await page.goto(domingoHref);
    await page.getByRole('link', { name: 'Ranking', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${domingoHref}\\?aba=ranking$`));

    await expect(page.getByRole('heading', { name: /Temporada T[1-4] \d{4}/ })).toBeVisible();
    const awardsList = page.getByRole('list', { name: /Vencedores da Temporada/i });
    await expect(awardsList).toBeVisible();
    await expect(awardsList.getByText('Mão aberta')).toBeVisible();
    await expect(awardsList.getByText('Ouvido exigente')).toBeVisible();
    await expect(awardsList.getByText('Mais pontual')).toBeVisible();
    await expect(awardsList.getByText('Profeta')).toBeVisible();
    await expect(awardsList.getByText('Maratonista')).toBeVisible();

    // Switch to a past season (second pill) -> keeps aba=ranking and #premios
    const seasonNav = page.getByRole('navigation', { name: 'Escolher temporada' });
    await seasonNav.getByRole('link').nth(1).click();
    await expect(page).toHaveURL(/aba=ranking&temporada=\d{4}-T[1-4]#premios$/);
    await expect(page.getByText(/Ainda não há avaliações suficientes/i)).toBeVisible();

    // Legacy ?aba=premios URL redirects to Ranking (#premios) preserving &temporada
    await page.goto(`${domingoHref}?aba=premios&temporada=2025-T1`);
    await expect(page).toHaveURL(
      new RegExp(`${domingoHref}\\?aba=ranking&temporada=2025-T1#premios$`),
    );
  });

  test('personal and group /retrospectiva render for all four periods and weekly_retro notification links to semana', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');

    // Weekly retro notification exists in /notificacoes and links to /retrospectiva?periodo=semana
    await page.goto('/notificacoes');
    const weeklyLink = page.getByRole('link', { name: /Sua retrospectiva da semana/i }).first();
    await expect(weeklyLink).toBeVisible();
    await expect(weeklyLink).toHaveAttribute('href', '/retrospectiva?periodo=semana');

    // Personal retrospective across all 4 periods
    for (const period of ['semana', 'mes', 'ano', 'tudo'] as const) {
      await page.goto(`/retrospectiva?periodo=${period}`);
      await expect(page.getByRole('heading', { name: 'Sua retrospectiva' })).toBeVisible();
      await expect(page.getByTestId('retro-summary-sentence')).toBeVisible();
      await expect(page.getByText('Distribuição de notas')).toHaveCount(0);
    }

    // Group retrospective for Domingo de Disco
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');
    await page.goto(`${domingoHref}/retrospectiva?periodo=tudo`);
    await expect(page.getByRole('link', { name: /Domingo de Disco/i }).first()).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Retrospectiva', exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('retro-rail-group').getByText('Quem mais avaliou')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rodadas encerradas' })).toBeVisible();
  });

  test('shareable card endpoints return PNG for visible reviews/match/retro and 404 for hidden blind-round review & non-member group', async ({
    browser,
    page,
  }) => {
    test.setTimeout(180_000);
    const ninaContext = await browser.newContext();
    const ninaPage = await ninaContext.newPage();
    const theoContext = await browser.newContext();
    const theoPage = await theoContext.newPage();
    const leoContext = await browser.newContext();
    const leoPage = await leoContext.newPage();

    try {
      // 1. Nina opens Round 5 (Acabou Chorare, which Nina rated) and grabs her review ID
      await devLoginAs(ninaPage, 'Nina');
      const domingoHref = await getGroupHrefByName(ninaPage, 'Domingo de Disco');
      const clubeHref = await getGroupHrefByName(ninaPage, 'Clube do vinil');
      const clubeId = clubeHref.split('/').pop()!;

      await ninaPage.goto(`${domingoHref}/rodadas/5`);
      await scrollRevealIntoView(ninaPage, { skip: true });
      const ninaRound5Item = ninaPage
        .getByRole('list', { name: 'Avaliações da Rodada 5' })
        .locator('> li')
        .filter({ hasText: '@nina' });
      await expect(ninaRound5Item).toBeVisible();
      const ninaReviewDomId = await ninaRound5Item.getAttribute('id');
      expect(ninaReviewDomId).toMatch(/^review-[0-9a-f-]+$/);
      const ninaHiddenReviewId = ninaReviewDomId!.replace(/^review-/, '');

      // Nina can render her own Round 5 review card -> 200 image/png
      const ninaOwnCardRes = await ninaPage.request.get(`/api/cards/review/${ninaHiddenReviewId}`);
      expect(ninaOwnCardRes.status()).toBe(200);
      expect(ninaOwnCardRes.headers()['content-type']).toContain('image/png');
      const ninaPngBytes = await ninaOwnCardRes.body();
      expect(ninaPngBytes.subarray(0, 4).toString('hex')).toBe('89504e47');

      // Open Round 5 round-card MUST return 404 even for Nina (who already rated)
      const round5GroupCard = ninaPage.getByTestId('round-group-card');
      const round5Id = await round5GroupCard.getAttribute('data-round-id');
      expect(round5Id).toMatch(/^[0-9a-f-]+$/);
      await expect(
        round5GroupCard.getByRole('button', { name: 'Compartilhar', exact: true }),
      ).toHaveCount(0);
      const openRoundCardRes = await ninaPage.request.get(`/api/cards/round/${round5Id}`);
      expect(openRoundCardRes.status()).toBe(404);

      // 2. Léo (same group, hasn't rated Round 5) requests Nina's hidden Round 5 review card
      //    -> MUST be 404 (blind rule!). Léo rather than Você because m5.spec publishes and
      //    removes Você's Round 5 review, and spec files run in parallel.
      await devLoginAs(leoPage, 'Léo');
      const hiddenRes = await leoPage.request.get(`/api/cards/review/${ninaHiddenReviewId}`);
      expect(hiddenRes.status()).toBe(404);

      // 3. Você logs in and requests:
      //    (a) Você's own visible review card -> 200 image/png
      //    (b) Match card with Rafa -> 200 image/png
      //    (c) Personal retrospective card -> 200 image/png
      await devLoginAs(page, 'Você');

      // Find Você's own visible review ID on closed Round 1 (Clube Da Esquina)
      await page.goto(`${domingoHref}/rodadas/1`);
      await scrollRevealIntoView(page, { skip: true });
      const voceRound1Item = page
        .getByRole('list', { name: 'Avaliações da Rodada 1' })
        .locator('> li')
        .filter({ hasText: '@voce' });
      await expect(voceRound1Item).toBeVisible();
      const voceReviewId = (await voceRound1Item.getAttribute('id'))!.replace(/^review-/, '');

      const ownCardRes = await page.request.get(`/api/cards/review/${voceReviewId}`);
      expect(ownCardRes.status()).toBe(200);
      expect(ownCardRes.headers()['content-type']).toContain('image/png');
      const ownPngBytes = await ownCardRes.body();
      expect(ownPngBytes.subarray(0, 4).toString('hex')).toBe('89504e47');

      // (d) Closed Round 1 round-card -> 200 image/png + ShareCardButton visible
      const round1GroupCard = page.getByTestId('round-group-card');
      const round1Id = await round1GroupCard.getAttribute('data-round-id');
      expect(round1Id).toMatch(/^[0-9a-f-]+$/);
      await expect(
        round1GroupCard.getByRole('button', { name: 'Compartilhar', exact: true }),
      ).toBeVisible();
      const round1CardRes = await page.request.get(`/api/cards/round/${round1Id}`);
      expect(round1CardRes.status()).toBe(200);
      expect(round1CardRes.headers()['content-type']).toContain('image/png');
      const round1PngBytes = await round1CardRes.body();
      expect(round1PngBytes.subarray(0, 4).toString('hex')).toBe('89504e47');

      // Malformed id -> 404; signed out -> 401, like the other cards.
      const malformedRes = await page.request.get('/api/cards/round/nao-e-uuid');
      expect(malformedRes.status()).toBe(404);
      const signedOutContext = await browser.newContext();
      const signedOutRes = await signedOutContext.request.get(`/api/cards/round/${round1Id}`);
      expect(signedOutRes.status()).toBe(401);
      await signedOutContext.close();

      const matchCardRes = await page.request.get('/api/cards/match/rafa');
      expect(matchCardRes.status()).toBe(200);
      expect(matchCardRes.headers()['content-type']).toContain('image/png');

      const retroCardRes = await page.request.get('/api/cards/retrospectiva?periodo=mes');
      expect(retroCardRes.status()).toBe(200);
      expect(retroCardRes.headers()['content-type']).toContain('image/png');

      // 4. Theo (non-member of Clube do vinil) requests Clube do vinil group retro card -> 404!
      await devLoginAs(theoPage, 'Theo');
      const nonMemberRetroCard = await theoPage.request.get(
        `/api/cards/retrospectiva?periodo=tudo&grupo=${clubeId}`,
      );
      expect(nonMemberRetroCard.status()).toBe(404);

      // 5. Theo (non-member) requests a closed round card of a group without Theo -> 404!
      //    (Clube do vinil has no rounds in seed, so create a temporary group with Você + Nina.)
      const tempGroupName = `Card E2E ${Date.now().toString().slice(-6)}`;
      let tempGroupId: string | null = null;
      let tempGroupDeleted = false;
      try {
        await page.goto('/grupos');
        await page.getByRole('button', { name: 'Criar grupo' }).click();
        await page.getByLabel('Nome do grupo').fill(tempGroupName);
        await page.locator('dialog[open]').getByRole('button', { name: 'Criar grupo' }).click();
        await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?criado=1$/);
        tempGroupId = page.url().match(/\/grupos\/([0-9a-f-]+)/)?.[1] ?? null;
        expect(tempGroupId).toBeTruthy();

        await page.goto(`/grupos/${tempGroupId}/configuracoes`);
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

        await ninaPage.goto(invitePath!);
        await ninaPage.getByRole('button', { name: 'Entrar no grupo' }).click();
        await expect(ninaPage).toHaveURL(new RegExp(`/grupos/${tempGroupId}$`));

        await page.goto(`/grupos/${tempGroupId}/configuracoes`);
        await page.getByRole('button', { name: 'Iniciar rodadas' }).click();
        await expect(page.getByText('Rodadas iniciadas')).toBeVisible();

        await page.goto(`/grupos/${tempGroupId}/rodadas/1`);
        await page.getByRole('link', { name: 'Escolher disco' }).click();
        await expect(page).toHaveURL(new RegExp(`/buscar\\?grupo=${tempGroupId}&rodada=`));

        const searchInput = page.getByRole('searchbox');
        await searchInput.fill('Clube Da Esquina');
        await searchInput.press('Enter');
        const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
        await expect(resultsList).toBeVisible();
        await resultsList
          .locator('> li')
          .filter({ hasText: /Clube Da Esquina/i })
          .first()
          .getByRole('button', { name: 'Escolher disco' })
          .click();
        const pickDialog = page.locator('dialog[open]');
        await expect(pickDialog).toBeVisible();
        await pickDialog.getByRole('button', { name: 'Confirmar escolha' }).click();
        await expect(page).toHaveURL(new RegExp(`/grupos/${tempGroupId}/rodadas/1$`));

        await page.getByTestId('round-actions-menu').click();
        await page.getByRole('button', { name: 'Encerrar rodada agora' }).click();
        const closeDialog = page.locator('dialog[open]');
        await expect(closeDialog).toBeVisible();
        await closeDialog.getByRole('button', { name: 'Encerrar e revelar' }).click();
        await expect(closeDialog).toBeHidden();

        await scrollRevealIntoView(page, { skip: true });
        const tempRoundId = await page
          .getByTestId('round-group-card')
          .getAttribute('data-round-id');
        expect(tempRoundId).toMatch(/^[0-9a-f-]+$/);

        const nonMemberRoundCard = await theoPage.request.get(`/api/cards/round/${tempRoundId}`);
        expect(nonMemberRoundCard.status()).toBe(404);

        await page.goto(`/grupos/${tempGroupId}/configuracoes`);
        await page.getByRole('button', { name: 'Excluir grupo' }).click();
        await page.locator('dialog[open]').getByLabel('Nome do grupo').fill(tempGroupName);
        await page
          .locator('dialog[open]')
          .getByRole('button', { name: 'Confirmar exclusão' })
          .click();
        await expect(page).toHaveURL(/\/grupos$/);
        tempGroupDeleted = true;
      } finally {
        if (tempGroupId && !tempGroupDeleted) {
          try {
            await page.goto(`/grupos/${tempGroupId}/configuracoes`);
            const deleteBtn = page.getByRole('button', { name: 'Excluir grupo' });
            if (await deleteBtn.isVisible({ timeout: 3000 })) {
              await deleteBtn.click();
              await page.locator('dialog[open]').getByLabel('Nome do grupo').fill(tempGroupName);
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
    } finally {
      await Promise.all([ninaContext.close(), theoContext.close(), leoContext.close()]);
    }
  });
});
