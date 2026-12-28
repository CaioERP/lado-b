import { resolveAlbumYear } from '@/lib/domain/album';
import { resolveTopAlbumsMode, resolveTopAlbumsSize } from '@/lib/domain/top-albums';
import { resolveTopTracksMode } from '@/lib/domain/top-tracks';

export const ACCOUNT_EXPORT_SCHEMA_VERSION = 2 as const;

export interface ExportAlbumSummary {
  id: string;
  deezer_id: number;
  title: string;
  artist: string;
  year: number | null;
  original_year?: number | null;
}

export interface ExportCompactAlbumSummary {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  original_year?: number | null;
}

export interface ExportPersonSummary {
  username: string | null;
  display_name: string;
}

export interface ExportProfileInput {
  id: string;
  username: string | null;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  avatar_color: string;
  locale?: string | null;
  is_public?: boolean;
  top_albums_size?: number | null;
  top_albums_mode?: string | null;
  top_tracks_mode?: string | null;
  section_order?: readonly string[] | null;
  hidden_sections?: readonly string[] | null;
  pinned_review_id?: string | null;
  now_playing_album_id?: string | null;
  now_playing_set_at?: string | null;
  banner_mode?: string | null;
  banner_pattern?: string | null;
  banner_color?: string | null;
  banner_album_id?: string | null;
  banner_photo_path?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExportReviewRowInput {
  id: string;
  score: number;
  body: string | null;
  created_at: string;
  updated_at: string;
  album: ExportAlbumSummary | null;
  favorite_track: {
    title: string;
    disc_number: number;
    position: number;
  } | null;
  tags: Array<{ tag: string }> | null;
}

export interface ExportTopAlbumRowInput {
  position: number;
  created_at: string;
  album: ExportAlbumSummary | null;
}

export interface ExportTopTrackRowInput {
  position: number;
  created_at: string;
  track: {
    id: string;
    title: string;
    disc_number: number;
    position: number;
  } | null;
  album: ExportAlbumSummary | null;
}

export interface ExportFollowRowInput {
  created_at: string;
  profile: {
    username: string | null;
    display_name: string;
  } | null;
}

export interface ExportGroupMembershipRowInput {
  role: string;
  joined_at: string;
  rotation_order: number;
  group: {
    id: string;
    name: string;
  } | null;
}

export interface ExportListenQueueRowInput {
  added_at: string;
  album: ExportAlbumSummary | null;
  recommender: {
    username: string | null;
  } | null;
}

export interface ExportCommentRowInput {
  id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  group: {
    id: string;
    name: string;
  } | null;
  review: {
    id: string;
    album: ExportCompactAlbumSummary | null;
  } | null;
}

export interface ExportReactionRowInput {
  kind: string;
  created_at: string;
  group: {
    id: string;
    name: string;
  } | null;
  review: {
    id: string;
    album: ExportCompactAlbumSummary | null;
  } | null;
}

export interface ExportRoundPickRowInput {
  id: string;
  number: number;
  picker_deadline: string;
  opens_at: string | null;
  closes_at: string | null;
  created_at: string;
  group: {
    id: string;
    name: string;
  } | null;
  album: ExportAlbumSummary | null;
}

export interface ExportTrackRatingRowInput {
  score: number;
  created_at: string;
  updated_at: string;
  track: {
    id: string;
    title: string;
    disc_number: number;
    position: number;
  } | null;
  album: ExportAlbumSummary | null;
}

export interface ExportDiscoveryFeedbackRowInput {
  deezer_album_id: number;
  deezer_artist_id: number | null;
  kind: string;
  created_at: string;
}

export interface ExportGroupAlbumRowInput {
  note: string | null;
  added_at: string;
  group: {
    id: string;
    name: string;
  } | null;
  album: ExportAlbumSummary | null;
}

export interface ExportAlbumTagRowInput {
  created_at: string;
  group: {
    id: string;
    name: string;
  } | null;
  album: ExportAlbumSummary | null;
  person: ExportPersonSummary | null;
}

export interface ExportMentionMadeRowInput {
  created_at: string;
  review_id: string | null;
  album: ExportAlbumSummary | null;
  mentioned_user: ExportPersonSummary | null;
}

export interface ExportMentionReceivedRowInput {
  created_at: string;
  notified_at: string | null;
  review_id: string | null;
  album: ExportAlbumSummary | null;
  author: ExportPersonSummary | null;
}

export interface ExportNotificationRowInput {
  kind: string;
  payload: unknown;
  created_at: string;
  read_at: string | null;
}

export interface ExportPushPreferencesInput {
  disabled_kinds: readonly string[];
  updated_at: string;
}

export interface ExportPushDeviceRowInput {
  user_agent: string | null;
  created_at: string;
  last_success_at: string | null;
}

export interface ExportDiscoverySnapshotInput {
  computed_at: string;
  review_count: number;
  candidates: unknown;
}

export interface ExportGroupInviteCreatedRowInput {
  group: {
    id: string;
    name: string;
  } | null;
  created_at: string;
  expires_at: string | null;
  max_uses: number | null;
  uses: number;
  revoked_at: string | null;
}

export interface AccountExportInput {
  exportedAt: Date;
  email: string | null;
  profile: ExportProfileInput | null;
  reviews: readonly ExportReviewRowInput[];
  trackRatings?: readonly ExportTrackRatingRowInput[];
  topAlbums: readonly ExportTopAlbumRowInput[];
  topTracks?: readonly ExportTopTrackRowInput[];
  following: readonly ExportFollowRowInput[];
  followers: readonly ExportFollowRowInput[];
  groupMemberships: readonly ExportGroupMembershipRowInput[];
  listenQueue: readonly ExportListenQueueRowInput[];
  comments: readonly ExportCommentRowInput[];
  reactions: readonly ExportReactionRowInput[];
  roundPicks: readonly ExportRoundPickRowInput[];
  discoveryFeedback?: readonly ExportDiscoveryFeedbackRowInput[];
  groupAlbums?: readonly ExportGroupAlbumRowInput[];
  albumTagsGiven?: readonly ExportAlbumTagRowInput[];
  albumTagsReceived?: readonly ExportAlbumTagRowInput[];
  mentionsMade?: readonly ExportMentionMadeRowInput[];
  mentionsReceived?: readonly ExportMentionReceivedRowInput[];
  notifications?: readonly ExportNotificationRowInput[];
  pushPreferences?: ExportPushPreferencesInput | null;
  pushDevices?: readonly ExportPushDeviceRowInput[];
  discoverySnapshot?: ExportDiscoverySnapshotInput | null;
  groupInvitesCreated?: readonly ExportGroupInviteCreatedRowInput[];
}

export interface AccountExportPayload {
  schema_version: typeof ACCOUNT_EXPORT_SCHEMA_VERSION;
  exported_at: string;
  profile: {
    id: string;
    email: string | null;
    username: string | null;
    display_name: string;
    bio: string | null;
    avatar_url: string | null;
    avatar_color: string;
    locale: string | null;
    is_public: boolean;
    top_albums_size: number;
    top_albums_mode: string;
    top_tracks_mode: string;
    section_order: string[];
    hidden_sections: string[];
    pinned_review_id: string | null;
    now_playing_album_id: string | null;
    now_playing_set_at: string | null;
    banner_mode: string | null;
    banner_pattern: string | null;
    banner_color: string | null;
    banner_album_id: string | null;
    banner_photo_path: string | null;
    created_at: string;
    updated_at: string;
  } | null;
  reviews: Array<{
    id: string;
    score: number;
    body: string | null;
    tags: string[];
    favorite_track: string | null;
    album: ExportAlbumSummary | null;
    created_at: string;
    updated_at: string;
  }>;
  track_ratings: Array<{
    score: number;
    track: {
      id: string;
      title: string;
      disc_number: number;
      position: number;
    } | null;
    album: ExportAlbumSummary | null;
    created_at: string;
    updated_at: string;
  }>;
  top_albums: Array<{
    position: number;
    album: ExportAlbumSummary | null;
    created_at: string;
  }>;
  top_tracks: Array<{
    position: number;
    track: {
      id: string;
      title: string;
      disc_number: number;
      position: number;
    } | null;
    album: ExportAlbumSummary | null;
    created_at: string;
  }>;
  follows: {
    following: Array<{
      username: string | null;
      display_name: string;
      followed_at: string;
    }>;
    followers: Array<{
      username: string | null;
      display_name: string;
      followed_at: string;
    }>;
  };
  groups: Array<{
    group_id: string;
    group_name: string;
    role: string;
    rotation_order: number;
    joined_at: string;
  }>;
  listen_queue: Array<{
    album: ExportAlbumSummary | null;
    recommended_by_username: string | null;
    added_at: string;
  }>;
  comments: Array<{
    id: string;
    body: string;
    group_id: string | null;
    group_name: string | null;
    review_id: string | null;
    album: ExportCompactAlbumSummary | null;
    created_at: string;
    edited_at: string | null;
  }>;
  reactions: Array<{
    kind: string;
    group_id: string | null;
    group_name: string | null;
    review_id: string | null;
    album: ExportCompactAlbumSummary | null;
    created_at: string;
  }>;
  round_picks: Array<{
    round_id: string;
    round_number: number;
    group_id: string | null;
    group_name: string | null;
    album: ExportAlbumSummary | null;
    picker_deadline: string;
    opens_at: string | null;
    closes_at: string | null;
    created_at: string;
  }>;
  discovery_feedback: Array<{
    deezer_album_id: number;
    deezer_artist_id: number | null;
    kind: string;
    created_at: string;
  }>;
  group_albums: Array<{
    group_id: string | null;
    group_name: string | null;
    album: ExportAlbumSummary | null;
    note: string | null;
    added_at: string;
  }>;
  album_tags: {
    given: Array<{
      group_id: string | null;
      group_name: string | null;
      album: ExportAlbumSummary | null;
      person: ExportPersonSummary | null;
      created_at: string;
    }>;
    received: Array<{
      group_id: string | null;
      group_name: string | null;
      album: ExportAlbumSummary | null;
      person: ExportPersonSummary | null;
      created_at: string;
    }>;
  };
  mentions: {
    made: Array<{
      review_id: string | null;
      album: ExportAlbumSummary | null;
      mentioned_user: ExportPersonSummary | null;
      created_at: string;
    }>;
    received: Array<{
      review_id: string | null;
      album: ExportAlbumSummary | null;
      author: ExportPersonSummary | null;
      created_at: string;
      notified_at: string | null;
    }>;
  };
  notifications: Array<{
    kind: string;
    payload: unknown;
    created_at: string;
    read_at: string | null;
  }>;
  push: {
    preferences: {
      disabled_kinds: string[];
      updated_at: string;
    } | null;
    devices: Array<{
      user_agent: string | null;
      created_at: string;
      last_success_at: string | null;
    }>;
  };
  discovery_snapshot: {
    computed_at: string;
    review_count: number;
    candidates: unknown;
  } | null;
  group_invites_created: Array<{
    group: {
      id: string;
      name: string;
    } | null;
    created_at: string;
    expires_at: string | null;
    max_uses: number | null;
    uses: number;
    revoked_at: string | null;
  }>;
}

const DEFAULT_EXPORT_TIMEZONE = 'America/Sao_Paulo';

export function formatExportDate(date: Date, timeZone: string = DEFAULT_EXPORT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((part) => part.type === 'year')?.value ?? '0000';
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function sanitizeExportUsername(username: string | null | undefined): string {
  const normalized = (username ?? '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);

  return normalized.length > 0 ? normalized : 'conta';
}

export function buildExportFilename(
  username: string | null | undefined,
  now: Date = new Date(),
  timeZone: string = DEFAULT_EXPORT_TIMEZONE,
): string {
  const safeUsername = sanitizeExportUsername(username);
  const datePart = formatExportDate(now, timeZone);
  return `lado-b-${safeUsername}-${datePart}.json`;
}

function shapeAlbum(album: ExportAlbumSummary | null): ExportAlbumSummary | null {
  if (!album) {
    return null;
  }

  return {
    id: album.id,
    deezer_id: album.deezer_id,
    title: album.title,
    artist: album.artist,
    year: resolveAlbumYear(album),
  };
}

function shapeCompactAlbum(
  album: ExportCompactAlbumSummary | null,
): ExportCompactAlbumSummary | null {
  if (!album) {
    return null;
  }

  return {
    id: album.id,
    title: album.title,
    artist: album.artist,
    year: resolveAlbumYear(album),
  };
}

function shapePerson(person: ExportPersonSummary | null | undefined): ExportPersonSummary | null {
  if (!person) {
    return null;
  }

  return {
    username: person.username ?? null,
    display_name: person.display_name,
  };
}

function shapeAlbumTagRow(row: ExportAlbumTagRowInput) {
  return {
    group_id: row.group?.id ?? null,
    group_name: row.group?.name ?? null,
    album: shapeAlbum(row.album),
    person: shapePerson(row.person),
    created_at: row.created_at,
  };
}

export function buildAccountExportPayload(input: AccountExportInput): AccountExportPayload {
  return {
    schema_version: ACCOUNT_EXPORT_SCHEMA_VERSION,
    exported_at: input.exportedAt.toISOString(),
    profile: input.profile
      ? {
          id: input.profile.id,
          email: input.email,
          username: input.profile.username,
          display_name: input.profile.display_name,
          bio: input.profile.bio,
          avatar_url: input.profile.avatar_url,
          avatar_color: input.profile.avatar_color,
          locale: input.profile.locale ?? null,
          is_public: Boolean(input.profile.is_public),
          top_albums_size: resolveTopAlbumsSize(input.profile.top_albums_size),
          top_albums_mode: resolveTopAlbumsMode(input.profile.top_albums_mode),
          top_tracks_mode: resolveTopTracksMode(input.profile.top_tracks_mode),
          section_order: [...(input.profile.section_order ?? [])],
          hidden_sections: [...(input.profile.hidden_sections ?? [])],
          pinned_review_id: input.profile.pinned_review_id ?? null,
          now_playing_album_id: input.profile.now_playing_album_id ?? null,
          now_playing_set_at: input.profile.now_playing_set_at ?? null,
          banner_mode: input.profile.banner_mode ?? null,
          banner_pattern: input.profile.banner_pattern ?? null,
          banner_color: input.profile.banner_color ?? null,
          banner_album_id: input.profile.banner_album_id ?? null,
          banner_photo_path: input.profile.banner_photo_path ?? null,
          created_at: input.profile.created_at,
          updated_at: input.profile.updated_at,
        }
      : null,
    reviews: input.reviews.map((review) => ({
      id: review.id,
      score: Number(review.score),
      body: review.body,
      tags: (review.tags ?? []).map((item) => item.tag).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      favorite_track: review.favorite_track?.title ?? null,
      album: shapeAlbum(review.album),
      created_at: review.created_at,
      updated_at: review.updated_at,
    })),
    track_ratings: (input.trackRatings ?? []).map((rating) => ({
      score: Number(rating.score),
      track: rating.track
        ? {
            id: rating.track.id,
            title: rating.track.title,
            disc_number: rating.track.disc_number,
            position: rating.track.position,
          }
        : null,
      album: shapeAlbum(rating.album),
      created_at: rating.created_at,
      updated_at: rating.updated_at,
    })),
    top_albums: [...input.topAlbums]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        position: item.position,
        album: shapeAlbum(item.album),
        created_at: item.created_at,
      })),
    top_tracks: [...(input.topTracks ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        position: item.position,
        track: item.track
          ? {
              id: item.track.id,
              title: item.track.title,
              disc_number: item.track.disc_number,
              position: item.track.position,
            }
          : null,
        album: shapeAlbum(item.album),
        created_at: item.created_at,
      })),
    follows: {
      following: input.following
        .filter((row) => row.profile !== null)
        .map((row) => ({
          username: row.profile?.username ?? null,
          display_name: row.profile?.display_name ?? '',
          followed_at: row.created_at,
        })),
      followers: input.followers
        .filter((row) => row.profile !== null)
        .map((row) => ({
          username: row.profile?.username ?? null,
          display_name: row.profile?.display_name ?? '',
          followed_at: row.created_at,
        })),
    },
    groups: input.groupMemberships
      .filter((row) => row.group !== null)
      .map((row) => ({
        group_id: row.group!.id,
        group_name: row.group!.name,
        role: row.role,
        rotation_order: row.rotation_order,
        joined_at: row.joined_at,
      })),
    listen_queue: input.listenQueue.map((row) => ({
      album: shapeAlbum(row.album),
      recommended_by_username: row.recommender?.username ?? null,
      added_at: row.added_at,
    })),
    comments: input.comments.map((row) => ({
      id: row.id,
      body: row.body,
      group_id: row.group?.id ?? null,
      group_name: row.group?.name ?? null,
      review_id: row.review?.id ?? null,
      album: shapeCompactAlbum(row.review?.album ?? null),
      created_at: row.created_at,
      edited_at: row.edited_at,
    })),
    reactions: input.reactions.map((row) => ({
      kind: row.kind,
      group_id: row.group?.id ?? null,
      group_name: row.group?.name ?? null,
      review_id: row.review?.id ?? null,
      album: shapeCompactAlbum(row.review?.album ?? null),
      created_at: row.created_at,
    })),
    round_picks: input.roundPicks.map((row) => ({
      round_id: row.id,
      round_number: row.number,
      group_id: row.group?.id ?? null,
      group_name: row.group?.name ?? null,
      album: shapeAlbum(row.album),
      picker_deadline: row.picker_deadline,
      opens_at: row.opens_at,
      closes_at: row.closes_at,
      created_at: row.created_at,
    })),
    discovery_feedback: (input.discoveryFeedback ?? []).map((row) => ({
      deezer_album_id: row.deezer_album_id,
      deezer_artist_id: row.deezer_artist_id,
      kind: row.kind,
      created_at: row.created_at,
    })),
    group_albums: (input.groupAlbums ?? []).map((row) => ({
      group_id: row.group?.id ?? null,
      group_name: row.group?.name ?? null,
      album: shapeAlbum(row.album),
      note: row.note ?? null,
      added_at: row.added_at,
    })),
    album_tags: {
      given: (input.albumTagsGiven ?? []).map(shapeAlbumTagRow),
      received: (input.albumTagsReceived ?? []).map(shapeAlbumTagRow),
    },
    mentions: {
      made: (input.mentionsMade ?? []).map((row) => ({
        review_id: row.review_id ?? null,
        album: shapeAlbum(row.album),
        mentioned_user: shapePerson(row.mentioned_user),
        created_at: row.created_at,
      })),
      received: (input.mentionsReceived ?? []).map((row) => ({
        review_id: row.review_id ?? null,
        album: shapeAlbum(row.album),
        author: shapePerson(row.author),
        created_at: row.created_at,
        notified_at: row.notified_at ?? null,
      })),
    },
    notifications: (input.notifications ?? []).map((row) => ({
      kind: row.kind,
      payload: row.payload,
      created_at: row.created_at,
      read_at: row.read_at ?? null,
    })),
    push: {
      preferences: input.pushPreferences
        ? {
            disabled_kinds: [...input.pushPreferences.disabled_kinds],
            updated_at: input.pushPreferences.updated_at,
          }
        : null,
      devices: (input.pushDevices ?? []).map((row) => ({
        user_agent: row.user_agent ?? null,
        created_at: row.created_at,
        last_success_at: row.last_success_at ?? null,
      })),
    },
    discovery_snapshot: input.discoverySnapshot
      ? {
          computed_at: input.discoverySnapshot.computed_at,
          review_count: Number(input.discoverySnapshot.review_count),
          candidates: input.discoverySnapshot.candidates,
        }
      : null,
    group_invites_created: (input.groupInvitesCreated ?? []).map((row) => ({
      group: row.group
        ? {
            id: row.group.id,
            name: row.group.name,
          }
        : null,
      created_at: row.created_at,
      expires_at: row.expires_at ?? null,
      max_uses: row.max_uses ?? null,
      uses: Number(row.uses),
      revoked_at: row.revoked_at ?? null,
    })),
  };
}
