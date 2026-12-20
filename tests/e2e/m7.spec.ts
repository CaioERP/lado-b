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
  test('/fila shows match recommendations (not duplicated on home) and "Quero ouvir" adds to /fila (then cleans up)', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');

    // F30: recommendations live only on /fila, not on home
    await expect(page.getByRole('list', { name: 'Recomendados pelo seu match' })).toHaveCount(0);

    await page.goto('/fila');
    await expect(page.getByRole('heading', { name: 'Fila', exact: true })).toBeVisible();

    const recList = page.getByRole('list', { name: 'Recomendados pelo seu match' });
    await expect(recList).toBeVisible();

    const firstRow = recList.locator('> li').first();
    // F22: two-line reason (who + match on line 1; score on line 2)
    await expect(firstRow).toContainText(/% de match\)/);
    await expect(firstRow).toContainText(/Deu \d/);

    const albumTitle = (await firstRow.locator('a p').first().textContent())?.trim() ?? '';
    expect(albumTitle.length).toBeGreaterThan(0);

    let addedToQueue = false;

    try {
      await firstRow.getByRole('button', { name: /Quero ouvir/i }).click();
      addedToQueue = true;
      await expect(
        page.getByRole('region', { name: 'Recomendados pelo seu match' }).getByRole('status'),
      ).toContainText('adicionado à sua fila');

      await page.reload();
      const queueList = page.getByRole('list', { name: 'Sua fila para ouvir' });
      const addedRow = queueList.locator('> li').filter({ hasText: albumTitle });
      await expect(addedRow).toBeVisible();
      await expect(addedRow).toContainText(/Indicado por @/);

      // F14: enter edit mode ("Editar") before removing
      await page.getByRole('button', { name: 'Editar fila' }).click();
      await addedRow
        .first()
        .getByRole('button', { name: /Remover/i })
        .click();
      await expect(addedRow).toHaveCount(0);
      addedToQueue = false;
    } finally {
      if (addedToQueue && albumTitle) {
        await page.goto('/fila');
        await expect(page.getByRole('heading', { name: 'Fila', exact: true })).toBeVisible();
        const queueList = page.getByRole('list', { name: 'Sua fila para ouvir' });
        const addedRow = queueList.locator('> li').filter({ hasText: albumTitle });
        if ((await addedRow.count()) > 0) {
          await page.getByRole('button', { name: 'Editar fila' }).click();
          await addedRow
            .first()
            .getByRole('button', { name: /Remover/i })
            .click();
          await expect(addedRow).toHaveCount(0);
        }
      }
    }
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
      await expect(page.getByText('Distribuição de notas')).toBeVisible();
    }

    // Group retrospective for Domingo de Disco
    const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');
    await page.goto(`${domingoHref}/retrospectiva?periodo=tudo`);
    await expect(
      page.getByRole('heading', { name: /Retrospectiva · Domingo de Disco/i }),
    ).toBeVisible();
    await expect(page.getByText('Quem mais avaliou')).toBeVisible();
    await expect(page.getByText('Rodadas encerradas')).toBeVisible();
  });

  test('shareable card endpoints return PNG for visible reviews/match/retro and 404 for hidden blind-round review & non-member group', async ({
    browser,
    page,
  }) => {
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
    } finally {
      await Promise.all([ninaContext.close(), theoContext.close(), leoContext.close()]);
    }
  });
});
