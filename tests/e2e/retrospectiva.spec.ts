import { expect, test, type Page } from '@playwright/test';

async function devLoginAs(page: Page, userName: 'Você' | 'Nina'): Promise<void> {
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

test.describe('Retrospectiva rework', () => {
  test('personal highlight stays out of the wall and wall scores are ordered descending', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');
    await page.goto('/retrospectiva?periodo=tudo');

    const hero = page.getByTestId('retro-hero-album');
    await expect(hero).toBeVisible();
    const heroTitle = (await hero.locator('p a').first().textContent())?.trim() ?? '';
    expect(heroTitle.length).toBeGreaterThan(0);

    const wall = page.getByTestId('retro-wall');
    await expect(wall).toBeVisible();
    const wallItems = wall.locator('ul > li');
    const count = await wallItems.count();
    expect(count).toBeGreaterThanOrEqual(3);

    const wallTitles: string[] = [];
    const wallScores: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const item = wallItems.nth(i);
      const title = (await item.locator('p').last().textContent())?.trim() ?? '';
      const scoreText =
        (await item.locator('[aria-hidden="true"]').first().textContent())?.trim() ?? '';
      wallTitles.push(title);
      wallScores.push(Number(scoreText));
    }

    expect(wallTitles).not.toContain(heroTitle);
    for (let i = 1; i < wallScores.length; i += 1) {
      expect(wallScores[i - 1]!).toBeGreaterThanOrEqual(wallScores[i]!);
    }
  });

  test('year & month steppers navigate back and forward, next is disabled on current, invalid ?em= falls back to current, and switching tab returns to current', async ({
    page,
  }) => {
    await devLoginAs(page, 'Você');

    // Ano: starts at current year with Próximo disabled
    await page.goto('/retrospectiva?periodo=ano');
    const stepNav = page.getByRole('navigation', { name: 'Navegar entre períodos' });
    // The disabled arrow keeps role="link" + aria-disabled for screen readers.
    const enabledNextLink = stepNav.getByRole('link', {
      name: 'Próximo período',
      disabled: false,
    });
    const prevLink = stepNav.getByRole('link', { name: 'Período anterior' });
    await expect(prevLink).toBeVisible();
    await expect(enabledNextLink).toHaveCount(0);
    await expect(
      stepNav.locator('[aria-label="Próximo período"][aria-disabled="true"]'),
    ).toBeVisible();

    const currentYear = (await stepNav.locator('span.text-caption').textContent())?.trim() ?? '';
    expect(currentYear).toMatch(/^\d{4}$/);

    // Go back one year -> URL has ?periodo=ano&em=<prevYear>, Próximo link returns without em
    await prevLink.click();
    await expect(page).toHaveURL(
      new RegExp(`/retrospectiva\\?periodo=ano&em=${Number(currentYear) - 1}$`),
    );
    const nextLink = stepNav.getByRole('link', { name: 'Próximo período' });
    await expect(nextLink).toBeVisible();
    await expect(nextLink).toHaveAttribute('href', '/retrospectiva?periodo=ano');

    // Empty past period shows message + link back to current (no Share button, no search CTA)
    await expect(page.getByTestId('retro-empty')).toBeVisible();
    await expect(
      page.getByText(new RegExp(`Nada por aqui em ${Number(currentYear) - 1}`)),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Compartilhar' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Avaliar disco' })).toHaveCount(0);
    const backCurrentLink = page.getByRole('link', { name: 'Voltar para o período atual' });
    await expect(backCurrentLink).toHaveAttribute('href', '/retrospectiva?periodo=ano');

    await nextLink.click();
    await expect(page).toHaveURL('/retrospectiva?periodo=ano');
    await expect(enabledNextLink).toHaveCount(0);

    // Mês: go back one month and return
    await page
      .getByRole('navigation', { name: 'Período da retrospectiva' })
      .getByRole('link', { name: 'Mês', exact: true })
      .click();
    await expect(page).toHaveURL('/retrospectiva?periodo=mes');
    const monthPrev = stepNav.getByRole('link', { name: 'Período anterior' });
    await monthPrev.click();
    await expect(page).toHaveURL(/\/retrospectiva\?periodo=mes&em=\d{4}-\d{2}$/);
    const monthNext = stepNav.getByRole('link', { name: 'Próximo período' });
    await expect(monthNext).toHaveAttribute('href', '/retrospectiva?periodo=mes');

    // Switching tab from a past month drops &em= and returns to current
    await page
      .getByRole('navigation', { name: 'Período da retrospectiva' })
      .getByRole('link', { name: 'Semana', exact: true })
      .click();
    await expect(page).toHaveURL('/retrospectiva?periodo=semana');

    // Invalid / future / pre-2020 ?em= silently falls back to current period without error
    await page.goto('/retrospectiva?periodo=ano&em=2099');
    await expect(page.getByRole('heading', { name: 'Sua retrospectiva' })).toBeVisible();
    await expect(stepNav.locator('span.text-caption')).toHaveText(currentYear);
    await expect(enabledNextLink).toHaveCount(0);

    await page.goto('/retrospectiva?periodo=mes&em=invalido');
    await expect(page.getByRole('heading', { name: 'Sua retrospectiva' })).toBeVisible();
    await expect(enabledNextLink).toHaveCount(0);

    await page.goto('/retrospectiva?periodo=semana&em=2019-12-31');
    await expect(page.getByRole('heading', { name: 'Sua retrospectiva' })).toBeVisible();
    await expect(enabledNextLink).toHaveCount(0);
  });

  test('group retrospective closed rounds open the matching round page and keeps 1440px rail accessible without duplicate headings', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Você');
      const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');
      await page.goto(`${domingoHref}/retrospectiva?periodo=tudo`);

      // In 1440px, right rail hosts "O que mais dividiu", "Quem mais avaliou", "O que tocou";
      // main-column copies must be hidden from screen readers and focusable elements.
      const rail = page.getByTestId('retro-rail-group');
      await expect(rail).toBeVisible();
      await expect(rail.getByRole('heading', { name: 'Quem mais avaliou' })).toBeVisible();
      await expect(rail.getByRole('heading', { name: 'O que tocou' })).toBeVisible();

      await expect(page.locator('#retro-active-heading-main')).toBeHidden();
      await expect(page.locator('#retro-genres-heading-main')).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Quem mais avaliou' })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'O que tocou' })).toHaveCount(1);

      // Personal 1440px also deduplicates for screen readers
      await page.goto('/retrospectiva?periodo=tudo');
      const personalRail = page.getByTestId('retro-rail-personal');
      await expect(personalRail).toBeVisible();
      await expect(
        personalRail.getByRole('heading', { name: 'Quem mais ouviu como você' }),
      ).toBeVisible();
      await expect(personalRail.getByRole('heading', { name: 'O que tocou' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Quem mais ouviu como você' })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'O que tocou' })).toHaveCount(1);

      // Back to group retro: clicking a closed round opens /grupos/[id]/rodadas/[number]
      await page.goto(`${domingoHref}/retrospectiva?periodo=tudo`);
      const roundsGrid = page.getByTestId('retro-rounds-grid');
      await expect(roundsGrid).toBeVisible();
      const firstRoundLink = roundsGrid.locator('ul > li a').first();
      const roundHref = await firstRoundLink.getAttribute('href');
      expect(roundHref).toMatch(new RegExp(`^${domingoHref}/rodadas/\\d+$`));
      await firstRoundLink.click();
      await expect(page).toHaveURL(new RegExp(`${domingoHref}/rodadas/\\d+$`));
    } finally {
      await context.close();
    }
  });

  test('personal and group retrospective have no horizontal overflow at 375px and show side sections in center column', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();

    try {
      await devLoginAs(page, 'Você');
      const domingoHref = await getGroupHrefByName(page, 'Domingo de Disco');

      for (const route of [
        '/retrospectiva?periodo=tudo',
        `${domingoHref}/retrospectiva?periodo=tudo`,
      ]) {
        await page.goto(route);
        await expect(page.locator('h1').first()).toBeVisible();

        if (route.startsWith('/retrospectiva')) {
          await expect(page.getByTestId('retro-rail-personal')).toBeHidden();
          await expect(page.locator('#retro-genres-heading-main')).toBeVisible();
        } else {
          await expect(page.getByTestId('retro-rail-group')).toBeHidden();
          await expect(page.locator('#retro-active-heading-main')).toBeVisible();
          await expect(page.locator('#retro-genres-heading-main')).toBeVisible();
        }

        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflowPx, `Horizontal overflow on ${route} at 375px`).toBeLessThanOrEqual(1);
      }
    } finally {
      await context.close();
    }
  });
});
