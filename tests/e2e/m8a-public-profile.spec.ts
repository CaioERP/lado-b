import { expect, test } from '@playwright/test';

test.describe('M8a public profile pages for logged-out visitors', () => {
  test('visitor views /u/nina with visible reviews, ZERO open-round Acabou Chorare data, Entrar CTAs, and SEO metadata', async ({
    page,
  }) => {
    await page.goto('/u/nina');

    // Stays on /u/nina without redirecting to /login
    await expect(page).toHaveURL(/\/u\/nina$/);
    await expect(page.getByRole('heading', { name: 'Nina', exact: true })).toBeVisible();
    await expect(page.getByText('@nina')).toBeVisible();

    // Visitor shell: Entrar header CTA + Entrar para seguir CTA
    const headerEntrar = page.locator('header').getByRole('link', { name: 'Entrar', exact: true });
    await expect(headerEntrar).toBeVisible();
    await expect(headerEntrar).toHaveAttribute('href', '/login?next=%2Fu%2Fnina');

    const followCta = page.getByRole('link', { name: 'Entrar para seguir', exact: true });
    await expect(followCta).toBeVisible();
    await expect(followCta).toHaveAttribute('href', '/login?next=%2Fu%2Fnina');

    // Viewer-only UI must be hidden
    await expect(page.getByTestId('notifications-bell-mobile')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sair', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /match com você/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Ver comparação' })).toHaveCount(0);

    // Visible reviews appear (e.g. Blonde, Clube Da Esquina)
    const reviewsList = page.getByRole('list', { name: /Avaliações de Nina/i });
    await expect(reviewsList).toBeVisible();
    await expect(reviewsList.getByText('Blonde')).toBeVisible();
    await expect(reviewsList.getByText('Clube Da Esquina')).toBeVisible();

    // Album links in reviews go to /login?next=%2Falbum%2F...
    const firstReviewLink = reviewsList.locator('a').first();
    await expect(firstReviewLink).toHaveAttribute('href', /^\/login\?next=%2Falbum%2F[0-9a-f-]+$/);

    // SECURITY ASSERTION: open-round album (Acabou Chorare, Round 5) MUST NOT appear anywhere in HTML
    const html = await page.content();
    expect(html).not.toContain('Acabou Chorare');
    expect(html).not.toContain('Sol em forma de disco');

    // SEO metadata: title, canonical, Open Graph, indexable robots
    await expect(page).toHaveTitle(/Nina \(@nina\).*Lado B/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/u\/nina$/);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'profile');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      /Nina \(@nina\)/,
    );
    await expect(page.locator('meta[name="robots"][content*="index"]').first()).toBeAttached();
    const robotsContent = await page.locator('meta[name="robots"]').first().getAttribute('content');
    expect(robotsContent).not.toContain('noindex');
  });

  test('visitor can browse /u/nina/seguidores and /u/nina/seguindo without login', async ({
    page,
  }) => {
    await page.goto('/u/nina/seguidores');
    await expect(page).toHaveURL(/\/u\/nina\/seguidores$/);
    await expect(page.getByRole('heading', { name: 'Nina', exact: true })).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: 'Seguidores e seguindo' })
        .getByRole('link', { name: /seguidor/i }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('list', { name: /Seguidores de Nina/i })).toBeVisible();
    await expect(
      page.locator('header').getByRole('link', { name: 'Entrar', exact: true }),
    ).toHaveAttribute('href', '/login?next=%2Fu%2Fnina%2Fseguidores');

    await page.goto('/u/nina/seguindo');
    await expect(page).toHaveURL(/\/u\/nina\/seguindo$/);
    await expect(page.getByRole('heading', { name: 'Nina', exact: true })).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: 'Seguidores e seguindo' })
        .getByRole('link', { name: /seguindo/i }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('list', { name: /Perfis que Nina segue/i })).toBeVisible();
  });

  test('unknown username renders not-found UI with noindex for visitors', async ({ page }) => {
    await page.goto('/u/usuario_inexistente_m8a_999');
    await expect(page.getByRole('heading', { name: 'Perfil não encontrado' })).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Entrar no Lado B' }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  });

  test('private app routes (/grupos, /fila) still redirect logged-out visitors to /login', async ({
    page,
  }) => {
    await page.goto('/grupos');
    await expect(page).toHaveURL(/\/login\?next=%2Fgrupos$/);
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();

    await page.goto('/fila');
    await expect(page).toHaveURL(/\/login\?next=%2Ffila$/);
  });

  test('robots.txt and sitemap.xml are publicly accessible and expose public profiles only', async ({
    request,
  }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Allow: /u/');
    expect(robotsText).toContain('Disallow: /');
    expect(robotsText).toContain('/sitemap.xml');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('/u/nina');
  });
});
