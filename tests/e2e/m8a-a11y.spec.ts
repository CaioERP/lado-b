import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import type { DiscoveryPoolCandidate } from '../../src/lib/domain/discovery';
import type { Database, Json } from '../../src/lib/supabase/database.types';
import { scrollRevealIntoView } from './support/round-reveal';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

async function ensureSyntheticNinaSnapshot(): Promise<() => Promise<void>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    return async () => {};
  }

  const admin = createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: nina } = await admin
    .from('profiles')
    .select('id')
    .eq('username', 'nina')
    .maybeSingle();

  if (!nina) {
    return async () => {};
  }

  const [existingSnapRes, reviewsRes, queueRes, albumsRes] = await Promise.all([
    admin
      .from('discovery_snapshots')
      .select('candidates, review_count, computed_at')
      .eq('user_id', nina.id)
      .maybeSingle(),
    admin.from('reviews').select('album_id').eq('user_id', nina.id),
    admin.from('listen_queue').select('album_id').eq('user_id', nina.id),
    admin
      .from('albums')
      .select('id, deezer_id, title, artist, year, original_year, cover_url')
      .order('created_at', { ascending: true })
      .limit(40),
  ]);

  if (existingSnapRes.data) {
    // Keep Nina's existing snapshot untouched.
    return async () => {};
  }

  const reviewCount = (reviewsRes.data ?? []).length;
  const usedIds = new Set<string>([
    ...(reviewsRes.data ?? []).map((r) => r.album_id),
    ...(queueRes.data ?? []).map((q) => q.album_id),
  ]);
  const picks = (albumsRes.data ?? [])
    .filter((a) => !usedIds.has(a.id) && a.deezer_id > 0)
    .slice(0, 4);

  const syntheticPool: DiscoveryPoolCandidate[] = picks.map((album, idx) => ({
    source: 'graph',
    deezerAlbumId: album.deezer_id,
    title: album.title,
    artistName: `Artista Sintético ${idx + 1}`,
    deezerArtistId: 990001 + idx,
    coverUrl: album.cover_url,
    year: album.original_year ?? album.year,
    deezerGenreId: 100 + idx,
    genreSlug: 'mpb',
    albumFans: 2500,
    artistFans: idx === 3 ? 4200 : 45_000 + idx * 10_000,
    relevance: 1 - idx * 0.12,
    hop: idx === 3 ? 2 : 1,
    seedArtistId: 880001 + idx,
    reason: {
      seedAlbumTitle: 'Clube Da Esquina',
      seedScore: 10,
      viaArtistName: idx === 3 ? 'Lô Borges' : null,
    },
  }));

  await admin.from('discovery_snapshots').upsert(
    {
      user_id: nina.id,
      candidates: syntheticPool as unknown as Json[],
      review_count: reviewCount,
      computed_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  return async () => {
    await admin.from('discovery_snapshots').delete().eq('user_id', nina.id);
  };
}

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'desktop', width: 1280, height: 800 },
] as const;

interface RouteViolationSummary {
  route: string;
  viewport: string;
  violations: {
    id: string;
    impact: string | null | undefined;
    help: string;
    nodes: {
      target: unknown;
      failureSummary: string | undefined;
      html: string;
    }[];
  }[];
}

async function devLoginAs(page: Page, userName: 'Nina' | 'Léo'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

async function discoverSeedRoutes(page: Page): Promise<{ groupHref: string; albumHref: string }> {
  await page.goto('/grupos');
  const domingoLink = page.getByRole('link', { name: /Domingo de Disco/i }).first();
  await expect(domingoLink).toBeVisible();
  const groupHref = await domingoLink.getAttribute('href');
  expect(groupHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

  await page.goto(`${groupHref}/rodadas/1`);
  const albumLink = page.locator('main a[href^="/album/"]').first();
  await expect(albumLink).toBeVisible();
  const albumHref = await albumLink.getAttribute('href');
  expect(albumHref).toMatch(/^\/album\/[0-9a-f-]+$/);

  return { groupHref: groupHref!, albumHref: albumHref! };
}

async function runAxe(
  page: Page,
  route: string,
  viewportName: string,
): Promise<RouteViolationSummary | null> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  if (results.violations.length === 0) {
    return null;
  }

  return {
    route,
    viewport: viewportName,
    violations: results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
        html: n.html.slice(0, 220),
      })),
    })),
  };
}

