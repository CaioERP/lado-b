import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { TOP_TRACKS_SIZE, type ProfileTopTrackItem } from '@/lib/domain/top-tracks';
import type { Database } from '@/lib/supabase/database.types';

/**
 * Computes the automatic Top 5 songs at read time from visible `track_ratings` rows
 * (RLS enforces `track_rating_visible_to` for both authenticated and anon readers).
 * Several songs from the same album are allowed.
 */
export async function getProfileAutoTopTracks(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ProfileTopTrackItem[]> {
  const { data, error } = await supabase
    .from('track_ratings')
    .select(
      'track_id, album_id, score, created_at, track:tracks!track_ratings_track_same_album_fkey(id, title), album:albums!track_ratings_album_id_fkey(id, title, artist, cover_url)',
    )
    .eq('user_id', userId)
    .order('score', { ascending: false })
    .order('created_at', { ascending: false })
    .order('track_id', { ascending: true })
    .limit(TOP_TRACKS_SIZE);

  if (error || !data) {
    return [];
  }

  const items: ProfileTopTrackItem[] = [];
  for (const row of data) {
    if (!row.track || !row.album) {
      continue;
    }

    items.push({
      position: items.length + 1,
      trackId: row.track.id,
      title: formatTrackDisplayTitle(row.track.title),
      artist: row.album.artist,
      albumId: row.album.id,
      albumTitle: row.album.title,
      coverUrl: row.album.cover_url,
      score: Number(row.score),
    });
  }

  return items;
}

/**
 * Loads hand-picked Top 5 songs from `profile_top_tracks` (RLS enforces `track_rating_visible_to`,
 * so songs on albums in open blind rounds are hidden from non-rated members and anon visitors).
 * Joins the owner's visible track rating score for each pinned song.
 */
export async function getProfileManualTopTracks(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<ProfileTopTrackItem[]> {
  const { data, error } = await supabase
    .from('profile_top_tracks')
    .select(
      'position, track_id, album_id, track:tracks!profile_top_tracks_track_same_album_fkey(id, title), album:albums!profile_top_tracks_album_id_fkey(id, title, artist, cover_url)',
    )
    .eq('user_id', userId)
    .order('position', { ascending: true });

  if (error || !data || data.length === 0) {
    return [];
  }

  const trackIds = data.map((row) => row.track?.id).filter((id): id is string => Boolean(id));

  const scoreByTrackId = new Map<string, number>();
  if (trackIds.length > 0) {
    const { data: ratings } = await supabase
      .from('track_ratings')
      .select('track_id, score')
      .eq('user_id', userId)
      .in('track_id', trackIds);

    for (const rating of ratings ?? []) {
      scoreByTrackId.set(rating.track_id, Number(rating.score));
    }
  }

  const items: ProfileTopTrackItem[] = [];
  for (const row of data) {
    if (!row.track || !row.album) {
      continue;
    }

    const score = scoreByTrackId.get(row.track.id);
    items.push({
      position: row.position,
      trackId: row.track.id,
      title: formatTrackDisplayTitle(row.track.title),
      artist: row.album.artist,
      albumId: row.album.id,
      albumTitle: row.album.title,
      coverUrl: row.album.cover_url,
      score: score !== undefined ? score : null,
    });
  }

  return items;
}
