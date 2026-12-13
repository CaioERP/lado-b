import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { getSessionIdentity, type SessionUser } from '@/lib/supabase/server';
import type { Database, Tables } from '@/lib/supabase/database.types';

export type ProfileRow = Tables<'profiles'>;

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
      .select(
        'id, username, display_name, bio, avatar_url, avatar_color, is_public, created_at, updated_at',
      )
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
    .select(
      'id, username, display_name, bio, avatar_url, avatar_color, is_public, created_at, updated_at',
    )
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