async function auditRoute(
  page: Page,
  route: string,
  viewportName: string,
): Promise<{ failure: RouteViolationSummary | null; title: string }> {
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('h1').first()).toBeVisible();
  if (route === '/descobrir') {
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  }

  // Document-level WCAG checks: lang="pt-BR", non-empty <title>, exactly one visible <h1>,
  // and no horizontal overflow at mobile/desktop widths (WCAG 1.4.10 Reflow).
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  const title = (await page.title()).trim();
  expect(title.length, `Missing <title> on ${route}`).toBeGreaterThan(0);

  const visibleH1Count = await page.locator('h1:visible').count();
  expect(visibleH1Count, `Expected exactly one visible <h1> on ${route} (${viewportName})`).toBe(1);

  const overflowPx = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(
    overflowPx,
    `Horizontal overflow (${overflowPx}px) on ${route} (${viewportName})`,
  ).toBeLessThanOrEqual(1);

  const failure = await runAxe(page, route, viewportName);
  return { failure, title };
}

function formatFailures(failures: RouteViolationSummary[]): string {
  return failures
    .map((f) => {
      const details = f.violations
        .map(
          (v) =>
            `  - [${v.impact ?? 'unknown'}] ${v.id} (${v.nodes.length} node(s)): ${v.help}\n` +
            v.nodes
              .map(
                (n) =>
                  `      target: ${JSON.stringify(n.target)}\n      html: ${n.html}\n      summary: ${n.failureSummary ?? ''}`,
              )
              .join('\n'),
        )
        .join('\n');
      return `Route ${f.route} (${f.viewport}):\n${details}`;
    })
    .join('\n\n');
}

