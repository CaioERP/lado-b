import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import {
  getMatchSummary,
  getUserGenreProfile,
  type GenreProfileItem,
  type MatchSummary,
} from '@/lib/data/match';
import {
  getProfileAutoTopAlbums,
  getProfileByUsername,
  getProfileFollowCounts,
  isFollowingUser,
  type ProfileRow,
} from '@/lib/data/profiles';
import {
  getProfileReviewStats,
  getProfileTopAlbums,
  type ProfileReviewStatsData,
} from '@/lib/data/reviews';
import { getProfileAutoTopTracks, getProfileManualTopTracks } from '@/lib/data/top-tracks';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  isNowPlayingActive,
  planSections,
  resolveBanner,
  resolveSectionContent,
  type PlannedSection,
  type ResolvedBanner,
} from '@/lib/domain/profile-appearance';
import {
  resolveTopAlbumsMode,
  resolveTopAlbumsSize,
  type ProfileTopAlbumDisplayItem,
  type TopAlbumsMode,
  type TopAlbumsSize,
} from '@/lib/domain/top-albums';
import {
  resolveTopTracksMode,
  type ProfileTopTrackItem,
  type TopTracksMode,
} from '@/lib/domain/top-tracks';
import type { Database } from '@/lib/supabase/database.types';

export const getCachedProfileByUsername = cache(
  (supabase: SupabaseClient<Database>, username: string) =>
    getProfileByUsername(supabase, username),
);

export interface ProfilePinnedReview {
  id: string;
  score: number;
  body: string | null;
  createdAt: string;
  album: {
    id: string;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
  };
}

export interface ProfileNowPlaying {
  albumId: string;
  title: string;
  artist: string;
  coverUrl: string | null;
}

export interface ProfilePageCore {
  profile: ProfileRow & { username: string };
  isOwnProfile: boolean;
  isVisitor: boolean;
  followersCount: number;
  followingCount: number;
  following: boolean;
  reviewStats: ProfileReviewStatsData;
  topAlbums: ProfileTopAlbumDisplayItem[];
  topAlbumsMode: TopAlbumsMode;
  topAlbumsSize: TopAlbumsSize;
  topTracks: ProfileTopTrackItem[];
  topTracksMode: TopTracksMode;
  matchSummary: MatchSummary | null;
  genreProfile: GenreProfileItem[];
  /** Read through the viewer's RLS client: null when it does not exist or the viewer cannot read it. */
  pinnedReview: ProfilePinnedReview | null;
  nowPlaying: ProfileNowPlaying | null;
  banner: ResolvedBanner;
  /** Sections to render, in the owner's order, with hidden and empty ones already dropped. */
  sections: PlannedSection[];
}

async function loadPinnedReview(
  supabase: SupabaseClient<Database>,
  profile: ProfileRow,
): Promise<ProfilePinnedReview | null> {
  if (!profile.pinned_review_id) {
    return null;
  }

  // The viewer's own client: `reviews` RLS (review_visible_to) hides blind-round reviews from
  // anyone who is not allowed to read them, so a pinned review never leaks through the profile.
  const { data, error } = await supabase
    .from('reviews')
    .select(
      'id, score, body, created_at, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url)',
    )
    .eq('id', profile.pinned_review_id)
    .eq('user_id', profile.id)
    .maybeSingle();

  if (error || !data || !data.album) {
    return null;
  }

  return {
    id: data.id,
    score: Number(data.score),
    body: data.body,
    createdAt: data.created_at,
    album: {
      id: data.album.id,
      title: data.album.title,
      artist: data.album.artist,
      year: resolveAlbumYear(data.album),
      coverUrl: data.album.cover_url,
    },
  };
}

async function loadNowPlaying(
  supabase: SupabaseClient<Database>,
  profile: ProfileRow,
  now: Date,
): Promise<ProfileNowPlaying | null> {
  if (!profile.now_playing_album_id || !isNowPlayingActive(profile.now_playing_set_at, now)) {
    return null;
  }

  const { data, error } = await supabase
    .from('albums')
    .select('id, title, artist, cover_url')
    .eq('id', profile.now_playing_album_id)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return { albumId: data.id, title: data.title, artist: data.artist, coverUrl: data.cover_url };
}

/**
 * The banner album's cover, but only when the viewer can read the owner's review of that album:
 * a blind-round review stays hidden, so its cover falls back to the color banner instead.
 */
