import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { getRoundSheetTracks } from '@/lib/data/albums';
import { resolveReviewMentionsForBodies } from '@/lib/data/mentions';
import { getRoundPageData, type RoundPageData } from '@/lib/data/rounds';
import { getGroupReviewsSocial, getRoundPolemica } from '@/lib/data/social';
import {
  buildRoundRailView,
  buildRoundView,
  EMPTY_ROUND_VIEW_EXTRAS,
  type RoundRailView,
  type RoundView,
  type RoundViewExtras,
} from '@/lib/domain/round-view';
import type { Locale } from '@/lib/i18n/config';
import type { Database } from '@/lib/supabase/database.types';

interface LoadedRoundViewParts {
  data: RoundPageData;
  extras: RoundViewExtras;
}

const loadRoundViewParts = cache(
  async (
    supabase: SupabaseClient<Database>,
    groupId: string,
    roundNumber: number,
    viewerId: string,
  ): Promise<LoadedRoundViewParts | null> => {
    const data = await getRoundPageData(supabase, groupId, roundNumber, viewerId);
    if (!data) {
      return null;
    }

    const { group, round, status, comparison } = data;
    const canLoadSocial =
      status.canSeeScores && comparison !== null && comparison.ratings.length > 0;

    if (canLoadSocial) {
      const [socialByReviewId, roundPolemica, resolvedMentions] = await Promise.all([
        getGroupReviewsSocial(
          supabase,
          group.id,
          comparison.ratings.map((item) => item.reviewId),
          viewerId,
        ),
        round.state === 'closed' ? getRoundPolemica(supabase, round.id) : Promise.resolve(null),
        resolveReviewMentionsForBodies(
          supabase,
          comparison.ratings.map((item) => item.body),
        ),
      ]);

      return {
        data,
        extras: {
          socialByReviewId,
          roundPolemica,
          resolvedMentions,
          sheetTracks: null,
        },
      };
    }

    if (!status.canSeeScores && round.album) {
      const sheetTracks = await getRoundSheetTracks(supabase, round.album.id, viewerId);
      return {
        data,
        extras: {
          ...EMPTY_ROUND_VIEW_EXTRAS,
          sheetTracks,
        },
      };
    }

    return {
      data,
      extras: EMPTY_ROUND_VIEW_EXTRAS,
    };
  },
);

/**
 * Loads and assembles the complete RoundView for the page.
 * Data loading (`loadRoundViewParts`) is request-memoized via React `cache()` independently of
 * `locale` and `ratingSheetRequested`. The right rail uses `getRoundRailView`, which shares only the
 * memoized `getRoundPageData` call, so a failure in the page extras cannot take the rail down.
 */
export async function getRoundView(
  supabase: SupabaseClient<Database>,
  groupId: string,
  roundNumber: number,
  viewerId: string,
  locale: Locale,
  ratingSheetRequested: boolean,
): Promise<RoundView | null> {
  const parts = await loadRoundViewParts(supabase, groupId, roundNumber, viewerId);
  if (!parts) {
    return null;
  }

  return buildRoundView({
    data: parts.data,
    viewerId,
    locale,
    extras: parts.extras,
    ratingSheetRequested,
  });
}

/**
 * Loads and assembles only the right rail for the round page using `getRoundPageData` alone,
 * so rail rendering never depends on social, polemica, mention, or sheet-track queries.
 */
export async function getRoundRailView(
  supabase: SupabaseClient<Database>,
  groupId: string,
  roundNumber: number,
  viewerId: string,
  locale: Locale,
): Promise<RoundRailView | null> {
  const data = await getRoundPageData(supabase, groupId, roundNumber, viewerId);
  if (!data) {
    return null;
  }

  return buildRoundRailView({ data, viewerId, locale });
}
