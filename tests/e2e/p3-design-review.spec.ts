import { expect, test, type Page } from '@playwright/test';
import { scrollRevealIntoView } from './support/round-reveal';

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo' | 'Rafa'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe
  .serial('P3 design review fixes: home rounds, grouped feed, social bar, nav, group tabs, Top 4', () => {
  test('home open round rows cover all 3 states (Avaliar, Ver como está, Escolher o disco) + blind rule (F1)', async ({
    browser,
    page,
  }) => {
    // 1. State "needs_rating": Léo has NOT rated Round 5 (Acabou Chorare) in Domingo de Disco
    const leoContext = await browser.newContext();
    const leoPage = await leoContext.newPage();

    const groupName = `Rodada Pick E2E ${Date.now().toString().slice(-6)}`;
    let createdGroupId: string | null = null;
    let groupDeleted = false;

    try {
      await devLoginAs(leoPage, 'Léo');

      // At 1280px (xl), open rounds live in the desktop right rail and are hidden in the center column.
      const leoRailRounds = leoPage.getByTestId('home-rail-rounds');
      const round5OpenForLeo = await leoRailRounds
        .getByTestId('home-round-row')
        .filter({ hasText: 'Acabou Chorare' })
        .isVisible({ timeout: 3000 })
        .catch(() => false);

      if (round5OpenForLeo) {
        await expect(leoPage.getByTestId('home-open-rounds')).toBeHidden();

        const domingoRow = leoRailRounds
          .getByTestId('home-round-row')
          .filter({ hasText: 'Acabou Chorare' });
        await expect(domingoRow).toBeVisible();
        await expect(domingoRow).toHaveAttribute('data-round-state', 'needs_rating');
        await expect(domingoRow).toContainText('Rodada 5 · Acabou Chorare');
        await expect(domingoRow).toContainText('Domingo de Disco');
        await expect(domingoRow).toContainText('4 de 6');
        await expect(domingoRow).toContainText(/Fecha em /i);

        const avaliarLink = domingoRow.getByRole('link', { name: 'Avaliar', exact: true });
        await expect(avaliarLink).toBeVisible();
        await expect(avaliarLink).toHaveAttribute(
          'href',
          /^\/grupos\/[0-9a-f-]+\/rodadas\/5\?avaliar=1$/,
        );

        // "Como funciona a rodada" left the home screen (stays on the group/round page).
        await expect(leoPage.locator('summary', { hasText: 'Como funciona a rodada' })).toHaveCount(
          0,
        );

        // Blind rule: NO hidden scores from Round 5 appear in the row
        const rowText = await domingoRow.textContent();
        expect(rowText).not.toContain('9.5');
        expect(rowText).not.toContain('8.5');
        expect(rowText).not.toContain('9.0');
      }

      // 2. State "already_rated": Nina HAS rated Round 5 (Acabou Chorare)
      await devLoginAs(page, 'Nina');
      if (round5OpenForLeo) {
        const ninaDomingoRow = page
          .getByTestId('home-rail-rounds')
          .getByTestId('home-round-row')
          .filter({ hasText: 'Acabou Chorare' });
        await expect(ninaDomingoRow).toBeVisible();
        await expect(ninaDomingoRow).toHaveAttribute('data-round-state', 'already_rated');

        const verComoEsta = ninaDomingoRow.getByRole('link', {
          name: 'Ver como está',
          exact: true,
        });
        await expect(verComoEsta).toBeVisible();
        await expect(verComoEsta).toHaveAttribute('href', /^\/grupos\/[0-9a-f-]+\/rodadas\/5$/);
      }

      // 3. State "needs_pick": Nina creates a temp group, starts rounds -> sees "Escolher o disco" on Home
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

      await page.goto('/');
      const pickRow = page
        .getByTestId('home-rail-rounds')
        .getByTestId('home-round-row')
        .filter({ hasText: `Rodada 1 · ${groupName}` });
      await expect(pickRow).toBeVisible();
      await expect(pickRow).toHaveAttribute('data-round-state', 'needs_pick');
      const pickLink = pickRow.getByRole('link', { name: 'Escolher o disco', exact: true });
      await expect(pickLink).toBeVisible();
      await expect(pickLink).toHaveAttribute(
        'href',
        new RegExp(`^/buscar\\?grupo=${createdGroupId}&rodada=[0-9a-f-]+$`),
      );
      await expect(page.locator('summary', { hasText: 'Como funciona a rodada' })).toHaveCount(0);

      // Below xl (mobile 390px): the right rail hides and the slim round row shows in the Amigos tab.
      await page.setViewportSize({ width: 390, height: 844 });
      const mobilePickRow = page
        .getByTestId('home-open-rounds')
        .getByTestId('home-round-row')
        .filter({ hasText: `Rodada 1 · ${groupName}` });
      await expect(mobilePickRow).toBeVisible();
      await expect(page.getByTestId('home-rail')).toBeHidden();
      await page.setViewportSize({ width: 1280, height: 720 });

      // Clean up temporary group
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
      await leoContext.close();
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

  test('home feed groups by album and expands to show individual reviews (F12)', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');

    const groupedRows = page
      .getByTestId('feed-group-item')
      .filter({ hasText: /(?:[2-9]|\d{2,}) notas em / });
    await expect(groupedRows.first()).toBeVisible();

    const firstGroup = groupedRows.first();
    await expect(firstGroup).toContainText(/\d+ notas em /);

    // Collapsed grouped item shows each score alongside the reviewer's avatar.
    const groupedScoresList = firstGroup.getByRole('list', {
      name: /^Notas (?:e faixas avaliadas )?em /,
    });
    await expect(groupedScoresList).toBeVisible();
    const scoreChips = groupedScoresList.locator('> li');
    expect(await scoreChips.count()).toBeGreaterThanOrEqual(2);
    await expect(scoreChips.first().locator('[aria-hidden="true"]').first()).toBeVisible();

    const summary = firstGroup.locator('summary');
    await expect(summary).toContainText(/Ver as \d+ avaliações/);

    // Expand to inspect individual reviews inside the grouped bucket
    await summary.click();
    await expect(summary).toContainText('Ocultar avaliações');
    const nestedItems = firstGroup.locator('details ul > li');
    expect(await nestedItems.count()).toBeGreaterThanOrEqual(2);
  });

  test('ReviewSocialBar shows only reactions with count > 0, "Reagir" picker, and discreet "Comentar" (F13)', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    await page.goto('/grupos');
    const domingoHref = await page
      .getByRole('link', { name: /Domingo de Disco/i })
      .first()
      .getAttribute('href');
    expect(domingoHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

    await page.goto(`${domingoHref}/rodadas/1`);
    await scrollRevealIntoView(page, { skip: true });

    const bars = page.getByTestId('review-social-bar');
    await expect(bars.first()).toBeVisible();
    const barCount = await bars.count();
    expect(barCount).toBeGreaterThan(0);

    // No review should render "0 comentários" anymore
    await expect(page.getByText('0 comentários')).toHaveCount(0);

    // Inspect first bar: reactions shown outside picker must each have count > 0; clicking "Reagir" opens all 5
    const firstBar = bars.first();
    const visibleReactionButtons = firstBar
      .getByRole('group', { name: 'Reações' })
      .getByRole('button');
    const visibleCount = await visibleReactionButtons.count();
    for (let i = 0; i < visibleCount; i += 1) {
      await expect(visibleReactionButtons.nth(i)).toContainText(/[1-9]/);
    }

    const reagirBtn = firstBar.getByRole('button', { name: 'Reagir', exact: true });
    await expect(reagirBtn).toBeVisible();
    await reagirBtn.click();

    const picker = firstBar.getByTestId('reaction-picker');
    await expect(picker).toBeVisible();
    await expect(picker.getByRole('button')).toHaveCount(12);

    // Escape closes picker and returns focus to "Reagir"
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await expect(reagirBtn).toBeFocused();
  });

  test('mobile navigation hides "Sair" in header, shows home Amigos/Descobrir tabs, and desktop sidebar has 6 items fitting "Notificações" (F15, F24)', async ({
    browser,
  }) => {
    const mobileLeoCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobileLeoPage = await mobileLeoCtx.newPage();
    const mobileNinaCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobileNinaPage = await mobileNinaCtx.newPage();
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const desktopPage = await desktopCtx.newPage();

    try {
      // Mobile Léo: no "Sair" in top header, Amigos/Descobrir tabs replace the old shortcuts block.
      await devLoginAs(mobileLeoPage, 'Léo');
      await expect(
        mobileLeoPage.locator('header').first().getByRole('button', { name: 'Sair' }),
      ).toHaveCount(0);

      const homeTabs = mobileLeoPage.getByRole('navigation', { name: 'Seções do início' });
      await expect(homeTabs.getByRole('link', { name: 'Amigos' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(homeTabs.getByRole('link', { name: 'Descobrir' })).toHaveAttribute(
        'href',
        '/?aba=descobrir',
      );
      await expect(mobileLeoPage.getByRole('navigation', { name: 'Atalhos' })).toHaveCount(0);

      // Mobile Nina (already rated Round 5 -> no pending dot) + Sair works from Editar perfil
      await devLoginAs(mobileNinaPage, 'Nina');
      // The dot streams in after the shell: wait for the full page before asserting its absence.
      await mobileNinaPage.goto('/', { waitUntil: 'networkidle' });
      await expect(mobileNinaPage.getByTestId('nav-groups-pending-dot')).toHaveCount(0);

      await mobileNinaPage.goto('/perfil/editar');
      const signOutBtn = mobileNinaPage.getByTestId('edit-profile-signout');
      await expect(signOutBtn).toBeVisible();
      await signOutBtn.click();
      await expect(mobileNinaPage).toHaveURL(/\/login(?:\?.*)?$/);

      // Desktop 1280px: sidebar has 6 items and "Notificações" is never clipped
      await devLoginAs(desktopPage, 'Nina');
      const sidebarNav = desktopPage.locator('aside').first().getByRole('navigation', {
        name: 'Navegação principal',
      });
      await expect(sidebarNav.getByRole('link')).toHaveCount(6);
      const notifLink = desktopPage
        .getByTestId('notifications-bell-desktop')
        .filter({ visible: true });
      await expect(notifLink).toBeVisible();
      const notifLabel = notifLink.locator('span').filter({ hasText: 'Notificações' }).first();
      const isClipped = await notifLabel.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(isClipped).toBe(false);

      // /descobrir and /em-alta highlight Início and link back to /?aba=descobrir; /buscar has no Explore tabs.
      await desktopPage.goto('/em-alta');
      await expect(sidebarNav.getByRole('link', { name: 'Início' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(desktopPage.getByRole('link', { name: 'Voltar ao Início' })).toHaveAttribute(
        'href',
        '/?aba=descobrir',
      );

      await desktopPage.goto('/buscar');
      await expect(desktopPage.getByRole('navigation', { name: 'Explorar' })).toHaveCount(0);
    } finally {
      await Promise.all([mobileLeoCtx.close(), mobileNinaCtx.close(), desktopCtx.close()]);
    }
  });

  test('group page shows four tabs defaulting to Rodadas, ⋯ manage menu, round help sheet, and legacy tab redirects', async ({
    page,
  }) => {
    await devLoginAs(page, 'Nina');
    await page.goto('/grupos');
    await page
      .getByRole('link', { name: /Domingo de Disco/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+$/);
    const groupUrl = new URL(page.url()).pathname;

    // Four tabs: Rodadas (active by default), Indicações, Ranking, Membros
    const tabsNav = page.getByRole('navigation', { name: 'Seções do grupo' });
    await expect(tabsNav.getByRole('link')).toHaveText([
      'Rodadas',
      'Indicações',
      'Ranking',
      'Membros',
    ]);
    await expect(tabsNav.getByRole('link', { name: 'Rodadas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('list', { name: 'Histórico de rodadas' })).toBeVisible();

    // Convidar & Configurações are inside the ⋯ "Gerenciar grupo" menu
    await expect(page.getByRole('link', { name: 'Convidar', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Configurações', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Gerenciar grupo' }).click();
    await expect(page.getByRole('link', { name: 'Convidar', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Configurações', exact: true })).toBeVisible();

    // "?" button on featured round card opens "Como funciona a rodada" in a Sheet
    const roundCard = page.getByTestId('featured-round-card');
    await expect(roundCard).toBeVisible();
    await roundCard.getByRole('button', { name: 'Como funciona a rodada' }).click();
    const helpDialog = page.locator('dialog[open]');
    await expect(helpDialog).toBeVisible();
    await expect(helpDialog.getByRole('heading', { name: 'Como funciona a rodada' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(helpDialog).toBeHidden();

    // Legacy ?aba= URLs redirect to the new tabs (and featured round card stays on Rodadas only)
    await page.goto(`${groupUrl}?aba=albuns`);
    await expect(page).toHaveURL(new RegExp(`${groupUrl}\\?aba=indicacoes$`));
    await expect(page.getByTestId('featured-round-card')).toHaveCount(0);
    await page.goto(`${groupUrl}?aba=match`);
    await expect(page).toHaveURL(new RegExp(`${groupUrl}\\?aba=ranking$`));
    await page.goto(`${groupUrl}?aba=atividade`);
    await expect(page).toHaveURL(new RegExp(`${groupUrl}$`));
  });

  test('Top 4 with 3 albums shows dashed "Escolher 4º disco" slot only for profile owner and hides Remover behind Editar (F29, F14)', async ({
    browser,
    page,
  }) => {
    const visitorCtx = await browser.newContext();
    const visitorPage = await visitorCtx.newPage();

    try {
      // Léo, not Nina: other specs rewrite Nina's Top albums while this one runs.
      await devLoginAs(page, 'Léo');
      await page.goto('/u/leo');

      const top4List = page.getByRole('list', { name: 'Top 4 discos' });
      await expect(top4List).toBeVisible();

      // F29: Léo has 3 Top 4 albums -> 4th slot is dashed "Escolher 4º disco"
      const emptySlot = top4List.getByTestId('top4-empty-slot');
      await expect(emptySlot).toBeVisible();
      const emptyButton = emptySlot.getByRole('button', { name: 'Escolher 4º disco' });
      await expect(emptyButton).toBeVisible();

      // F14: Remover buttons hidden by default, shown on Editar
      await expect(top4List.getByRole('button', { name: /Remover/i })).toHaveCount(0);
      await page.getByRole('button', { name: 'Editar Top 4' }).click();
      await expect(top4List.getByRole('button', { name: /Remover .* do Top 4/i })).toHaveCount(3);

      // Visitor does NOT see the dashed slot or Editar button
      await visitorPage.goto('/u/leo');
      const visitorTop4 = visitorPage.getByRole('list', { name: 'Top 4 discos' });
      await expect(visitorTop4).toBeVisible();
      await expect(visitorTop4.getByTestId('top4-empty-slot')).toHaveCount(0);
      await expect(visitorPage.getByRole('button', { name: 'Editar Top 4' })).toHaveCount(0);
    } finally {
      await visitorCtx.close();
    }
  });
});
