import { expect, test, type Page } from '@playwright/test';

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M4 comparison, match, genre profile, and tabbed home feed', () => {
  test('Nina sees match on Rafa profile, opens /match/rafa with agree/clash and genre lists, and sees own genre profile', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    // Open Rafa's profile and verify compact match block
    await page.goto('/u/rafa');
    await expect(page.getByRole('heading', { name: 'Rafa' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Match com você' })).toBeVisible();
    // The phone/tablet copy of the match card is hidden on desktop, where it sits in the rail.
    await expect(page.getByText(/Match de \d+%/i).filter({ visible: true })).toBeVisible();

    // Navigate to /match/rafa
    await page.getByRole('link', { name: 'Ver comparação' }).click();
    await expect(page).toHaveURL(/\/match\/rafa$/);
    await expect(page.getByRole('heading', { name: 'Você e Rafa' })).toBeVisible();
    await expect(page.getByText(/Match de \d+%/i)).toBeVisible();
    await expect(
      page.getByText(
        /(Quase o mesmo gosto|Gostos parecidos|Gostos diferentes|Gostos bem diferentes)/i,
      ),
    ).toBeVisible();

    // Expandable explanation reveals confidence, mean diff, and formula
    await page.getByText('como é calculado').click();
    await expect(page.getByText(/diferença média de \d+\.\d pontos?/i)).toBeVisible();
    await expect(page.getByText(/70% da proximidade das notas/i)).toBeVisible();

    // Highlight ("A maior briga" with BRAT) and agreements cover grid ("Vocês concordam")
    await expect(page.getByRole('heading', { name: 'A maior briga' })).toBeVisible();
    await expect(page.getByRole('link', { name: /BRAT/i })).toBeVisible();

    const agreeList = page.getByRole('list', { name: 'Discos em que vocês concordam' });
    await expect(agreeList).toBeVisible();
    await expect(agreeList.getByRole('link', { name: /Clube Da Esquina/i })).toBeVisible();

    // Genres section (in right rail on desktop xl, or center column below xl)
    await expect(
      page.getByRole('heading', { name: 'Gêneros' }).filter({ visible: true }),
    ).toBeVisible();

    // Own profile shows "Gosto por gênero" collapsed below stats; expanding reveals the bars
    await page.goto('/u/nina');
    await expect(page.getByRole('heading', { name: 'Gosto por gênero' })).toBeVisible();
    await expect(page.getByRole('list', { name: /Gêneros favoritos de Nina/i })).toBeHidden();
    await page
      .locator('summary', { hasText: 'Gosto por gênero' })
      .filter({ visible: true })
      .click();
    await expect(page.getByRole('list', { name: /Gêneros favoritos de Nina/i })).toBeVisible();
  });

  test('album page shows group comparison with dot plot, mean, and std dev', async ({ page }) => {
    await devLoginAsNina(page);

    // Open Domingo de Disco -> Indicações tab and click Sobrevivendo no Inferno (rated by all 6 members)
    await page.goto('/grupos');
    await page
      .getByRole('link', { name: /Domingo de Disco/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+$/);
    await page.getByRole('link', { name: 'Indicações', exact: true }).click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?aba=indicacoes$/);

    await page
      .getByRole('list', { name: 'Discos indicados ao grupo' })
      .getByRole('link', { name: /Sobrevivendo no Inferno/i })
      .first()
      .click();

    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
    await expect(page.getByRole('heading', { name: 'Notas no grupo' })).toBeVisible();
    await expect(page.getByTestId('group-dot-plot')).toBeVisible();
    await expect(page.getByText('média do grupo', { exact: true })).toBeVisible();
    await expect(page.getByText(/^(notas parecidas|notas variadas|grupo dividido)$/)).toBeVisible();
    await expect(page.getByRole('list', { name: /Avaliações de Domingo de Disco/i })).toBeVisible();
  });

  test('group Ranking tab lists ranked member pairs with viewer pairs highlighted', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/grupos');
    await page
      .getByRole('link', { name: /Domingo de Disco/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+$/);

    await page.getByRole('link', { name: 'Ranking', exact: true }).click();
    await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]+\?aba=ranking$/);

    const rankingList = page.getByRole('list', { name: 'Ranking de matches do grupo' });
    await expect(rankingList).toBeVisible();
    await expect(rankingList.getByRole('listitem')).toHaveCount(5);

    await page.locator('summary', { hasText: 'Ver todas as 15 duplas' }).click();
    const remainingList = page.getByRole('list', { name: 'Demais duplas do ranking' });
    await expect(remainingList).toBeVisible();
    await expect(remainingList.getByRole('listitem')).toHaveCount(10);
    await expect(remainingList.getByRole('listitem').first()).toContainText(/^6/);

    // Nina is in 5 of the 15 pairs: every one shows up once, above or below the cut.
    const viewerPairLinks = 'a[href^="/match/"]';
    const above = await rankingList.locator(viewerPairLinks).count();
    const below = await remainingList.locator(viewerPairLinks).count();
    expect(above + below).toBe(5);

    // Quick viewer matches strip links directly to /match/rafa
    const viewerMatches = page.getByRole('list', { name: 'Seus matches no grupo' });
    await expect(viewerMatches).toBeVisible();
    await expect(viewerMatches.getByRole('link', { name: /Rafa/i })).toHaveAttribute(
      'href',
      '/match/rafa',
    );
  });

  test('home tabs Tudo, Grupos, and Seguindo switch by URL and render feed rows', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    const filterNav = page.getByRole('navigation', { name: 'Filtro do início' });
    await expect(filterNav.getByRole('link', { name: 'Tudo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('list', { name: 'Avaliações — Tudo' })).toBeVisible();

    // Switch to Grupos tab
    await filterNav.getByRole('link', { name: 'Grupos' }).click();
    await expect(page).toHaveURL(/\/\?aba=grupos$/);
    await expect(filterNav.getByRole('link', { name: 'Grupos' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const gruposList = page.getByRole('list', { name: 'Avaliações — Grupos' });
    await expect(gruposList).toBeVisible();
    await expect(gruposList.getByRole('link', { name: 'Domingo de Disco' }).first()).toBeVisible();

    // Switch to Seguindo tab
    await filterNav.getByRole('link', { name: 'Seguindo' }).click();
    await expect(page).toHaveURL(/\/\?aba=seguindo$/);
    await expect(filterNav.getByRole('link', { name: 'Seguindo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('list', { name: 'Avaliações — Seguindo' })).toBeVisible();
  });
});
