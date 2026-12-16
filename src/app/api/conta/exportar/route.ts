import { NextResponse } from 'next/server';
import { buildAccountExportPayload, buildExportFilename } from '@/lib/account/export';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [locale, supabase] = await Promise.all([getLocale(), createClient()]);
  const tCommon = getTranslator(locale, 'common');
  const tProfile = getTranslator(locale, 'profile');

  if (!supabase) {
    return NextResponse.json({ error: tCommon('serviceUnavailable') }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: tProfile('errExportUnauthenticated') }, { status: 401 });
  }

  // Strictly use the signed-in user's RLS-scoped Supabase client (never the admin client)
  // so no hidden or private records belonging to other users can ever leak.
  const [
    profileRes,
    reviewsRes,
    trackRatingsRes,
    topAlbumsRes,
    topTracksRes,
    followingRes,
    followersRes,
    groupsRes,
    queueRes,
    commentsRes,
    reactionsRes,
    roundPicksRes,
    discoveryFeedbackRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, username, display_name, bio, avatar_url, avatar_color, top_albums_size, top_tracks_mode, created_at, updated_at',
      )
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('reviews')
      .select(
        'id, score, body, created_at, updated_at, album:albums!reviews_album_id_fkey(id, deezer_id, title, artist, year, original_year), favorite_track:tracks!reviews_favorite_track_same_album_fkey(title, disc_number, position), tags:review_tags(tag)',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('track_ratings')
      .select(
        'score, created_at, updated_at, track:tracks!track_ratings_track_same_album_fkey(id, title, disc_number, position), album:albums!track_ratings_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
      )
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false }),
    supabase
      .from('profile_top_albums')
      .select(
        'position, created_at, album:albums!profile_top_albums_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
      )
      .eq('user_id', user.id)
      .order('position', { ascending: true }),
    supabase
      .from('profile_top_tracks')
      .select(
        'position, created_at, track:tracks!profile_top_tracks_track_same_album_fkey(id, title, disc_number, position), album:albums!profile_top_tracks_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
      )
      .eq('user_id', user.id)
      .order('position', { ascending: true }),
    supabase
      .from('follows')
      .select('created_at, profile:profiles!follows_followee_id_fkey(username, display_name)')
      .eq('follower_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('follows')
      .select('created_at, profile:profiles!follows_follower_id_fkey(username, display_name)')
      .eq('followee_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('group_members')
      .select('role, joined_at, rotation_order, group:groups!group_members_group_id_fkey(id, name)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true }),
    supabase
      .from('listen_queue')
      .select(
        'added_at, album:albums!listen_queue_album_id_fkey(id, deezer_id, title, artist, year, original_year), recommender:profiles!listen_queue_recommended_by_fkey(username)',
      )
      .eq('user_id', user.id)
      .order('added_at', { ascending: false }),
    supabase
      .from('comments')
      .select(
        'id, body, created_at, edited_at, group:groups!comments_group_id_fkey(id, name), review:reviews!comments_review_id_fkey(id, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year))',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('reactions')
      .select(
        'kind, created_at, group:groups!reactions_group_id_fkey(id, name), review:reviews!reactions_review_id_fkey(id, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year))',
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('rounds')
      .select(
        'id, number, picker_deadline, opens_at, closes_at, created_at, group:groups!rounds_group_id_fkey(id, name), album:albums!rounds_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
      )
      .eq('picker_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('discovery_feedback')
      .select('deezer_album_id, deezer_artist_id, kind, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
  ]);

  const queryErrors = [
    profileRes.error,
    reviewsRes.error,
    trackRatingsRes.error,
    topAlbumsRes.error,
    topTracksRes.error,
    followingRes.error,
    followersRes.error,
    groupsRes.error,
    queueRes.error,
    commentsRes.error,
    reactionsRes.error,
    roundPicksRes.error,
    discoveryFeedbackRes.error,
  ].filter(Boolean);

  if (queryErrors.length > 0) {
    return NextResponse.json({ error: tProfile('errExportFailed') }, { status: 500 });
  }

  const now = new Date();
  const payload = buildAccountExportPayload({
    exportedAt: now,
    email: user.email ?? null,
    profile: profileRes.data,
    reviews: reviewsRes.data ?? [],
    trackRatings: trackRatingsRes.data ?? [],
    topAlbums: topAlbumsRes.data ?? [],
    topTracks: topTracksRes.data ?? [],
    following: followingRes.data ?? [],
    followers: followersRes.data ?? [],
    groupMemberships: groupsRes.data ?? [],
    listenQueue: queueRes.data ?? [],
    comments: commentsRes.data ?? [],
    reactions: reactionsRes.data ?? [],
    roundPicks: roundPicksRes.data ?? [],
    discoveryFeedback: discoveryFeedbackRes.data ?? [],
  });

  const filename = buildExportFilename(profileRes.data?.username, now);
  const body = `${JSON.stringify(payload, null, 2)}\n`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