async function loadBannerAlbumCover(
  supabase: SupabaseClient<Database>,
  profile: ProfileRow,
): Promise<string | null> {
  if (profile.banner_mode !== 'capa' || !profile.banner_album_id) {
    return null;
  }

  const { data } = await supabase
    .from('reviews')
    .select('album:albums!reviews_album_id_fkey(cover_url)')
    .eq('user_id', profile.id)
    .eq('album_id', profile.banner_album_id)
    .maybeSingle();

  return data?.album?.cover_url?.trim() || null;
}

/**
 * Everything the profile needs apart from the paged reviews list. Memoized per request so
 * `u/[username]/page.tsx` and `@rail/u/[username]/page.tsx` share one load (same viewer client).
 */
export const getProfilePageCore = cache(
  async (
    supabase: SupabaseClient<Database>,
    username: string,
    viewerId: string | null,
  ): Promise<ProfilePageCore | null> => {
    const found = await getCachedProfileByUsername(supabase, username);
    if (!found || !found.username) {
      return null;
    }
    const profile = { ...found, username: found.username };

    const now = new Date();
    const isVisitor = viewerId === null;
    const isOwnProfile = viewerId !== null && profile.id === viewerId;
    const topAlbumsMode = resolveTopAlbumsMode(profile.top_albums_mode);
    const topAlbumsSize = resolveTopAlbumsSize(profile.top_albums_size);
    const topTracksMode = resolveTopTracksMode(profile.top_tracks_mode);

    const [
      counts,
      following,
      reviewStats,
      topAlbums,
      topTracks,
      matchSummary,
      genreProfile,
      pinnedReview,
      nowPlaying,
      bannerCoverUrl,
    ] = await Promise.all([
      getProfileFollowCounts(supabase, profile.id),
      isOwnProfile || viewerId === null
        ? Promise.resolve(false)
        : isFollowingUser(supabase, viewerId, profile.id),
      getProfileReviewStats(supabase, profile.id),
      topAlbumsMode === 'auto'
        ? getProfileAutoTopAlbums(supabase, profile.id, topAlbumsSize)
        : getProfileTopAlbums(supabase, profile.id),
      topTracksMode === 'auto'
        ? getProfileAutoTopTracks(supabase, profile.id)
        : getProfileManualTopTracks(supabase, profile.id),
      isOwnProfile || viewerId === null
        ? Promise.resolve(null)
        : getMatchSummary(supabase, viewerId, profile.id),
      isOwnProfile ? getUserGenreProfile(supabase, profile.id) : Promise.resolve([]),
      loadPinnedReview(supabase, profile),
      loadNowPlaying(supabase, profile, now),
      loadBannerAlbumCover(supabase, profile),
    ]);

    const photoUrl = profile.banner_photo_path
      ? supabase.storage.from('avatars').getPublicUrl(profile.banner_photo_path).data.publicUrl
      : null;

    const banner = resolveBanner({
      mode: profile.banner_mode,
      color: profile.banner_color,
      pattern: profile.banner_pattern,
      avatarColor: profile.avatar_color,
      seed: profile.display_name,
      albumCoverUrl: bannerCoverUrl,
      photoUrl,
    });

    const topAlbumsShown =
      topAlbumsMode === 'auto'
        ? Math.min(topAlbums.length, topAlbumsSize)
        : topAlbums.filter((item) => item.position <= topAlbumsSize).length;

    const sections = planSections({
      order: profile.section_order,
      hidden: profile.hidden_sections,
      isOwner: isOwnProfile,
      hasContent: resolveSectionContent({
        isOwner: isOwnProfile,
        reviewCount: reviewStats.reviewCount,
        hasPinnedReview: pinnedReview !== null,
        topAlbumsShown,
        topAlbumsManual: topAlbumsMode === 'manual',
        topTracksCount: topTracks.length,
      }),
    });

    return {
      profile,
      isOwnProfile,
      isVisitor,
      followersCount: counts.followersCount,
      followingCount: counts.followingCount,
      following,
      reviewStats,
      topAlbums,
      topAlbumsMode,
      topAlbumsSize,
      topTracks,
      topTracksMode,
      matchSummary,
      genreProfile,
      pinnedReview,
      nowPlaying,
      banner,
      sections,
    };
  },
);
