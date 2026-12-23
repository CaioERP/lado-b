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

  test('renders suggestions and reasons, reorders and hides >1M artist on ladob, dismisses via Já conheço, and queues via Pôr na fila', async ({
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

    // Load Theo's current reviews, queue, open-round albums (so we avoid blind-hidden reviews for
    // friend attribution), existing snapshot, and catalog albums.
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
          .select('id, deezer_id, title, artist, year, original_year, cover_url')
          .order('created_at', { ascending: true })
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
      (album) => !usedAlbumIds.has(album.id) && album.deezer_id > 0,
    );
    expect(availableCatalogAlbums.length).toBeGreaterThanOrEqual(4);

    // Find a catalog album among Theo's unreviewed albums that another user visibly rated >= 8.0
    // so `listen_queue.recommended_by` passes RLS cleanly.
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
      : availableCatalogAlbums[3]!;
    const otherAlbums = availableCatalogAlbums.filter((a) => a.id !== friendAlbum.id);

    const [famousAlbum, midAlbum, wildcardAlbum] = otherAlbums.slice(0, 3) as [
      (typeof availableCatalogAlbums)[number],
      (typeof availableCatalogAlbums)[number],
      (typeof availableCatalogAlbums)[number],
    ];

    const friendAuthor = validFriendReview?.author ?? null;
    const friendScore = validFriendReview ? Number(validFriendReview.score) : 9.5;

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
        artistFans: 2_800_000, // > 1.5M -> hidden in equilibrado and ladob
        relevance: 1.0,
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
        artistFans: 250_000, // under the 300k Lado B cap
        relevance: 0.9,
        hop: 1,
        seedArtistId: 800002,
        reason: {
          seedAlbumTitle: 'Blonde',
          seedScore: 9.5,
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
            artistFans: 43_000,
            relevance: 0.82,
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
            artistName: friendAlbum.artist,
            deezerArtistId: 910005,
            coverUrl: friendAlbum.cover_url,
            year: friendAlbum.original_year ?? friendAlbum.year,
            deezerGenreId: 105,
            genreSlug: 'soul',
            albumFans: 4_300,
            artistFans: 43_000,
            relevance: 0.82,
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
        artistFans: 2_100, // hop-2 least famous -> wildcard "Aposta" at index 3, and rises in ladob
        relevance: 0.55,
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
    const createdFeedbackDeezerIds = [midAlbum.deezer_id];
    const queuedAlbumUuid = friendAlbum.id;

    // Clear any stale feedback on these test albums first, then insert fresh synthetic snapshot.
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

      // Open /descobrir
      await page.goto('/descobrir');
      await expect(page.getByRole('heading', { name: 'Descobrir', exact: true })).toBeVisible();

      const levelNav = page.getByRole('navigation', { name: 'Nível de descoberta' });
      await expect(levelNav.getByRole('link', { name: 'Equilibrado' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      // Verify cards, reasons, wildcard badge, and fan count formatting.
      const list = page.getByRole('list', { name: 'Discos sugeridos' });
      await expect(list).toBeVisible();
      // Equilibrado hides giants (> 1.5M fans): 3 of the 4 synthetic candidates remain.
      await expect(list.locator('> li')).toHaveCount(3);
      await expect(list.locator(`li[data-deezer-album-id="${famousAlbum.deezer_id}"]`)).toHaveCount(
        0,
      );
      await expect(list).toContainText('Porque você deu 10 pro Clube Da Esquina');
      await expect(list).toContainText('via Lô Borges');
      await expect(list).toContainText('43 mil fãs no Deezer');

      if (friendAuthor) {
        await expect(list).toContainText(`${friendAuthor.display_name} (88% de match) deu `);
      }

      // Switch to Conhecido: famous album (> 1M) is first.
      await levelNav.getByRole('link', { name: 'Conhecido' }).click();
      await expect(page).toHaveURL(/\/descobrir\?nivel=conhecido$/);
      await expect(levelNav.getByRole('link', { name: 'Conhecido' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      const firstConhecidoId = await list
        .locator('> li')
        .first()
        .getAttribute('data-deezer-album-id');
      expect(firstConhecidoId).toBe(String(famousAlbum.deezer_id));
      await expect(list).toContainText('2.8 milhões de fãs no Deezer');
      // With 4 candidates the 4th slot is the hop-2 wildcard.
      await expect(list.getByText('Aposta', { exact: true })).toBeVisible();

      // Switch to Lado B: famous album (> 1M fans) is hidden and list reorders to favor niche.
      await levelNav.getByRole('link', { name: 'Lado B' }).click();
      await expect(page).toHaveURL(/\/descobrir\?nivel=ladob$/);
      await expect(levelNav.getByRole('link', { name: 'Lado B' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(list.locator(`li[data-deezer-album-id="${famousAlbum.deezer_id}"]`)).toHaveCount(
        0,
      );
      const firstLadobId = await list.locator('> li').first().getAttribute('data-deezer-album-id');
      expect(firstLadobId).not.toBe(firstConhecidoId);
      // The 2.1k-fan artist outranks better-known matches once fame weighs this much.
      expect(firstLadobId).toBe(String(wildcardAlbum.deezer_id));

      // "Já conheço" optimistically removes the card and persists across reload.
      const suggestionsRegion = page.getByRole('region', { name: 'Sugestões de discos' });
      const midCard = list.locator(`li[data-deezer-album-id="${midAlbum.deezer_id}"]`);
      await expect(midCard).toBeVisible();
      // The notice is optimistic: wait for the server action's POST before reloading, or the
      // reload can cancel the save.
      const feedbackSaved = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' && response.url().includes('/descobrir'),
      );
      await midCard.getByRole('button', { name: /Já conheço/i }).click();
      await feedbackSaved;
      await expect(midCard).toHaveCount(0);
      await expect(suggestionsRegion.getByRole('status')).toContainText(
        'marcado como já conhecido',
      );

      await page.reload();
      await expect(
        page
          .getByRole('list', { name: 'Discos sugeridos' })
          .locator(`li[data-deezer-album-id="${midAlbum.deezer_id}"]`),
      ).toHaveCount(0);

      // "Pôr na fila" adds the album to /fila (with friend attribution if available).
      const friendCard = page
        .getByRole('list', { name: 'Discos sugeridos' })
        .locator(`li[data-deezer-album-id="${friendAlbum.deezer_id}"]`);
      await expect(friendCard).toBeVisible();
      await friendCard.getByRole('button', { name: /Pôr na fila/i }).click();
      await expect(
        page.getByRole('region', { name: 'Sugestões de discos' }).getByRole('status'),
      ).toContainText('adicionado à sua fila');

      await page.goto('/fila');
      await expect(page.getByRole('heading', { name: 'Fila', exact: true })).toBeVisible();
      const queueList = page.getByRole('list', { name: 'Sua fila para ouvir' });
      const queuedRow = queueList.locator('> li').filter({ hasText: friendAlbum.title });
      await expect(queuedRow).toBeVisible();
      if (friendAuthor?.username) {
        // The recommender shows up in the cover's accessible name and in the panel.
        await expect(queuedRow.getByRole('button')).toHaveAccessibleName(/indicado por/i);
        await queuedRow.getByRole('button').click();
        await expect(page.locator('dialog[open]')).toContainText(/indicou|Indicado por/);
      }
    } finally {
      // Clean up every row created by this test so seeded demo data stays untouched.
      await admin
        .from('listen_queue')
        .delete()
        .eq('user_id', theoId)
        .eq('album_id', queuedAlbumUuid);

      await admin
        .from('discovery_feedback')
        .delete()
        .eq('user_id', theoId)
        .in('deezer_album_id', createdFeedbackDeezerIds);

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
