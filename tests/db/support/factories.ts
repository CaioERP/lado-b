import crypto from 'node:crypto';
import type { Client } from 'pg';

export interface CreateThrowawayUserOptions {
  prefix: string;
  label: string;
  username?: string;
  displayName?: string;
  emailPrefix?: string;
  isPublic?: boolean;
}

/** Creates an `auth.users` row (which triggers profile creation) and sets its username and optional profile fields. */
export async function createThrowawayUser(
  db: Client,
  options: CreateThrowawayUserOptions,
): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const emailPrefix = options.emailPrefix ?? `${options.prefix}-test`;
  const email = `${emailPrefix}-${options.label}-${suffix}@ladob.dev`;
  const username = (options.username ?? `${options.prefix}_${options.label}_${suffix}`)
    .toLowerCase()
    .slice(0, 20);
  const displayName = options.displayName ?? `Teste ${options.label}`;

  await db.query(
    `insert into auth.users (
       instance_id,
       id,
       aud,
       role,
       email,
       encrypted_password,
       email_confirmed_at,
       raw_app_meta_data,
       raw_user_meta_data,
       created_at,
       updated_at
     ) values (
       '00000000-0000-0000-0000-000000000000',
       $1,
       'authenticated',
       'authenticated',
       $2,
       '',
       now(),
       '{"provider":"email","providers":["email"]}'::jsonb,
       $3::jsonb,
       now(),
       now()
     )`,
    [id, email, JSON.stringify({ full_name: displayName })],
  );

  if (options.isPublic !== undefined) {
    await db.query(
      `update public.profiles set username = $1, display_name = $2, is_public = $3 where id = $4`,
      [username, displayName, options.isPublic, id],
    );
  } else {
    await db.query(`update public.profiles set username = $1, display_name = $2 where id = $3`, [
      username,
      displayName,
      id,
    ]);
  }

  return id;
}

export interface CreateGroupMemberSpec {
  userId: string;
  role?: 'admin' | 'member';
}

export interface CreateGroupWithMembersOptions {
  ownerId: string;
  memberIds?: readonly string[];
  members?: readonly CreateGroupMemberSpec[];
  name?: string;
  roundDurationDays?: number;
  pickerTimeoutHours?: number;
  roundsEnabled?: boolean;
}

/** Creates a group and inserts the owner (rotation_order 1) followed by the given members. */
export async function createGroupWithMembers(
  db: Client,
  options: CreateGroupWithMembersOptions,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.groups (name, owner_id, round_duration_days, picker_timeout_hours, rounds_enabled)
     values ($1, $2, $3, $4, $5)
     returning id`,
    [
      options.name ?? 'Grupo Teste',
      options.ownerId,
      options.roundDurationDays ?? 7,
      options.pickerTimeoutHours ?? 48,
      options.roundsEnabled ?? false,
    ],
  );
  const groupId = rows[0]!.id;

  await db.query(
    `insert into public.group_members (group_id, user_id, role, rotation_order)
     values ($1, $2, 'owner', 1)`,
    [groupId, options.ownerId],
  );

  const memberSpecs: CreateGroupMemberSpec[] = options.members
    ? [...options.members]
    : (options.memberIds ?? []).map((userId) => ({ userId, role: 'member' }));

  for (let i = 0; i < memberSpecs.length; i += 1) {
    const member = memberSpecs[i]!;
    await db.query(
      `insert into public.group_members (group_id, user_id, role, rotation_order)
       values ($1, $2, $3, $4)`,
      [groupId, member.userId, member.role ?? 'member', i + 2],
    );
  }

  return groupId;
}

export interface CreateRoundOptions {
  groupId: string;
  pickerId: string;
  albumId?: string | null;
  status?: 'awaiting_pick' | 'open' | 'closed';
  number?: number;
  pickerRotationOrder?: number;
  closedEarlyBy?: string | null;
}

/** Inserts a round row in awaiting_pick, open (default when albumId is given), or closed state. */
export async function createRound(db: Client, options: CreateRoundOptions): Promise<string> {
  const albumId = options.albumId ?? null;
  const status = options.status ?? (albumId ? 'open' : 'awaiting_pick');
  const number = options.number ?? 1;
  const rotationOrder = options.pickerRotationOrder ?? 1;

  if (status === 'awaiting_pick') {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.rounds (group_id, number, picker_id, picker_rotation_order, picker_deadline)
       values ($1, $2, $3, $4, now() + interval '1 day')
       returning id`,
      [options.groupId, number, options.pickerId, rotationOrder],
    );
    return rows[0]!.id;
  }

  if (status === 'closed') {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.rounds (
         group_id, number, album_id, picker_id, picker_rotation_order,
         picker_deadline, opens_at, closes_at, closed_early_by
       )
       values (
         $1, $2, $3, $4, $5,
         now() - interval '8 days', now() - interval '7 days', now() - interval '1 hour', $6
       )
       returning id`,
      [
        options.groupId,
        number,
        albumId,
        options.pickerId,
        rotationOrder,
        options.closedEarlyBy ?? null,
      ],
    );
    return rows[0]!.id;
  }

  const { rows } = await db.query<{ id: string }>(
    `insert into public.rounds (
       group_id, number, album_id, picker_id, picker_rotation_order,
       picker_deadline, opens_at, closes_at
     )
     values (
       $1, $2, $3, $4, $5,
       now() + interval '48 hours', now() - interval '1 hour', now() + interval '5 days'
     )
     returning id`,
    [options.groupId, number, albumId, options.pickerId, rotationOrder],
  );
  return rows[0]!.id;
}

export interface CreateThrowawayAlbumOptions {
  prefix: string;
  label?: string;
  trackCount?: number;
  year?: number;
  artist?: string;
}

/** Inserts a synthetic album row and returns its UUID. */
export async function createThrowawayAlbum(
  db: Client,
  options: CreateThrowawayAlbumOptions,
): Promise<string> {
  const deezerId = 8_000_000_000 + Math.floor(Math.random() * 900_000_000);
  const title = options.label ?? `Disco ${options.prefix}`;
  const { rows } = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, track_count)
     values ($1, $2, $3, $4, $5)
     returning id`,
    [
      deezerId,
      title,
      options.artist ?? 'Artista Teste',
      options.year ?? 2024,
      options.trackCount ?? 10,
    ],
  );
  return rows[0]!.id;
}

