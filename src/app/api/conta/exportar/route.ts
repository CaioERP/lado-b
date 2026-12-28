import { NextResponse } from 'next/server';
import { buildAccountExportPayload, buildExportFilename } from '@/lib/account/export';
import { getTranslator } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { fetchAllPages } from '@/lib/supabase/fetch-all-pages';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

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
    groupAlbumsRes,
    albumTagsGivenRes,
    albumTagsReceivedRes,
    mentionsMadeRes,
    mentionsReceivedRes,
    notificationsRes,
    pushPreferencesRes,
    pushDevicesRes,
    discoverySnapshotRes,
    groupInvitesCreatedRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, username, display_name, bio, avatar_url, avatar_color, locale, is_public, top_albums_size, top_albums_mode, top_tracks_mode, section_order, hidden_sections, pinned_review_id, now_playing_album_id, now_playing_set_at, banner_mode, banner_pattern, banner_color, banner_album_id, banner_photo_path, created_at, updated_at',
      )
      .eq('id', user.id)
      .maybeSingle(),
    fetchAllPages((from, to) =>
      supabase
        .from('reviews')
        .select(
          'id, score, body, created_at, updated_at, album:albums!reviews_album_id_fkey(id, deezer_id, title, artist, year, original_year), favorite_track:tracks!reviews_favorite_track_same_album_fkey(title, disc_number, position), tags:review_tags(tag)',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('track_ratings')
        .select(
          'score, created_at, updated_at, track:tracks!track_ratings_track_same_album_fkey(id, title, disc_number, position), album:albums!track_ratings_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
        )
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .order('track_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('profile_top_albums')
        .select(
          'position, created_at, album:albums!profile_top_albums_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
        )
        .eq('user_id', user.id)
        .order('position', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('profile_top_tracks')
        .select(
          'position, created_at, track:tracks!profile_top_tracks_track_same_album_fkey(id, title, disc_number, position), album:albums!profile_top_tracks_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
        )
        .eq('user_id', user.id)
        .order('position', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('follows')
        .select('created_at, profile:profiles!follows_followee_id_fkey(username, display_name)')
        .eq('follower_id', user.id)
        .order('created_at', { ascending: false })
        .order('followee_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('follows')
        .select('created_at, profile:profiles!follows_follower_id_fkey(username, display_name)')
        .eq('followee_id', user.id)
        .order('created_at', { ascending: false })
        .order('follower_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('group_members')
        .select(
          'role, joined_at, rotation_order, group:groups!group_members_group_id_fkey(id, name)',
        )
        .eq('user_id', user.id)
        .order('joined_at', { ascending: true })
        .order('group_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('listen_queue')
        .select(
          'added_at, album:albums!listen_queue_album_id_fkey(id, deezer_id, title, artist, year, original_year), recommender:profiles!listen_queue_recommended_by_fkey(username)',
        )
        .eq('user_id', user.id)
        .order('added_at', { ascending: false })
        .order('album_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('comments')
        .select(
          'id, body, created_at, edited_at, group:groups!comments_group_id_fkey(id, name), review:reviews!comments_review_id_fkey(id, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year))',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('reactions')
        .select(
          'kind, created_at, group:groups!reactions_group_id_fkey(id, name), review:reviews!reactions_review_id_fkey(id, album:albums!reviews_album_id_fkey(id, title, artist, year, original_year))',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('review_id', { ascending: true })
        .order('group_id', { ascending: true })
        .order('kind', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('rounds')
        .select(
          'id, number, picker_deadline, opens_at, closes_at, created_at, group:groups!rounds_group_id_fkey(id, name), album:albums!rounds_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
        )
        .eq('picker_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('discovery_feedback')
        .select('deezer_album_id, deezer_artist_id, kind, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('kind', { ascending: true })
        .order('deezer_album_id', { ascending: true })
        .order('deezer_artist_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('group_albums')
        .select(
          'note, added_at, group:groups!group_albums_group_id_fkey(id, name), album:albums!group_albums_album_id_fkey(id, deezer_id, title, artist, year, original_year)',
        )
        .eq('added_by', user.id)
        .order('added_at', { ascending: false })
        .order('group_id', { ascending: true })
        .order('album_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('group_album_tags')
        .select(
          'created_at, group_album:group_albums!group_album_tags_group_album_fkey(group:groups!group_albums_group_id_fkey(id, name), album:albums!group_albums_album_id_fkey(id, deezer_id, title, artist, year, original_year)), member:group_members!group_album_tags_member_fkey(profile:profiles!group_members_user_id_fkey(username, display_name))',
        )
        .eq('tagged_by', user.id)
        .order('created_at', { ascending: false })
        .order('group_id', { ascending: true })
        .order('album_id', { ascending: true })
        .order('user_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('group_album_tags')
        .select(
          'created_at, group_album:group_albums!group_album_tags_group_album_fkey(group:groups!group_albums_group_id_fkey(id, name), album:albums!group_albums_album_id_fkey(id, deezer_id, title, artist, year, original_year)), tagged_by_profile:profiles!group_album_tags_tagged_by_fkey(username, display_name)',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('group_id', { ascending: true })
        .order('album_id', { ascending: true })
        .order('tagged_by', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('review_mentions')
        .select(
          'created_at, review:reviews!review_mentions_review_id_fkey!inner(id, user_id, album:albums!reviews_album_id_fkey(id, deezer_id, title, artist, year, original_year)), mentioned_user:profiles!review_mentions_mentioned_user_id_fkey(username, display_name)',
        )
        .eq('review.user_id', user.id)
        .order('created_at', { ascending: false })
        .order('review_id', { ascending: true })
        .order('mentioned_user_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('review_mentions')
        .select(
          'created_at, notified_at, review:reviews!review_mentions_review_id_fkey(id, album:albums!reviews_album_id_fkey(id, deezer_id, title, artist, year, original_year), author:profiles!reviews_user_id_fkey(username, display_name))',
        )
        .eq('mentioned_user_id', user.id)
        .order('created_at', { ascending: false })
        .order('review_id', { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from('notifications')
        .select('kind, payload, created_at, read_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    supabase
      .from('push_preferences')
      .select('disabled_kinds, updated_at')
      .eq('user_id', user.id)
      .maybeSingle(),
    fetchAllPages((from, to) =>
      supabase
        .from('push_subscriptions')
        .select('user_agent, created_at, last_success_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    supabase
      .from('discovery_snapshots')
      .select('computed_at, review_count, candidates')
      .eq('user_id', user.id)
      .maybeSingle(),
    fetchAllPages((from, to) =>
      supabase
        .from('group_invites')
        .select(
          'created_at, expires_at, max_uses, uses, revoked_at, group:groups!group_invites_group_id_fkey(id, name)',
        )
        .eq('created_by', user.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to),
    ),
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
    groupAlbumsRes.error,
    albumTagsGivenRes.error,
    albumTagsReceivedRes.error,
    mentionsMadeRes.error,
    mentionsReceivedRes.error,
    notificationsRes.error,
    pushPreferencesRes.error,
    pushDevicesRes.error,
    discoverySnapshotRes.error,
    groupInvitesCreatedRes.error,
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
    groupAlbums: groupAlbumsRes.data ?? [],
    albumTagsGiven: (albumTagsGivenRes.data ?? []).map((row) => {
      const groupAlbum = firstRelation(row.group_album);
      const member = firstRelation(row.member);
      return {
        created_at: row.created_at,
        group: firstRelation(groupAlbum?.group),
        album: firstRelation(groupAlbum?.album),
        person: firstRelation(member?.profile),
      };
    }),
    albumTagsReceived: (albumTagsReceivedRes.data ?? []).map((row) => {
      const groupAlbum = firstRelation(row.group_album);
      return {
        created_at: row.created_at,
        group: firstRelation(groupAlbum?.group),
        album: firstRelation(groupAlbum?.album),
        person: firstRelation(row.tagged_by_profile),
      };
    }),
    mentionsMade: (mentionsMadeRes.data ?? []).map((row) => {
      const review = firstRelation(row.review);
      return {
        created_at: row.created_at,
        review_id: review?.id ?? null,
        album: firstRelation(review?.album),
        mentioned_user: firstRelation(row.mentioned_user),
      };
    }),
    mentionsReceived: (mentionsReceivedRes.data ?? []).map((row) => {
      const review = firstRelation(row.review);
      return {
        created_at: row.created_at,
        notified_at: row.notified_at,
        review_id: review?.id ?? null,
        album: firstRelation(review?.album),
        author: firstRelation(review?.author),
      };
    }),
    notifications: notificationsRes.data ?? [],
    pushPreferences: pushPreferencesRes.data ?? null,
    pushDevices: pushDevicesRes.data ?? [],
    discoverySnapshot: discoverySnapshotRes.data ?? null,
    groupInvitesCreated: (groupInvitesCreatedRes.data ?? []).map((row) => ({
      group: firstRelation(row.group),
      created_at: row.created_at,
      expires_at: row.expires_at,
      max_uses: row.max_uses,
      uses: row.uses,
      revoked_at: row.revoked_at,
    })),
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
