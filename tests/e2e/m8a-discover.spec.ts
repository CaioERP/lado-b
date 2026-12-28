import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeArtistName, type DiscoveryPoolCandidate } from '../../src/lib/domain/discovery';
import type { Database, Json } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Missing Supabase admin env vars for m8a-discover e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAs(page: Page, userName: 'Theo' | 'Nina'): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('M8a /descobrir (synthetic snapshot, no live Deezer calls)', () => {
  test('redirects logged-out visitors from /descobrir to /login', async ({ page }) => {
    await page.goto('/descobrir');
    await expect(page).toHaveURL(/\/login\?next=%2Fdescobrir$/);
  });

  test('renders feature and shelves, promotes cover to feature, supports queue + undo and known + undo, switches levels, and finishes batch', async ({
    baseURL,
    page,
  }) => {
    const admin = createServiceClient();

    const { data: theoProfile, error: theoErr } = await admin
      .from('profiles')
      .select('id, username')
      .eq('username', 'theo')
      .single();

    expect(theoErr).toBeNull();
    const theoId = theoProfile!.id;

    const [reviewsRes, queueRes, openRoundsRes, existingSnapshotRes, albumsRes] = await Promise.all(
      [
        admin
          .from('reviews')
          .select('album_id, album:albums!reviews_album_id_fkey(artist)')
          .eq('user_id', theoId),
        admin.from('listen_queue').select('album_id').eq('user_id', theoId),
        admin
          .from('rounds')
          .select('album_id')
          .not('album_id', 'is', null)
          .gt('closes_at', new Date().toISOString()),
        admin
          .from('discovery_snapshots')
          .select('candidates, review_count, computed_at')
          .eq('user_id', theoId)
          .maybeSingle(),
        admin
          .from('albums')
          .select(
            'id, deezer_id, title, artist, year, original_year, cover_url, track_count, tracks!tracks_album_id_fkey(id)',
          )
          .order('created_at', { ascending: true })
          .limit(1, { referencedTable: 'tracks' })
          .limit(60),
      ],
    );

    const theoReviews = reviewsRes.data ?? [];
    const theoReviewCount = theoReviews.length;
    expect(theoReviewCount).toBeGreaterThanOrEqual(3);

    const reviewedArtistNames = new Set<string>(
      theoReviews
        .map((r) => (r.album?.artist ? normalizeArtistName(r.album.artist) : ''))
        .filter(Boolean),
    );
    const safeGraphArtistName = (raw: string, suffix: string) =>
      reviewedArtistNames.has(normalizeArtistName(raw)) ? `${raw} (${suffix})` : raw;

    const usedAlbumIds = new Set<string>([
      ...theoReviews.map((r) => r.album_id),
      ...(queueRes.data ?? []).map((q) => q.album_id),
    ]);
    const openRoundAlbumIds = new Set<string>(
      (openRoundsRes.data ?? [])
        .map((r) => r.album_id)
        .filter((id): id is string => typeof id === 'string'),
    );

    const availableCatalogAlbums = (albumsRes.data ?? []).filter(
      // "Quero ouvir" reimporta da Deezer o disco que tem track_count > 0 mas
      // nenhuma faixa salva (importOrGetAlbumByDeezerId); um disco sintético
      // vazado por outro teste falharia ali. Só servem discos importáveis.
      (album) =>
        !usedAlbumIds.has(album.id) &&
        album.deezer_id > 0 &&
        (album.track_count === 0 || album.tracks.length > 0),
    );
    expect(availableCatalogAlbums.length).toBeGreaterThanOrEqual(5);

    const availableIds = availableCatalogAlbums.map((a) => a.id);
    const { data: friendReviews } = await admin
      .from('reviews')
      .select('album_id, score, author:profiles!reviews_user_id_fkey(id, username, display_name)')
      .in('album_id', availableIds)
      .neq('user_id', theoId)
      .gte('score', 8.0)
      .order('score', { ascending: false });

    const validFriendReview = (friendReviews ?? []).find(
      (r) => !openRoundAlbumIds.has(r.album_id) && r.author && r.author.username,
    );

    const friendAlbum = validFriendReview
      ? availableCatalogAlbums.find((a) => a.id === validFriendReview.album_id)!
      : availableCatalogAlbums[4]!;
    const otherAlbums = availableCatalogAlbums.filter((a) => a.id !== friendAlbum.id);

    const [famousAlbum, midAlbum, shelfAlbum, wildcardAlbum] = otherAlbums.slice(0, 4) as [
      (typeof availableCatalogAlbums)[number],
      (typeof availableCatalogAlbums)[number],
      (typeof availableCatalogAlbums)[number],
      (typeof availableCatalogAlbums)[number],
    ];

    const friendAuthor = validFriendReview?.author ?? null;
    const friendScore = validFriendReview ? Number(validFriendReview.score) : 9.5;

    // Two albums share seedArtistId 800001 ("Clube Da Esquina") so a shelf is always rendered.
    const syntheticPool: DiscoveryPoolCandidate[] = [
      {
        source: 'graph',
        deezerAlbumId: famousAlbum.deezer_id,
        title: famousAlbum.title,
        artistName: safeGraphArtistName(famousAlbum.artist, 'Famoso'),
        deezerArtistId: 910001,
        coverUrl: famousAlbum.cover_url,
        year: famousAlbum.original_year ?? famousAlbum.year,
        deezerGenreId: 101,
        genreSlug: 'pop',
        albumFans: 400_000,
        artistFans: 2_800_000, // > 1.5M -> hidden in equilibrado and ladob; #1 in conhecido
        relevance: 1.2,
        hop: 1,
        seedArtistId: 800001,
        reason: {
          seedAlbumTitle: 'Clube Da Esquina',
          seedScore: 10,
          viaArtistName: null,
        },
      },
      {
        source: 'graph',
        deezerAlbumId: midAlbum.deezer_id,
        title: midAlbum.title,
        artistName: safeGraphArtistName(midAlbum.artist, 'Médio'),
        deezerArtistId: 910002,
        coverUrl: midAlbum.cover_url,
        year: midAlbum.original_year ?? midAlbum.year,
        deezerGenreId: 102,
        genreSlug: 'rock',
        albumFans: 25_000,
        artistFans: 200_000, // #1 in equilibrado
        relevance: 1.0,
        hop: 1,
        seedArtistId: 800002,
        reason: {
          seedAlbumTitle: 'Blonde',
          seedScore: 9.5,
          viaArtistName: null,
        },
      },
      {
        source: 'graph',
        deezerAlbumId: shelfAlbum.deezer_id,
        title: shelfAlbum.title,
        artistName: safeGraphArtistName(shelfAlbum.artist, 'Semente'),
        deezerArtistId: 910003,
        coverUrl: shelfAlbum.cover_url,
        year: shelfAlbum.original_year ?? shelfAlbum.year,
        deezerGenreId: 103,
        genreSlug: 'mpb',
        albumFans: 18_000,
        artistFans: 120_000,
        relevance: 0.85,
        hop: 1,
        seedArtistId: 800001,
        reason: {
          seedAlbumTitle: 'Clube Da Esquina',
          seedScore: 10,
          viaArtistName: null,
        },
      },
      friendAuthor && friendAuthor.username
        ? {
            source: 'friend',
            deezerAlbumId: friendAlbum.deezer_id,
            title: friendAlbum.title,
            artistName: friendAlbum.artist,
            deezerArtistId: 910005,
            coverUrl: friendAlbum.cover_url,
            year: friendAlbum.original_year ?? friendAlbum.year,
            deezerGenreId: 105,
            genreSlug: 'soul',
            albumFans: 4_300,
            artistFans: 100_000,
            relevance: 0.8,
            hop: null,
            seedArtistId: null,
            reason: {
              friendDisplayName: friendAuthor.display_name,
              friendUsername: friendAuthor.username,
              friendId: friendAuthor.id,
              matchPct: 88,
              friendScore,
            },
          }
        : {
            source: 'graph',
            deezerAlbumId: friendAlbum.deezer_id,
            title: friendAlbum.title,
            artistName: safeGraphArtistName(friendAlbum.artist, 'Amigo'),
            deezerArtistId: 910005,
            coverUrl: friendAlbum.cover_url,
            year: friendAlbum.original_year ?? friendAlbum.year,
            deezerGenreId: 105,
            genreSlug: 'soul',
            albumFans: 4_300,
            artistFans: 100_000,
            relevance: 0.8,
            hop: 1,
            seedArtistId: 800003,
            reason: {
              seedAlbumTitle: 'Transa',
              seedScore: 9.0,
              viaArtistName: null,
            },
          },
      {
        source: 'graph',
        deezerAlbumId: wildcardAlbum.deezer_id,
        title: wildcardAlbum.title,
        artistName: safeGraphArtistName(wildcardAlbum.artist, 'Aposta'),
        deezerArtistId: 910004,
        coverUrl: wildcardAlbum.cover_url,
        year: wildcardAlbum.original_year ?? wildcardAlbum.year,
        deezerGenreId: 104,
        genreSlug: 'jazz',
        albumFans: 400,
        artistFans: 2_100, // hop-2 least famous -> wildcard "Aposta" at index 3, and rises to #1 in ladob
        relevance: 0.32,
        hop: 2,
        seedArtistId: 800001,
        reason: {
          seedAlbumTitle: 'Clube Da Esquina',
          seedScore: 10,
          viaArtistName: 'Lô Borges',
        },
      },
    ];

    const poolAlbumDeezerIds = syntheticPool.map((c) => c.deezerAlbumId);
    const poolAlbumUuids = [
      famousAlbum.id,
      midAlbum.id,
      shelfAlbum.id,
      friendAlbum.id,
      wildcardAlbum.id,
    ];

    await admin
      .from('discovery_feedback')
      .delete()
      .eq('user_id', theoId)
      .in('deezer_album_id', poolAlbumDeezerIds);

    const { error: upsertErr } = await admin.from('discovery_snapshots').upsert(
      {
        user_id: theoId,
        candidates: syntheticPool as unknown as Json[],
        review_count: theoReviewCount,
        computed_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    expect(upsertErr).toBeNull();

    try {
      await devLoginAs(page, 'Theo');

      // Home Descobrir tab shows "Para você" preview when snapshot exists.
      await page.goto('/?aba=descobrir');
      const homeDiscoverList = page.getByRole('list', { name: 'Para você' });
      await expect(homeDiscoverList).toBeVisible();
      await expect(homeDiscoverList.locator('> li')).toHaveCount(3);

      // Open /descobrir (defaults to Equilibrado)
      await page.goto('/descobrir');
      await expect(page.getByRole('heading', { name: 'Descobrir', exact: true })).toBeVisible();

      const levelNav = page.getByRole('navigation', { name: 'Nível de descoberta' });
      await expect(levelNav.getByRole('link', { name: 'Equilibrado' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      // Deezer fan counts are no longer shown on /descobrir.
      const suggestionsRegion = page.getByRole('region', { name: 'Sugestões de discos' });
      await expect(suggestionsRegion).not.toContainText('fãs no Deezer');

      // Featured album is midAlbum (Blonde 9.5).
      const feature = page.getByTestId('discovery-feature');
      await expect(feature).toBeVisible();
      await expect(feature).toHaveAttribute('data-deezer-album-id', String(midAlbum.deezer_id));
      await expect(feature).toContainText('Porque você deu 9.5 pro Blonde');

      // Equilibrado hides >1.5M artist (famousAlbum).
      await expect(
        suggestionsRegion.locator(`[data-deezer-album-id="${famousAlbum.deezer_id}"]`),
      ).toHaveCount(0);

      // Shelf "Porque você amou Clube Da Esquina" has shelfAlbum & wildcardAlbum.
      const clubeShelfHeading = page.getByRole('heading', {
        name: /Porque você amou Clube Da Esquina/i,
      });
      await expect(clubeShelfHeading).toBeVisible();
      const clubeShelf = suggestionsRegion.locator('section', { has: clubeShelfHeading });
      await expect(
        clubeShelf.locator(`[data-deezer-album-id="${shelfAlbum.deezer_id}"]`),
      ).toBeVisible();
      await expect(
        clubeShelf.locator(`[data-deezer-album-id="${wildcardAlbum.deezer_id}"]`),
      ).toBeVisible();
      await expect(clubeShelf.getByText('Aposta', { exact: true })).toBeVisible();

      // Switch to Conhecido: famousAlbum (> 1.5M) rises to featured.
      await levelNav.getByRole('link', { name: 'Conhecido' }).click();
      await expect(page).toHaveURL(/\/descobrir\?nivel=conhecido$/);
      await expect(levelNav.getByRole('link', { name: 'Conhecido' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(page.getByTestId('discovery-feature')).toHaveAttribute(
        'data-deezer-album-id',
        String(famousAlbum.deezer_id),
      );

      // Switch to Lado B: famousAlbum is hidden and niche wildcardAlbum rises to featured.
      await levelNav.getByRole('link', { name: 'Lado B' }).click();
      await expect(page).toHaveURL(/\/descobrir\?nivel=ladob$/);
      await expect(levelNav.getByRole('link', { name: 'Lado B' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(page.getByTestId('discovery-feature')).toHaveAttribute(
        'data-deezer-album-id',
        String(wildcardAlbum.deezer_id),
      );
      await expect(page.getByTestId('discovery-feature')).toContainText('via Lô Borges');

      // Back to Equilibrado for interactive flows.
      await levelNav.getByRole('link', { name: 'Equilibrado' }).click();
      await expect(page).toHaveURL(/\/descobrir$/);
      await expect(page.getByTestId('discovery-feature')).toHaveAttribute(
        'data-deezer-album-id',
        String(midAlbum.deezer_id),
      );

      // Verify no horizontal overflow across 360, 768, 1280 and 1440px in pt-BR and English
      // before finishing the batch.
      for (const locale of ['pt-BR', 'en'] as const) {
        await page.context().addCookies([
          {
            name: 'NEXT_LOCALE',
            value: locale,
            url: baseURL ?? 'http://127.0.0.1:3100',
          },
        ]);
        for (const width of [360, 768, 1280, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto('/descobrir');
          await expect(
            page.getByRole('heading', {
              level: 1,
              name: locale === 'en' ? 'Discover' : 'Descobrir',
            }),
          ).toBeVisible();
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          );
          expect(overflow, `/descobrir overflow (${locale} ${width}px)`).toBeLessThanOrEqual(1);
        }
      }
      await page.context().addCookies([
        {
          name: 'NEXT_LOCALE',
          value: 'pt-BR',
          url: baseURL ?? 'http://127.0.0.1:3100',
        },
      ]);
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto('/descobrir');

      // 1) Click a shelf item title/cover -> promotes it to feature, focuses title, and moves previous feature to shelves.
      const shelfTarget = clubeShelf.locator(`[data-shelf-focus-id="${shelfAlbum.deezer_id}"]`);
      await shelfTarget.click();
      await expect(page.getByTestId('discovery-feature')).toHaveAttribute(
        'data-deezer-album-id',
        String(shelfAlbum.deezer_id),
      );
      await expect(
        page.getByTestId('discovery-feature').getByRole('link', { name: shelfAlbum.title }),
      ).toBeFocused();
      await expect(
        suggestionsRegion.locator(
          `[data-testid="discovery-item"][data-deezer-album-id="${midAlbum.deezer_id}"]`,
        ),
      ).toBeVisible();

      // 2) Shelf "+" puts friendAlbum in queue, shows notice with Desfazer, and Desfazer removes it from listen_queue.
      const friendPlusBtn = suggestionsRegion.getByRole('button', {
        name: `Pôr na fila: ${friendAlbum.title}`,
      });
      await friendPlusBtn.click();
      await expect(
        suggestionsRegion.locator(`[data-deezer-album-id="${friendAlbum.deezer_id}"]`),
      ).toHaveCount(0);
      await expect(suggestionsRegion.getByRole('status')).toContainText(
        `${friendAlbum.title} entrou na fila`,
      );
      const undoQueueBtn = suggestionsRegion.getByRole('button', { name: 'Desfazer' });
      await expect(undoQueueBtn).toBeVisible();

      const { data: queueAfterAdd } = await admin
        .from('listen_queue')
        .select('album_id')
        .eq('user_id', theoId)
        .eq('album_id', friendAlbum.id)
        .maybeSingle();
      expect(queueAfterAdd?.album_id).toBe(friendAlbum.id);

      await undoQueueBtn.click();
      await expect(
        suggestionsRegion.locator(`[data-deezer-album-id="${friendAlbum.deezer_id}"]`),
      ).toBeVisible();
      const { data: queueAfterUndo } = await admin
        .from('listen_queue')
        .select('album_id')
        .eq('user_id', theoId)
        .eq('album_id', friendAlbum.id)
        .maybeSingle();
      expect(queueAfterUndo).toBeNull();

      // 3) "Já ouvi" on featured records 'known' in discovery_feedback, and "Desfazer" deletes it and restores feature.
      await page.getByTestId('discovery-feature').getByRole('button', { name: 'Já ouvi' }).click();
      await expect(page.getByTestId('discovery-feature')).not.toHaveAttribute(
        'data-deezer-album-id',
        String(shelfAlbum.deezer_id),
      );
      await expect(suggestionsRegion.getByRole('status')).toContainText(
        `${shelfAlbum.title} marcado como já ouvido`,
      );
      const undoKnownBtn = suggestionsRegion.getByRole('button', { name: 'Desfazer' });
      await expect(undoKnownBtn).toBeVisible();

      const { data: fbAfterKnown } = await admin
        .from('discovery_feedback')
        .select('kind')
        .eq('user_id', theoId)
        .eq('deezer_album_id', shelfAlbum.deezer_id)
        .maybeSingle();
      expect(fbAfterKnown?.kind).toBe('known');

      await undoKnownBtn.click();
      await expect(page.getByTestId('discovery-feature')).toHaveAttribute(
        'data-deezer-album-id',
        String(shelfAlbum.deezer_id),
      );
      const { data: fbAfterUndo } = await admin
        .from('discovery_feedback')
        .select('kind')
        .eq('user_id', theoId)
        .eq('deezer_album_id', shelfAlbum.deezer_id)
        .maybeSingle();
      expect(fbAfterUndo).toBeNull();

      // 4) Answer all 4 remaining items in the batch -> batch finished -> "Ver mais sugestões" -> empty state.
      // Queue friendAlbum via "+" so we also verify /fila attribution.
      await suggestionsRegion
        .getByRole('button', { name: `Pôr na fila: ${friendAlbum.title}` })
        .click();
      await expect(suggestionsRegion.getByRole('button', { name: 'Desfazer' })).toBeVisible();

      // Answer the 3 remaining items from featured: Já ouvi, Não é pra mim, Já ouvi.
      await page.getByTestId('discovery-feature').getByRole('button', { name: 'Já ouvi' }).click();
      await expect(suggestionsRegion.getByRole('button', { name: 'Desfazer' })).toBeVisible();

      await page
        .getByTestId('discovery-feature')
        .getByRole('button', { name: 'Não é pra mim' })
        .click();
      await expect(suggestionsRegion.getByRole('button', { name: 'Desfazer' })).toBeVisible();

      await page.getByTestId('discovery-feature').getByRole('button', { name: 'Já ouvi' }).click();

      await expect(page.getByText('Você respondeu todas as sugestões deste lote.')).toBeVisible();
      // Undo remains available on the batch-finished screen.
      await expect(suggestionsRegion.getByRole('button', { name: 'Desfazer' })).toBeVisible();

      const loadMoreBtn = page.getByRole('button', { name: 'Ver mais sugestões' });
      await expect(loadMoreBtn).toBeVisible();
      await loadMoreBtn.click();

      await expect(page.getByText(/Você já viu todas as sugestões deste lote/i)).toBeVisible();

      // Verify friendAlbum landed in /fila (with friend attribution if available).
      await page.goto('/fila');
      await expect(page.getByRole('heading', { name: 'Fila', exact: true })).toBeVisible();
      const queueList = page.getByRole('list', { name: 'Sua fila para ouvir' });
      const queuedRow = queueList.locator('> li').filter({ hasText: friendAlbum.title });
      await expect(queuedRow).toBeVisible();
      if (friendAuthor?.username) {
        await expect(queuedRow.getByRole('button')).toHaveAccessibleName(/indicado por/i);
        await queuedRow.getByRole('button').click();
        await expect(page.locator('dialog[open]')).toContainText(/indicou|Indicado por/);
      }
    } finally {
      await admin
        .from('listen_queue')
        .delete()
        .eq('user_id', theoId)
        .in('album_id', poolAlbumUuids);

      await admin
        .from('discovery_feedback')
        .delete()
        .eq('user_id', theoId)
        .in('deezer_album_id', poolAlbumDeezerIds);

      if (existingSnapshotRes.data) {
        await admin.from('discovery_snapshots').upsert(
          {
            user_id: theoId,
            candidates: existingSnapshotRes.data.candidates,
            review_count: existingSnapshotRes.data.review_count,
            computed_at: existingSnapshotRes.data.computed_at,
          },
          { onConflict: 'user_id' },
        );
      } else {
        await admin.from('discovery_snapshots').delete().eq('user_id', theoId);
      }
    }
  });
});
