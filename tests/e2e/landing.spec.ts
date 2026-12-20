import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe('Public landing page (/ and /conheca)', () => {
  test('logged-out visitor on / sees the landing page while URL stays /', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
    ).toBeVisible();

    const main = page.getByRole('main');
    const createAccountCta = main.getByRole('link', { name: 'Criar conta' }).first();
    const signInCta = main.getByRole('link', { name: 'Já tenho conta' }).first();

    await expect(createAccountCta).toBeVisible();
    await expect(createAccountCta).toHaveAttribute('href', '/login?modo=criar');
    await expect(signInCta).toBeVisible();
    await expect(signInCta).toHaveAttribute('href', '/login');

    // Numbered round explanation, interactive demo, and FAQ
    await expect(
      page.getByRole('heading', { level: 2, name: 'Como funciona uma rodada' }),
    ).toBeVisible();
    await expect(page.locator('ol li')).toHaveCount(4);

    const demo = page.getByTestId('landing-reveal-demo');
    await expect(demo).toBeVisible();
    await expect(demo.getByText('Nina', { exact: true })).toBeVisible();
    await expect(demo.getByText('Léo', { exact: true })).toBeVisible();
    await expect(demo.getByText('Bia', { exact: true })).toBeVisible();
    await expect(demo.getByText('Davi', { exact: true })).toBeVisible();
    await expect(demo.getByTestId('landing-reveal-group-score')).toBeVisible();
    await expect(demo.locator('[data-demo-friend="davi"]')).toHaveAttribute(
      'data-score-tone',
      'conflict',
    );

    // SEO metadata
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'pt_BR');
    const robotsMeta = await page.locator('meta[name="robots"]').first().getAttribute('content');
    expect(robotsMeta).toContain('index');
    expect(robotsMeta).not.toContain('noindex');
  });

  test('"Criar conta" opens /login with the Criar conta tab selected and preserves ?next', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Criar conta' }).first().click();

    await expect(page).toHaveURL(/\/login\?modo=criar$/);
    await expect(page.getByRole('tab', { name: 'Criar conta' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('tab', { name: 'Entrar' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await expect(page.getByLabel('Confirmar senha', { exact: true })).toBeVisible();

    // Preserves next param alongside modo=criar
    await page.goto('/login?modo=criar&next=%2Ffila');
    await expect(page.getByRole('tab', { name: 'Criar conta' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('input[name="next"]')).toHaveValue('/fila');

    // Invalid modo falls back to Entrar
    await page.goto('/login?modo=qualquer');
    await expect(page.getByRole('tab', { name: 'Entrar' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test('"Já tenho conta" opens /login with Entrar selected and /login links back to /conheca', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Já tenho conta' }).first().click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('tab', { name: 'Entrar' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    const aboutLink = page.locator('footer').getByRole('link', { name: 'Conheça o Lado B' });
    await expect(aboutLink).toBeVisible();
    await expect(aboutLink).toHaveAttribute('href', '/conheca');

    const box = await aboutLink.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    await aboutLink.click();
    await expect(page).toHaveURL(/\/conheca$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
    ).toBeVisible();
  });

  test('authenticated user on / sees the normal home and on /conheca sees "Abrir o Lado B"', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();

    await page.goto('/conheca');
    await expect(page).toHaveURL(/\/conheca$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
    ).toBeVisible();

    const openAppCta = page.getByRole('main').getByRole('link', { name: 'Abrir o Lado B' }).first();
    await expect(openAppCta).toBeVisible();
    await expect(openAppCta).toHaveAttribute('href', '/');
    await expect(page.getByRole('main').getByRole('link', { name: 'Criar conta' })).toHaveCount(0);
  });

  test('prefers-reduced-motion shows final demo scores immediately without flip animation', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();

    try {
      await page.goto('/');
      const demo = page.getByTestId('landing-reveal-demo');
      await expect(demo).toBeVisible();
      await expect(demo).toHaveAttribute('data-reduced-motion', 'true');
      await expect(demo).toHaveAttribute('data-reveal-state', 'static');

      await expect(demo.getByText('Nota 4.0 de 10')).toBeAttached();
      await expect(demo.getByText('Nota 8.5 de 10')).toBeAttached();
      await expect(demo.getByText('Nota 9.0 de 10')).toBeAttached();
      await expect(demo.getByText('Nota 9.5 de 10')).toBeAttached();
      await expect(demo.getByText('Nota do grupo 7.8 de 10')).toBeAttached();

      const animatedCount = await demo.locator('[data-flip-animated="true"]').count();
      expect(animatedCount).toBe(0);
    } finally {
      await context.close();
    }
  });

  test('robots.txt allows root and /conheca and sitemap.xml includes root URL', async ({
    request,
  }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Allow: /$');
    expect(robotsText).toContain('Allow: /conheca');
    expect(robotsText).toContain('Allow: /u/');
    expect(robotsText).toContain('Disallow: /');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toMatch(/<loc>https?:\/\/[^<]+\/<\/loc>/);
  });

  for (const vp of [
    { name: 'mobile', width: 360, height: 800 },
    { name: 'desktop', width: 1280, height: 800 },
  ] as const) {
    test(`landing page passes axe WCAG 2.2 AA without horizontal overflow (${vp.name} ${vp.width}x${vp.height})`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      try {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(
          page.getByRole('heading', { level: 1, name: 'Notas de discos entre amigos' }),
        ).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
        await expect(page.locator('h1:visible')).toHaveCount(1);

        // Open a FAQ item so expanded content is audited as well
        await page.locator('details summary').first().click();

        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflowPx).toBeLessThanOrEqual(1);

        const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
        expect(results.violations).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});