test.describe('M8a WCAG 2.2 AA accessibility audit (read-only)', () => {
  test.describe.serial('logged-in routes with synthetic discovery snapshot', () => {
    let cleanupSnapshot: () => Promise<void> = async () => {};

    test.beforeAll(async () => {
      cleanupSnapshot = await ensureSyntheticNinaSnapshot();
    });

    test.afterAll(async () => {
      await cleanupSnapshot();
    });

    for (const vp of VIEWPORTS) {
      test(`logged-in routes pass axe WCAG 2.2 AA (${vp.name} ${vp.width}x${vp.height})`, async ({
        browser,
      }) => {
        test.setTimeout(240_000);
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
        });
        const page = await context.newPage();

        try {
          await devLoginAs(page, 'Nina');
          const { groupHref, albumHref } = await discoverSeedRoutes(page);

          const routes = [
            '/',
            '/buscar',
            '/buscar?q=Gal+Costa',
            '/buscar?tipo=albuns&q=Blonde',
            '/buscar?tipo=musicas&q=Aerodynamic',
            '/buscar?tipo=pessoas&q=rafa',
            '/buscar?q=zzxqwv',
            '/descobrir',
            '/fila',
            '/notificacoes',
            '/grupos',
            groupHref,
            `${groupHref}?aba=rodadas`,
            `${groupHref}?aba=indicacoes`,
            `${groupHref}?aba=ranking`,
            `${groupHref}?aba=membros`,
            `${groupHref}/configuracoes`,
            `${groupHref}/rodadas/1`,
            `${groupHref}/retrospectiva`,
            '/retrospectiva',
            albumHref,
            '/u/nina',
            '/u/nina/seguidores',
            '/u/nina/seguindo',
            '/match/rafa',
            '/perfil/editar',
            '/rota-inexistente-a11y',
          ];

          const failures: RouteViolationSummary[] = [];
          const distinctBaseTitles = new Map<string, string>();

          for (const route of routes) {
            const { failure, title } = await auditRoute(page, route, vp.name);
            if (!route.includes('?')) {
              distinctBaseTitles.set(route, title);
            }
            if (failure) {
              failures.push(failure);
            }
          }

          // Distinct non-tabbed pages must have unique, descriptive titles.
          expect(new Set(distinctBaseTitles.values()).size).toBe(distinctBaseTitles.size);
          expect(failures, formatFailures(failures)).toEqual([]);
        } finally {
          await context.close();
        }
      });
    }
  });

  for (const vp of VIEWPORTS) {
    test(`logged-out routes pass axe WCAG 2.2 AA (${vp.name} ${vp.width}x${vp.height})`, async ({
      browser,
    }) => {
      test.setTimeout(120_000);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      try {
        const routes = [
          '/',
          '/login',
          '/u/nina',
          '/u/nina/seguidores',
          '/privacidade',
          '/u/usuario_inexistente_a11y',
        ];

        const failures: RouteViolationSummary[] = [];
        const titles = new Map<string, string>();
        for (const route of routes) {
          const { failure, title } = await auditRoute(page, route, vp.name);
          titles.set(route, title);
          if (failure) {
            failures.push(failure);
          }
        }

        // Every logged-out route must have a unique, descriptive title.
        expect(new Set(titles.values()).size).toBe(routes.length);
        expect(failures, formatFailures(failures)).toEqual([]);
      } finally {
        await context.close();
      }
    });

    test(`open round face-down state passes axe WCAG 2.2 AA (${vp.name} ${vp.width}x${vp.height})`, async ({
      browser,
    }) => {
      test.setTimeout(120_000);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      try {
        // Use Léo (has not rated Round 5 and is never mutated by other E2E specs)
        await devLoginAs(page, 'Léo');
        await page.goto('/grupos');
        const domingoLink = page.getByRole('link', { name: /Domingo de Disco/i }).first();
        await expect(domingoLink).toBeVisible();
        const groupHref = await domingoLink.getAttribute('href');
        expect(groupHref).toMatch(/^\/grupos\/[0-9a-f-]+$/);

        const openRoundRoute = `${groupHref!}/rodadas/5`;
        const { failure } = await auditRoute(page, openRoundRoute, vp.name);
        await expect(page.getByTestId('blind-round-progress')).toBeVisible();

        // Also audit the in-place round rating sheet (F8)
        await page.getByRole('button', { name: 'Avaliar', exact: true }).click();
        await expect(page.locator('dialog[open]')).toBeVisible();
        const sheetFailure = await runAxe(page, `${openRoundRoute} (rating sheet open)`, vp.name);
        await page.keyboard.press('Escape');
        await expect(page.locator('dialog[open]')).toBeHidden();

        const failures = [failure, sheetFailure].filter(
          (item): item is RouteViolationSummary => item !== null,
        );
        expect(failures, formatFailures(failures)).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }

  test('keyboard navigation, skip link, Sheet Escape focus return, review composer & expanded comments pass WCAG 2.2 AA', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    try {
      // 1. Visitor shell skip link on /u/nina
      await page.goto('/u/nina');
      await page.keyboard.press('Tab');
      const visitorSkip = page.getByRole('link', { name: 'Pular para o conteúdo principal' });
      await expect(visitorSkip).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('#conteudo-principal')).toBeFocused();

      // 2. Logged-in shell skip link on /
      await devLoginAs(page, 'Nina');
      await page.goto('/');
      await page.keyboard.press('Tab');
      const appSkip = page.getByRole('link', { name: 'Pular para o conteúdo principal' });
      await expect(appSkip).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('#conteudo-principal')).toBeFocused();

      // 3. Sheet open, axe check, Escape closes and returns focus to trigger
      await page.goto('/grupos');
      const createGroupBtn = page.getByRole('button', { name: 'Criar grupo' });
      await createGroupBtn.focus();
      await expect(createGroupBtn).toBeFocused();
      await page.keyboard.press('Enter');

      const failures: RouteViolationSummary[] = [];

      const dialog = page.locator('dialog[open]');
      await expect(dialog).toBeVisible();
      const sheetFailure = await runAxe(page, '/grupos (CreateGroupSheet open)', 'desktop');
      if (sheetFailure) {
        failures.push(sheetFailure);
      }

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(createGroupBtn).toBeFocused();

      // 4. Expanded comments panel passes axe (including author links & textarea)
      const { groupHref, albumHref } = await discoverSeedRoutes(page);
      await page.goto(`${groupHref}/rodadas/1`);
      await scrollRevealIntoView(page, { skip: true });
      const commentsBtn = page.getByTestId('review-comments-toggle').first();
      await expect(commentsBtn).toBeVisible();
      await commentsBtn.click();
      await expect(page.getByTestId('review-comments-panel').first()).toBeVisible();
      const commentsFailure = await runAxe(
        page,
        `${groupHref}/rodadas/1 (comments open)`,
        'desktop',
      );
      if (commentsFailure) {
        failures.push(commentsFailure);
      }

      // 5. Album page: RatingSheet drawer in edit mode (radiogroup keyboard control + axe) and per-track chips focus
      await page.goto(albumHref);
      const headerScore = page.getByTestId('album-header-score');
      const editBtn = headerScore.getByRole('button', { name: 'Editar', exact: true });
      const rateBtn = headerScore.getByRole('button', { name: 'Avaliar', exact: true });
      await expect(editBtn.or(rateBtn)).toBeVisible();
      await ((await editBtn.isVisible()) ? editBtn : rateBtn).click();

      const ratingDialog = page.locator('dialog[open]');
      await expect(ratingDialog).toBeVisible();
      const scoreGroup = ratingDialog.getByRole('radiogroup', { name: 'Nota de 0 a 10' });
      await expect(scoreGroup).toBeVisible();
      const checkedRadio = scoreGroup.locator('[role="radio"][aria-checked="true"]');
      const initialLabel = await checkedRadio.getAttribute('aria-label');
      await checkedRadio.focus();
      await expect(checkedRadio).toBeFocused();
      const stepKey = initialLabel === 'Nota 10' ? 'ArrowLeft' : 'ArrowRight';
      await page.keyboard.press(stepKey);
      const updatedLabel = await scoreGroup
        .locator('[role="radio"][aria-checked="true"]')
        .getAttribute('aria-label');
      expect(updatedLabel).not.toBe(initialLabel);

      // Let the 150ms radio transition-colors settle before Axe reads computed contrast.
      await scoreGroup.evaluate((el) =>
        Promise.all(
          el
            .getAnimations({ subtree: true })
            .map((animation) => animation.finished.catch(() => {})),
        ),
      );

      const composerFailure = await runAxe(page, `${albumHref} (composer edit mode)`, 'desktop');
      if (composerFailure) {
        failures.push(composerFailure);
      }

      // Restore original radio selection so Escape closes cleanly without unsaved-draft prompt.
      await page.keyboard.press(stepKey === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft');
      await page.keyboard.press('Escape');
      await expect(ratingDialog).toBeHidden();

      // Verify per-track rating trigger & expanded chip picker in the desktop right rail pass axe and keyboard focus.
      const tracksSection = page.getByTestId('album-tracks-rail-section');
      await expect(tracksSection).toBeVisible();
      const firstTrackTrigger = tracksSection
        .locator('ol li[data-track-id] button[data-testid^="track-rate-trigger-"]')
        .first();
      await expect(firstTrackTrigger).toBeVisible();
      await firstTrackTrigger.focus();
      await expect(firstTrackTrigger).toBeFocused();
      await page.keyboard.press('Enter');
      const trackPickerFailure = await runAxe(
        page,
        `${albumHref} (track picker expanded)`,
        'desktop',
      );
      if (trackPickerFailure) {
        failures.push(trackPickerFailure);
      }
      await page.keyboard.press('Escape');
      await expect(firstTrackTrigger).toBeFocused();

      expect(failures, formatFailures(failures)).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
