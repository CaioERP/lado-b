import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const CAETANO_DEEZER_ID = 232;
const CAETANO_MB_ID = 'f07dbc2f-317b-470f-bad4-5f1b0eb6faf1';

const SEEDED_CAETANO_RELEASES = [
  {
    id: '11111111-1111-4111-8111-000000000001',
    title: 'Caetano Veloso',
    year: 1968,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000002',
    title: 'Tropicália ou Panis et Circensis',
    year: 1968,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000003',
    title: 'Tropicália',
    year: 1968,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000004',
    title: 'Caetano Veloso',
    year: 1969,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000005',
    title: 'Caetano Veloso',
    year: 1971,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000006',
    title: 'Transa',
    year: 1972,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000007',
    title: 'Araçá Azul',
    year: 1973,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000008',
    title: 'Qualquer Coisa',
    year: 1975,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000009',
    title: 'Jóia',
    year: 1975,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000010',
    title: 'Bicho',
    year: 1977,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000011',
    title: 'Muito',
    year: 1978,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000012',
    title: 'Cinema Transcendental',
    year: 1979,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000013',
    title: 'Outras Palavras',
    year: 1981,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000014',
    title: 'Cores, Nomes',
    year: 1982,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000015',
    title: 'Uns',
    year: 1983,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000016',
    title: 'Velô',
    year: 1984,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000017',
    title: 'Estrangeiro',
    year: 1989,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000018',
    title: 'Circuladô',
    year: 1991,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000019',
    title: 'Livro',
    year: 1997,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000020',
    title: 'Cê',
    year: 2006,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000021',
    title: 'Zii e Zie',
    year: 2009,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000022',
    title: 'Abraçaço',
    year: 2012,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000023',
    title: 'Meu Coco',
    year: 2021,
    primaryType: 'Album',
    secondaryTypes: [],
  },
  {
    id: '11111111-1111-4111-8111-000000000024',
    title: 'Prenda Minha',
    year: 1998,
    primaryType: 'Album',
    secondaryTypes: ['Live'],
  },
  {
    id: '11111111-1111-4111-8111-000000000025',
    title: 'Caetano Veloso Ao Vivo',
    year: 1986,
    primaryType: 'Album',
    secondaryTypes: ['Live'],
  },
  {
    id: '11111111-1111-4111-8111-000000000026',
    title: 'Ofertório',
    year: 2018,
    primaryType: 'Album',
    secondaryTypes: ['Live'],
  },
  {
    id: '11111111-1111-4111-8111-000000000027',
    title: 'Sem Lenço Sem Documento',
    year: 1990,
    primaryType: 'Album',
    secondaryTypes: ['Compilation'],
  },
];

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Missing Supabase admin env vars for artist-page e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAsNina(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Nina/i }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('Artist page rework (/artista/232)', () => {
  const admin = createServiceClient();
  let previousCatalog: Database['public']['Tables']['artist_catalogs']['Row'] | null = null;
  let ninaId = '';
  let initialNinaQueueAlbumIds = new Set<string>();
  let tempReviewId: string | null = null;

  test.beforeAll(async () => {
    const { data: existingCatalog } = await admin
      .from('artist_catalogs')
      .select('*')
      .eq('deezer_artist_id', CAETANO_DEEZER_ID)
      .maybeSingle();
    previousCatalog = existingCatalog;

    const { error: upsertErr } = await admin.from('artist_catalogs').upsert(
      {
        deezer_artist_id: CAETANO_DEEZER_ID,
        musicbrainz_artist_id: CAETANO_MB_ID,
        releases: SEEDED_CAETANO_RELEASES as unknown as NonNullable<Json>,
        status: 'ready',
        attempted_at: new Date().toISOString(),
        fetched_at: new Date().toISOString(),
      },
      { onConflict: 'deezer_artist_id' },
    );
    if (upsertErr) throw upsertErr;

    const { data: nina } = await admin
      .from('profiles')
      .select('id')
      .eq('username', 'nina')
      .single();
    if (!nina) throw new Error('Seeded profile nina not found');
    ninaId = nina.id;

    const { data: queueRows } = await admin
      .from('listen_queue')
      .select('album_id')
      .eq('user_id', ninaId);
    initialNinaQueueAlbumIds = new Set((queueRows ?? []).map((row) => row.album_id));

    // Ensure at least one visible friend review exists on a Caetano Veloso album for Nina.
    const { data: caetanoAlbums } = await admin
      .from('albums')
      .select('id')
      .eq('deezer_artist_id', CAETANO_DEEZER_ID);
    const albumIds = (caetanoAlbums ?? []).map((a) => a.id);

    if (albumIds.length > 0) {
      const { data: friendReviews } = await admin
        .from('reviews')
        .select('id')
        .in('album_id', albumIds)
        .neq('user_id', ninaId)
        .limit(1);

      if (!friendReviews || friendReviews.length === 0) {
        const { data: theo } = await admin
          .from('profiles')
          .select('id')
          .eq('username', 'theo')
          .single();
        if (theo) {
          const { data: inserted } = await admin
            .from('reviews')
            .insert({ user_id: theo.id, album_id: albumIds[0]!, score: 9.0 })
            .select('id')
            .single();
          tempReviewId = inserted?.id ?? null;
        }
      }
    }
  });

  test.afterAll(async () => {
    if (tempReviewId) {
      await admin.from('reviews').delete().eq('id', tempReviewId);
    }

    if (ninaId) {
      const { data: currentQueue } = await admin
        .from('listen_queue')
        .select('album_id')
        .eq('user_id', ninaId);
      const addedQueueIds = (currentQueue ?? [])
        .map((r) => r.album_id)
        .filter((id) => !initialNinaQueueAlbumIds.has(id));
      if (addedQueueIds.length > 0) {
        await admin
          .from('listen_queue')
          .delete()
          .eq('user_id', ninaId)
          .in('album_id', addedQueueIds);
      }
    }

    if (previousCatalog) {
      await admin.from('artist_catalogs').upsert(previousCatalog, {
        onConflict: 'deezer_artist_id',
      });
    } else {
      await admin.from('artist_catalogs').delete().eq('deezer_artist_id', CAETANO_DEEZER_ID);
    }
  });

  test('opening Caetano Veloso shows Comece por este, Quero ouvir, chips, sort, and Ver mais', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/buscar?q=Tropicalia');
    const resultsList = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
    await expect(resultsList).toBeVisible();

    const tropicaliaRow = resultsList
      .getByRole('link', { name: /Tropicália.*Caetano Veloso/i })
      .first();
    await expect(tropicaliaRow).toBeVisible();
    await tropicaliaRow.click();

    await expect(page).toHaveURL(/\/album\/[0-9a-f-]+$/);
    const artistLink = page.getByRole('link', { name: 'Caetano Veloso' });
    await expect(artistLink).toBeVisible();
    await artistLink.click();

    await expect(page).toHaveURL(/\/artista\/\d+$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Caetano Veloso' })).toBeVisible();

    // Legacy sections are gone.
    await expect(page.getByRole('heading', { name: 'No Lado B' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Você e Caetano Veloso/i })).toHaveCount(0);

    // Comece por este + Quero ouvir -> Na sua fila (keeps same album on screen).
    const starter = page.getByTestId('artist-starter');
    await expect(starter).toBeVisible();
    await expect(starter.getByRole('heading', { name: 'Comece por este' })).toBeVisible();
    await expect(starter.getByRole('link', { name: 'Abrir disco' })).toBeVisible();

    const queueButton = starter.getByRole('button', { name: 'Quero ouvir' });
    await expect(queueButton).toBeVisible();
    await queueButton.click();

    await expect(starter.getByRole('link', { name: 'Na sua fila' })).toHaveAttribute(
      'href',
      '/fila',
    );
    await expect(starter.getByRole('status')).toContainText(/adicionado à sua fila/i);
    await expect(starter.getByRole('button', { name: 'Quero ouvir' })).toHaveCount(0);

    // Verify no spurious recommended_by was attached to newly queued rows.
    const { data: queueAfter } = await admin
      .from('listen_queue')
      .select('album_id, recommended_by')
      .eq('user_id', ninaId);
    for (const row of queueAfter ?? []) {
      if (!initialNinaQueueAlbumIds.has(row.album_id)) {
        expect(row.recommended_by).toBeNull();
      }
    }

    // Discography: chips, sort <select>, and Ver mais.
    const discography = page.getByTestId('artist-discography');
    await expect(discography).toBeVisible();
    await expect(discography.getByRole('heading', { name: 'Discografia' })).toBeVisible();

    const filters = discography.getByRole('group', { name: 'Filtrar discografia por tipo' });
    await expect(filters).toBeVisible();
    const studioChip = filters.getByRole('button', { name: /^Estúdio \(\d+\)$/ });
    const liveChip = filters.getByRole('button', { name: /^Ao vivo \(\d+\)$/ });
    await expect(studioChip).toHaveAttribute('aria-pressed', 'true');

    const sortSelect = discography.getByLabel('Ordenar discografia');
    await expect(sortSelect).toHaveValue('newest');
    await sortSelect.selectOption('oldest');
    await expect(sortSelect).toHaveValue('oldest');

    const discoList = discography.getByRole('list', { name: /Discografia de Caetano Veloso/i });
    const initialCount = await discoList.getByRole('link').count();
    expect(initialCount).toBeLessThanOrEqual(12);

    const showMoreBtn = discography.getByRole('button', { name: /^Ver mais \d+ disco/ });
    if ((await showMoreBtn.count()) > 0) {
      await showMoreBtn.click();
      const expandedCount = await discoList.getByRole('link').count();
      expect(expandedCount).toBeGreaterThan(12);
      await expect(discoList.getByRole('link').nth(12)).toBeFocused();
    }

    await liveChip.click();
    await expect(liveChip).toHaveAttribute('aria-pressed', 'true');
    await expect(studioChip).toHaveAttribute('aria-pressed', 'false');
    await studioChip.click();
    await expect(await discoList.getByRole('link').count()).toBeLessThanOrEqual(12);
  });

  test('places Avaliados por amigos in the right rail at 1440px and in the main column at 375px', async ({
    browser,
  }) => {
    // Desktop 1440px
    const desktopCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'pt-BR',
    });
    const desktopPage = await desktopCtx.newPage();
    try {
      await devLoginAsNina(desktopPage);
      await desktopPage.goto(`/artista/${CAETANO_DEEZER_ID}`);
      await expect(
        desktopPage.getByRole('heading', { level: 1, name: 'Caetano Veloso' }),
      ).toBeVisible();

      await expect(desktopPage.getByTestId('artist-friends-rail')).toBeVisible();
      await expect(desktopPage.getByTestId('artist-friends-main')).toBeHidden();

      const overflow = await desktopPage.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    } finally {
      await desktopCtx.close();
    }

    // Mobile 375px
    const mobileCtx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      locale: 'pt-BR',
    });
    const mobilePage = await mobileCtx.newPage();
    try {
      await devLoginAsNina(mobilePage);
      await mobilePage.goto(`/artista/${CAETANO_DEEZER_ID}`);
      await expect(
        mobilePage.getByRole('heading', { level: 1, name: 'Caetano Veloso' }),
      ).toBeVisible();

      await expect(mobilePage.getByTestId('artist-friends-main')).toBeVisible();
      await expect(mobilePage.getByTestId('artist-friends-rail')).toBeHidden();

      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    } finally {
      await mobileCtx.close();
    }
  });

  test('first visit: refreshes on its own when the catalog arrives and opens on Estúdio', async ({
    page,
  }) => {
    const { error: pendingErr } = await admin
      .from('artist_catalogs')
      .update({ status: 'pending', releases: [], attempted_at: new Date().toISOString() })
      .eq('deezer_artist_id', CAETANO_DEEZER_ID);
    if (pendingErr) throw pendingErr;

    await devLoginAsNina(page);
    await page.goto(`/artista/${CAETANO_DEEZER_ID}`);
    const discography = page.getByTestId('artist-discography');
    await expect(discography.getByText('Buscando o ano e o tipo dos discos.')).toBeVisible();
    await expect(discography.getByLabel('Ordenar discografia')).toHaveCount(0);

    const { error: readyErr } = await admin
      .from('artist_catalogs')
      .update({
        status: 'ready',
        releases: SEEDED_CAETANO_RELEASES as unknown as NonNullable<Json>,
      })
      .eq('deezer_artist_id', CAETANO_DEEZER_ID);
    if (readyErr) throw readyErr;

    await expect(discography.getByRole('button', { name: /^Estúdio \(\d+\)$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 20_000 },
    );
    await expect(discography.getByText('Buscando o ano e o tipo dos discos.')).toHaveCount(0);
  });

  test('renders artist page in English when NEXT_LOCALE=en', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ locale: 'en' });
    await context.addCookies([
      {
        name: 'NEXT_LOCALE',
        value: 'en',
        url: baseURL ?? 'http://127.0.0.1:3100',
      },
    ]);
    const page = await context.newPage();
    try {
      await page.goto('/login');
      await page.getByRole('button', { name: /Nina/i }).click();
      await expect(page).toHaveURL(/\/$/);

      await page.goto(`/artista/${CAETANO_DEEZER_ID}`);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('heading', { level: 1, name: 'Caetano Veloso' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Discography' })).toBeVisible();
      await expect(page.getByLabel('Sort discography')).toHaveValue('newest');
    } finally {
      await context.close();
    }
  });

  test('search: a matching artist is listed before the album results and opens its page', async ({
    page,
  }) => {
    await devLoginAsNina(page);

    await page.goto('/buscar?q=caetano');
    const artistResults = page.getByRole('list', { name: 'Artistas encontrados' });
    const albumResults = page.getByRole('list', { name: /Resultados da busca de álbuns/i });
    await expect(artistResults).toBeVisible();
    await expect(albumResults).toBeVisible();

    const artistTop = (await artistResults.boundingBox())?.y ?? Number.POSITIVE_INFINITY;
    const albumsTop = (await albumResults.boundingBox())?.y ?? 0;
    expect(artistTop).toBeLessThan(albumsTop);

    await artistResults
      .getByRole('link', { name: /Caetano Veloso/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/artista\/232$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Caetano Veloso' })).toBeVisible();

    await page.goto('/buscar?q=Blonde');
    await expect(page.getByRole('list', { name: /Resultados da busca de álbuns/i })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Artistas encontrados' })).toHaveCount(0);
  });
});
