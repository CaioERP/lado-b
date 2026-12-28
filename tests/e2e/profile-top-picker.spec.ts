import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { expect, test, type Page } from '@playwright/test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { formatTrackDisplayTitle } from '../../src/lib/domain/track-rating';
import type { Database } from '../../src/lib/supabase/database.types';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_SERVICE_ROLE_KEY === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Missing Supabase admin env vars for profile-top-picker e2e setup.');
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function devLoginAs(page: Page, displayName: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(displayName, 'i') }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
}

test.describe.serial('Profile Top picker modals', () => {
  test('Rafa picks an album for an empty Top 4 slot via the album picker modal', async ({
    page,
  }) => {
    // Rafa, not Nina: m8g-top-albums rewrites and restores Nina's Top albums in parallel.
    test.setTimeout(120_000);
    const admin = createServiceClient();

    const { data: rafa } = await admin
      .from('profiles')
      .select('id, top_albums_mode, top_albums_size')
      .eq('username', 'rafa')
      .single();
    expect(rafa).toBeTruthy();
    const rafaId = rafa!.id;

    const { data: originalPins } = await admin
      .from('profile_top_albums')
      .select('position, album_id')
      .eq('user_id', rafaId);

    const { data: reviewed } = await admin
      .from('reviews')
      .select('album_id, score, created_at, album:albums!reviews_album_id_fkey(id, title)')
      .eq('user_id', rafaId)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false });

    const reviewedAlbums = (reviewed ?? []).filter((row) => row.album !== null);
    expect(reviewedAlbums.length).toBeGreaterThanOrEqual(4);

    const pinnedIds = reviewedAlbums.slice(0, 3).map((row) => row.album_id);
    const unpinnedRowData = reviewedAlbums[3]!;
    const unpinnedAlbumId = unpinnedRowData.album_id;
    const unpinnedAlbumTitle = unpinnedRowData.album!.title;

    try {
      await admin.from('profile_top_albums').delete().eq('user_id', rafaId);
      await admin.from('profile_top_albums').insert(
        pinnedIds.map((albumId, index) => ({
          user_id: rafaId,
          album_id: albumId,
          position: index + 1,
        })),
      );
      await admin
        .from('profiles')
        .update({ top_albums_mode: 'manual', top_albums_size: 4 })
        .eq('id', rafaId);

      await devLoginAs(page, 'Rafa');
      await page.goto('/u/rafa');

      const top4List = page.getByRole('list', { name: 'Top 4 discos' });
      await expect(top4List).toBeVisible();

      const emptySlot = top4List.getByTestId('top4-empty-slot');
      await expect(emptySlot).toBeVisible();
      await emptySlot.getByRole('button', { name: 'Escolher 4º disco' }).click();

      const modal = page.getByTestId('top-album-picker-modal');
      await expect(modal).toBeVisible();
      const searchInput = modal.getByTestId('top-picker-search');
      await expect(searchInput).toBeVisible();

      // An already-pinned album row is disabled and marked "No Top".
      const alreadyPinnedItem = modal.getByTestId(`top-picker-item-${pinnedIds[0]}`);
      await expect(alreadyPinnedItem).toBeVisible();
      await expect(alreadyPinnedItem).toBeDisabled();
      await expect(alreadyPinnedItem).toContainText('No Top');

      // Non-matching query shows empty-search message and link to /buscar?q=...
      const missingQuery = 'zzz-inexistente-999';
      await searchInput.fill(missingQuery);
      await expect(
        modal.getByText(`Nenhum disco avaliado encontrado para “${missingQuery}”.`),
      ).toBeVisible();
      const rateFirstLink = modal.getByRole('link', { name: 'Avalie primeiro' });
      await expect(rateFirstLink).toBeVisible();
      await expect(rateFirstLink).toHaveAttribute('href', `/buscar?q=${missingQuery}`);

      // Filter by the unpinned reviewed album's title, click it, and verify Top 4 updates.
      await searchInput.fill(unpinnedAlbumTitle);
      const unpinnedItem = modal.getByTestId(`top-picker-item-${unpinnedAlbumId}`);
      await expect(unpinnedItem).toBeVisible();
      await expect(unpinnedItem).toBeEnabled();
      await unpinnedItem.click();

      await expect(modal).toBeHidden();
      await expect(top4List.getByTestId('top4-empty-slot')).toHaveCount(0);
      await expect(top4List.getByRole('listitem')).toHaveCount(4);
      await expect(top4List.locator(`a[href="/album/${unpinnedAlbumId}"]`)).toBeVisible();
    } finally {
      await admin.from('profile_top_albums').delete().eq('user_id', rafaId);
      if (originalPins && originalPins.length > 0) {
        await admin
          .from('profile_top_albums')
          .insert(originalPins.map((pin) => ({ ...pin, user_id: rafaId })));
      }
      await admin
        .from('profiles')
        .update({
          top_albums_mode: rafa!.top_albums_mode,
          top_albums_size: rafa!.top_albums_size,
        })
        .eq('id', rafaId);
    }
  });

  test('Nina picks two songs for her manual Top 5 via the track picker modal', async ({ page }) => {
    test.setTimeout(120_000);
    const admin = createServiceClient();

    const { data: nina } = await admin
      .from('profiles')
      .select('id, top_tracks_mode')
      .eq('username', 'nina')
      .single();
    expect(nina).toBeTruthy();
    const ninaId = nina!.id;

    const { data: originalTopTracks } = await admin
      .from('profile_top_tracks')
      .select('position, track_id, album_id')
      .eq('user_id', ninaId);

    const { data: existingRatings } = await admin
      .from('track_ratings')
      .select(
        'track_id, album_id, score, track:tracks!track_ratings_track_same_album_fkey(id, title)',
      )
      .eq('user_id', ninaId)
      .order('score', { ascending: false })
      .order('created_at', { ascending: false })
      .order('track_id', { ascending: true });

    const ratedTracks: Array<{ trackId: string; title: string }> = (existingRatings ?? [])
      .filter((row) => row.track !== null)
      .map((row) => ({
        trackId: row.track_id,
        title: formatTrackDisplayTitle(row.track!.title),
      }));

    const insertedTrackIds: string[] = [];

    try {
      if (ratedTracks.length < 2) {
        const needed = 2 - ratedTracks.length;
        const existingSet = new Set(ratedTracks.map((t) => t.trackId));
        const { data: candidateTracks } = await admin
          .from('tracks')
          .select('id, album_id, title')
          .limit(50);

        const toInsert = (candidateTracks ?? [])
          .filter((track) => !existingSet.has(track.id))
          .slice(0, needed);
        expect(toInsert.length).toBe(needed);

        const { error: insertRatingError } = await admin.from('track_ratings').insert(
          toInsert.map((track) => ({
            user_id: ninaId,
            track_id: track.id,
            album_id: track.album_id,
            score: 9,
          })),
        );
        expect(insertRatingError).toBeNull();

        for (const track of toInsert) {
          insertedTrackIds.push(track.id);
          ratedTracks.push({
            trackId: track.id,
            title: formatTrackDisplayTitle(track.title),
          });
        }
      }

      const [track1, track2] = ratedTracks;
      expect(track1).toBeTruthy();
      expect(track2).toBeTruthy();

      await admin.from('profile_top_tracks').delete().eq('user_id', ninaId);
      await admin.from('profiles').update({ top_tracks_mode: 'manual' }).eq('id', ninaId);

      await devLoginAs(page, 'Nina');
      await page.goto('/u/nina');

      // Empty manual state shows "Adicionar música" button.
      const addButton = page.getByTestId('top-tracks-add-button');
      await expect(addButton).toBeVisible();
      await expect(addButton).toContainText('Adicionar música');
      await addButton.click();

      const modal = page.getByTestId('top-track-picker-modal');
      await expect(modal).toBeVisible();
      const searchInput = modal.getByTestId('top-picker-search');
      await expect(searchInput).toBeVisible();

      // Non-matching query shows empty-search message and link to /buscar?tipo=musicas&q=...
      const missingQuery = 'zzz-inexistente-999';
      await searchInput.fill(missingQuery);
      await expect(
        modal.getByText(`Nenhuma música avaliada encontrada para “${missingQuery}”.`),
      ).toBeVisible();
      const rateFirstLink = modal.getByRole('link', { name: 'Avalie primeiro' });
      await expect(rateFirstLink).toBeVisible();
      await expect(rateFirstLink).toHaveAttribute('href', `/buscar?tipo=musicas&q=${missingQuery}`);

      // Filter and pick track 1 -> modal closes, Top 5 lists track 1, and add button stays visible.
      await searchInput.fill(track1!.title);
      const track1Item = modal.getByTestId(`top-picker-item-${track1!.trackId}`);
      await expect(track1Item).toBeVisible();
      await expect(track1Item).toBeEnabled();
      await track1Item.click();

      await expect(modal).toBeHidden();
      const tracksList = page.getByRole('list', { name: 'Top 5 músicas' });
      await expect(tracksList).toBeVisible();
      await expect(tracksList.locator('li[data-track-id]')).toHaveCount(1);
      await expect(tracksList.locator(`li[data-track-id="${track1!.trackId}"]`)).toBeVisible();
      await expect(page.getByTestId('top-tracks-add-button')).toBeVisible();

      // Reopen modal -> track 1 is disabled and marked "No Top"; pick track 2.
      await page.getByTestId('top-tracks-add-button').click();
      await expect(modal).toBeVisible();
      const searchInputSecond = modal.getByTestId('top-picker-search');
      await searchInputSecond.fill(track1!.title);
      const track1PinnedItem = modal.getByTestId(`top-picker-item-${track1!.trackId}`);
      await expect(track1PinnedItem).toBeVisible();
      await expect(track1PinnedItem).toBeDisabled();
      await expect(track1PinnedItem).toContainText('No Top');

      await searchInputSecond.fill(track2!.title);
      const track2Item = modal.getByTestId(`top-picker-item-${track2!.trackId}`);
      await expect(track2Item).toBeVisible();
      await expect(track2Item).toBeEnabled();
      await track2Item.click();

      await expect(modal).toBeHidden();
      await expect(tracksList.locator('li[data-track-id]')).toHaveCount(2);
      await expect(tracksList.locator(`li[data-track-id="${track1!.trackId}"]`)).toBeVisible();
      await expect(tracksList.locator(`li[data-track-id="${track2!.trackId}"]`)).toBeVisible();
    } finally {
      await admin.from('profile_top_tracks').delete().eq('user_id', ninaId);
      if (originalTopTracks && originalTopTracks.length > 0) {
        await admin
          .from('profile_top_tracks')
          .insert(originalTopTracks.map((pin) => ({ ...pin, user_id: ninaId })));
      }
      if (insertedTrackIds.length > 0) {
        await admin
          .from('track_ratings')
          .delete()
          .eq('user_id', ninaId)
          .in('track_id', insertedTrackIds);
      }
      await admin
        .from('profiles')
        .update({ top_tracks_mode: nina!.top_tracks_mode })
        .eq('id', ninaId);
    }
  });
});