export interface CreateSyntheticAlbumsOptions {
  count: number;
  prefix?: string;
  artistPrefix?: string;
  year?: number;
  trackCount?: number;
}

/** Inserts `count` synthetic albums with distinct deezer_ids and returns their UUIDs. */
export async function createSyntheticAlbums(
  db: Client,
  options: CreateSyntheticAlbumsOptions,
): Promise<string[]> {
  const base = Math.floor(1_300_000_000 + Math.random() * 600_000_000);
  const ids: string[] = [];
  const titlePrefix = options.prefix ?? 'Disco';
  const artistPrefix = options.artistPrefix ?? 'Artista';

  for (let i = 0; i < options.count; i += 1) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.albums (deezer_id, title, artist, year, track_count)
       values ($1, $2, $3, $4, $5)
       returning id`,
      [
        base + i,
        `${titlePrefix} ${i + 1}`,
        `${artistPrefix} ${i + 1}`,
        options.year ?? 2024,
        options.trackCount ?? 1,
      ],
    );
    ids.push(rows[0]!.id);
  }

  return ids;
}

export interface CreateAlbumWithTracksOptions {
  title: string;
  artist?: string;
  year?: number;
  originalYear?: number | null;
  trackTitles?: readonly string[];
  trackCount?: number;
  durationSeconds?: number;
  trackDeezerIds?: boolean;
}

/** Inserts an album and its tracks, returning `{ albumId, trackIds }`. */
export async function createAlbumWithTracks(
  db: Client,
  options: CreateAlbumWithTracksOptions,
): Promise<{ albumId: string; trackIds: string[] }> {
  const deezerId = Math.floor(1_800_000_000 + Math.random() * 150_000_000);
  const titles =
    options.trackTitles ??
    Array.from({ length: options.trackCount ?? 1 }, (_, i) => `${options.title} - Faixa ${i + 1}`);

  const { rows: albumRows } = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, original_year, track_count)
     values ($1, $2, $3, $4, $5, $6)
     returning id`,
    [
      deezerId,
      options.title,
      options.artist ?? 'Artista Teste',
      options.year ?? 2020,
      options.originalYear === undefined ? 1972 : options.originalYear,
      titles.length,
    ],
  );
  const albumId = albumRows[0]!.id;

  const trackIds: string[] = [];
  for (let i = 0; i < titles.length; i += 1) {
    const trackDeezerId = options.trackDeezerIds ? deezerId * 10 + i + 1 : null;
    const { rows: trackRows } = await db.query<{ id: string }>(
      `insert into public.tracks (album_id, disc_number, position, title, duration_s, deezer_id)
       values ($1, 1, $2, $3, $4, $5)
       returning id`,
      [albumId, i + 1, titles[i]!, options.durationSeconds ?? 210, trackDeezerId],
    );
    trackIds.push(trackRows[0]!.id);
  }

  return { albumId, trackIds };
}

export interface InsertReviewOptions {
  userId: string;
  albumId: string;
  score: number;
  body?: string;
  tags?: readonly string[];
  createdAtIso?: string;
}

/** Inserts a review (and optional quick tags) directly as the privileged test role. */
export async function insertReview(db: Client, options: InsertReviewOptions): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    options.createdAtIso
      ? `insert into public.reviews (user_id, album_id, score, body, created_at)
         values ($1, $2, $3, $4, $5::timestamptz)
         returning id`
      : `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, $3, $4)
         returning id`,
    options.createdAtIso
      ? [options.userId, options.albumId, options.score, options.body ?? null, options.createdAtIso]
      : [options.userId, options.albumId, options.score, options.body ?? null],
  );
  const reviewId = rows[0]!.id;

  for (const tag of options.tags ?? []) {
    await db.query(`insert into public.review_tags (review_id, tag) values ($1, $2)`, [
      reviewId,
      tag,
    ]);
  }

  return reviewId;
}
