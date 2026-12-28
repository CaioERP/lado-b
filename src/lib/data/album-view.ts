import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { after } from 'next/server';
import { cache } from 'react';
import { fetchDeezerAlbumSummary, fetchDeezerAlbumWithTracks } from '@/lib/catalog/deezer';
import { backfillAlbumDeezerArtistIds, getAlbumPageData, type AlbumRow } from '@/lib/data/albums';
import { getViewerGroupsForAlbum } from '@/lib/data/groups';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getOpenRoundsForAlbum } from '@/lib/data/rounds';
import { getGroupReviewsSocial, type ReviewSocialData } from '@/lib/data/social';
import {
  buildAlbumView,
  resolveAlbumComparison,
  resolveTrackHighlight,
  type AlbumView,
} from '@/lib/domain/album-view';
import type { Locale } from '@/lib/i18n/config';
import { createCatalogAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/database.types';

function scheduleAfter(task: () => Promise<void>): void {
  const safeTask = () => task().catch(() => undefined);
  try {
    after(safeTask);
  } catch {
    void safeTask();
  }
}

/**
 * Reads `artistDeezerId` from Deezer when missing on the album row, scheduling the DB
 * backfill via `after()` without ever awaiting the write during render.
 */
export async function resolveAlbumArtistDeezerId(
  album: Pick<AlbumRow, 'id' | 'deezer_id' | 'deezer_artist_id'>,
): Promise<number | null> {
  if (album.deezer_artist_id !== null) {
    return album.deezer_artist_id;
  }
  if (album.deezer_id <= 0) {
    return null;
  }

  try {
    const summaryRes = await fetchDeezerAlbumSummary(album.deezer_id);
    if (!summaryRes.ok || !summaryRes.data.artistDeezerId) {
      return null;
    }

    const resolvedArtistId = summaryRes.data.artistDeezerId;
    scheduleAfter(() =>
      backfillAlbumDeezerArtistIds([{ albumId: album.id, deezerArtistId: resolvedArtistId }]),
    );
    return resolvedArtistId;
  } catch {
    return null;
  }
}

/**
 * Schedules a best-effort `tracks.deezer_id` backfill via `after()` using the catalog admin
 * client (only updates when `deezer_id` is still null).
 *
 * The Deezer track id comes from the URL (`?faixa=`), so anyone could forge it: the write
 * only happens after Deezer confirms that track belongs to this album.
 */
export function scheduleTrackDeezerIdBackfill(backfill: {
  trackId: string;
  deezerTrackId: number;
  albumDeezerId: number;
}): void {
  scheduleAfter(async () => {
    if (backfill.albumDeezerId <= 0) {
      return;
    }
    const deezerAlbum = await fetchDeezerAlbumWithTracks(backfill.albumDeezerId);
    if (
      !deezerAlbum.ok ||
      !deezerAlbum.data.tracks.some((track) => track.deezerId === backfill.deezerTrackId)
    ) {
      return;
    }
    const admin = createCatalogAdminClient();
    if (!admin) {
      return;
    }
    await admin
      .from('tracks')
      .update({ deezer_id: backfill.deezerTrackId })
      .eq('id', backfill.trackId)
      .is('deezer_id', null);
  });
}

const loadAlbumView = cache(
  async (
    supabase: SupabaseClient<Database>,
    albumId: string,
    viewerId: string,
    locale: Locale,
    grupo: string,
    faixa: string,
    t: string,
    d: string,
  ): Promise<AlbumView | null> => {
    const [pageData, viewerGroups, openRounds] = await Promise.all([
      getAlbumPageData(supabase, albumId, viewerId),
      getViewerGroupsForAlbum(supabase, viewerId, albumId),
      getOpenRoundsForAlbum(supabase, albumId),
    ]);

    if (!pageData) {
      return null;
    }

    const comparison = resolveAlbumComparison({
      pageData,
      viewerGroups,
      openRounds,
      requestedGroupId: grupo,
      locale,
    });

    const allVisibleReviews = pageData.viewerReview
      ? [pageData.viewerReview, ...pageData.otherReviews]
      : pageData.otherReviews;

    const shouldLoadGroupSocial =
      comparison.showGroupSection &&
      comparison.selectedGroup !== null &&
      comparison.groupComparison !== null &&
      comparison.groupComparison.ratings.length > 0;

    const [groupSocialByReviewId, resolvedMentions, artistDeezerId] = await Promise.all([
      shouldLoadGroupSocial
        ? getGroupReviewsSocial(
            supabase,
            comparison.selectedGroup!.id,
            comparison.groupComparison!.ratings.map((item) => item.reviewId),
            viewerId,
          )
        : Promise.resolve<Record<string, ReviewSocialData>>({}),
      resolveReviewMentionsForBodies(
        supabase,
        allVisibleReviews.map((rev) => rev.body),
      ),
      resolveAlbumArtistDeezerId(pageData.album),
    ]);

    const highlight = resolveTrackHighlight(pageData.tracks, { faixa, t, d });
    if (highlight.deezerIdBackfill) {
      scheduleTrackDeezerIdBackfill({
        ...highlight.deezerIdBackfill,
        albumDeezerId: pageData.album.deezer_id,
      });
    }

    return buildAlbumView({
      pageData,
      viewerGroups,
      openRounds,
      comparison,
      highlight,
      extras: {
        groupSocialByReviewId,
        resolvedMentions,
        artistDeezerId,
      },
      viewerId,
      locale,
    });
  },
);

export const getAlbumView = (
  supabase: SupabaseClient<Database>,
  albumId: string,
  viewerId: string,
  locale: Locale,
  query: { grupo: string; faixa: string; t: string; d: string },
): Promise<AlbumView | null> =>
  loadAlbumView(supabase, albumId, viewerId, locale, query.grupo, query.faixa, query.t, query.d);
