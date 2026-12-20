import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  DEFAULT_TOP_ALBUMS_SIZE,
  selectAutoTopAlbums,
  type AutoTopAlbumCandidate,
  type ProfileTopAlbumDisplayItem,
  type TopAlbumsSize,
} from '@/lib/domain/top-albums';
import { getSessionIdentity, type SessionUser } from '@/lib/supabase/server';
import type { Database, Tables } from '@/lib/supabase/database.types';

export type ProfileRow = Tables<'profiles'>;

/** Every `profiles` column (kept in one place so `ProfileRow` and the selects never drift). */
const PROFILE_COLUMNS =
  'id, username, display_name, bio, avatar_url, avatar_color, is_public, locale, top_albums_mode, top_albums_size, top_tracks_mode, banner_mode, banner_color, banner_pattern, banner_album_id, banner_photo_path, pinned_review_id, now_playing_album_id, now_playing_set_at, section_order, hidden_sections, created_at, updated_at';

export interface ProfileSummary {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  avatar_color: string;
}

export interface CurrentSessionContext {
  supabase: SupabaseClient<Database>;
  user: SessionUser;
  profile: ProfileRow | null;
}

/**
 * Signed-in user plus their profile row. Memoized per request (layout and page share it); the
 * identity check is local JWT verification (see getSessionIdentity).
 */
export const getCurrentSession = cache(async (): Promise<CurrentSessionContext | null> => {
  const identity = await getSessionIdentity();
  if (!identity) {
    return null;
  }

  const { supabase, user } = identity;

  let profile: ProfileRow | null = null;
  try {
    const { data } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', user.id)
      .maybeSingle();
    profile = data;
  } catch {
    profile = null;
  }

  return { supabase, user, profile };
});

export async function getProfileByUsername(
  supabase: SupabaseClient<Database>,
  rawUsername: string,
): Promise<ProfileRow | null> {
  const cleaned = rawUsername.trim().toLowerCase();
  if (!cleaned) {
    return null;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', cleaned)
    .maybeSingle();

  if (error || !data || !data.username) {
    return null;
  }

  return data;
}

export async function getProfileFollowCounts(
  supabase: SupabaseClient<Database>,
  profileId: string,
): Promise<{ followersCount: number; followingCount: number }> {
  const { data } = await supabase
    .from('profile_follow_counts')
    .select('followers_count, following_count')
    .eq('profile_id', profileId)
    .maybeSingle();

  return {
    followersCount: data?.followers_count ?? 0,
    followingCount: data?.following_count ?? 0,
  };
}

export async function isFollowingUser(
  supabase: SupabaseClient<Database>,
  followerId: string,
  followeeId: string,
): Promise<boolean> {
  if (followerId === followeeId) {
    return false;
  }

  const { data } = await supabase
    .from('follows')
    .select('followee_id')
    .eq('follower_id', followerId)
    .eq('followee_id', followeeId)
    .maybeSingle();

  return Boolean(data);
}

export async function getFollowingIdSet(
  supabase: SupabaseClient<Database>,
  viewerId: string,
  candidateIds: readonly string[],
): Promise<Set<string>> {
  if (candidateIds.length === 0) {
    return new Set();
  }

  const { data } = await supabase
    .from('follows')
    .select('followee_id')
    .eq('follower_id', viewerId)
    .in('followee_id', [...candidateIds]);

  return new Set((data ?? []).map((row) => row.followee_id));
}

export async function getFollowersOfProfile(
  supabase: SupabaseClient<Database>,
  profileId: string,
): Promise<ProfileSummary[]> {
  const { data } = await supabase
    .from('follows')
    .select(
      'created_at, follower:profiles!follows_follower_id_fkey(id, username, display_name, bio, avatar_url, avatar_color)',
    )
    .eq('followee_id', profileId)
    .order('created_at', { ascending: false });

  if (!data) {
    return [];
  }

  const people: ProfileSummary[] = [];
  for (const row of data) {
    const person = row.follower;
    if (person && person.username) {
      people.push({
        id: person.id,
        username: person.username,
        display_name: person.display_name,
        bio: person.bio,
        avatar_url: person.avatar_url,
        avatar_color: person.avatar_color,
      });
    }
  }

  return people;
}

export async function getFollowingOfProfile(
  supabase: SupabaseClient<Database>,
  profileId: string,
): Promise<ProfileSummary[]> {
  const { data } = await supabase
    .from('follows')
    .select(
      'created_at, followee:profiles!follows_followee_id_fkey(id, username, display_name, bio, avatar_url, avatar_color)',
    )
    .eq('follower_id', profileId)
    .order('created_at', { ascending: false });

  if (!data) {
    return [];
  }

  const people: ProfileSummary[] = [];
  for (const row of data) {
    const person = row.followee;
    if (person && person.username) {
      people.push({
        id: person.id,
        username: person.username,
        display_name: person.display_name,
        bio: person.bio,
        avatar_url: person.avatar_url,
        avatar_color: person.avatar_color,
      });
    }
  }

  return people;
}

export function resolveFallbackDisplayName(user: SessionUser, profile: ProfileRow | null): string {
  const profileName = profile?.display_name?.trim();
  if (profileName) {
    return profileName;
  }

  const metaFullName =
    typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '';
  if (metaFullName) {
    return metaFullName;
  }

  const metaName =
    typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : '';
  if (metaName) {
    return metaName;
  }

  const emailPrefix = user.email?.split('@')[0]?.trim();
  if (emailPrefix) {
    return emailPrefix;
  }

  return 'amigo';
}

/**
 * Computes the automatic Top albums ("Top 4 / 8 / 10") at read time from reviews visible to the
 * current reader's Supabase RLS client, so blind-round and visitor visibility rules apply
 * automatically without storing derived state.
 */
export async function getProfileAutoTopAlbums(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit: TopAlbumsSize = DEFAULT_TOP_ALBUMS_SIZE,
): Promise<ProfileTopAlbumDisplayItem[]> {
  const { data, error } = await supabase
    .from('reviews')
    .select(
      'album_id, score, created_at, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year, cover_url)',
    )
    .eq('user_id', userId)
    .order('score', { ascending: false })
    .order('created_at', { ascending: false })
    .order('album_id', { ascending: true })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  const candidates: AutoTopAlbumCandidate[] = [];
  for (const row of data) {
    if (!row.album) {
      continue;
    }

    candidates.push({
      albumId: row.album.id,
      title: row.album.title,
      artist: row.album.artist,
      year: resolveAlbumYear(row.album),
      coverUrl: row.album.cover_url,
      score: Number(row.score),
      createdAt: row.created_at,
    });
  }

  return selectAutoTopAlbums(candidates, limit);
}

export async function getProfileManualTopAlbumsCount(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('profile_top_albums')
    .select('album_id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error || typeof count !== 'number') {
    return 0;
  }

  return count;
}
