import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_DB_URL === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const DB_URL = process.env.SUPABASE_DB_URL?.trim() ?? '';

if (!DB_URL) {
  console.warn(
    '[db tests] Skipping M8g songs and tops tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
  );
}

async function withRollback<T>(client: Client, fn: (db: Client) => Promise<T>): Promise<T> {
  await client.query('begin');
  try {
    return await fn(client);
  } finally {
    await client.query('rollback');
  }
}

async function impersonateAuthenticated(client: Client, userId: string): Promise<void> {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
  await client.query('set local role authenticated');
  await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
}

async function impersonateAnon(client: Client): Promise<void> {
  await client.query('set local role anon');
  await client.query(`select set_config('request.jwt.claims', '', true)`);
}

async function resetRole(client: Client): Promise<void> {
  await client.query('reset role');
}

async function expectQueryError(
  client: Client,
  sql: string,
  params: unknown[],
  pattern: RegExp,
): Promise<void> {
  await client.query('savepoint expect_err_sp');
  let caught: unknown = null;
  try {
    await client.query(sql, params);
  } catch (err) {
    caught = err;
  } finally {
    await client.query('rollback to savepoint expect_err_sp');
    await client.query('release savepoint expect_err_sp');
  }

  expect(caught).toBeInstanceOf(Error);
  expect((caught as Error).message).toMatch(pattern);
}

async function createThrowawayUser(
  db: Client,
  label: string,
  options?: { isPublic?: boolean },
): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const email = `m8g-st-${label}-${suffix}@ladob.dev`;
  const username = `st_${label}_${suffix}`.slice(0, 20);
  const isPublic = options?.isPublic ?? true;

  await db.query(
    `insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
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
      '{"provider":"email","providers":["email"]}'::jsonb,
      $3::jsonb,
      now(),
      now()
    )`,
    [id, email, JSON.stringify({ full_name: `Teste ${label}` })],
  );

  await db.query(`update public.profiles set username = $1, is_public = $2 where id = $3`, [
    username,
    isPublic,
    id,
  ]);
  return id;
}

async function createAlbumWithTracks(
  db: Client,
  title: string,
  trackTitles: string[],
): Promise<{ albumId: string; trackIds: string[] }> {
  const deezerId = Math.floor(1_850_000_000 + Math.random() * 120_000_000);
  const { rows: albumRows } = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, original_year, track_count)
     values ($1, $2, 'Artista Teste', 2020, 1972, $3)
     returning id`,
    [deezerId, title, trackTitles.length],
  );
  const albumId = albumRows[0]!.id;

  const trackIds: string[] = [];
  for (let i = 0; i < trackTitles.length; i += 1) {
    const { rows: trackRows } = await db.query<{ id: string }>(
      `insert into public.tracks (album_id, disc_number, position, title, duration_s, deezer_id)
       values ($1, 1, $2, $3, 210, $4)
       returning id`,
      [albumId, i + 1, trackTitles[i]!, deezerId * 10 + i + 1],
    );
    trackIds.push(trackRows[0]!.id);
  }

  return { albumId, trackIds };
}

async function createGroupWithMembers(
  db: Client,
  name: string,
  ownerId: string,
  otherMemberIds: string[],
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.groups (name, owner_id, round_duration_days, picker_timeout_hours)
     values ($1, $2, 7, 48)
     returning id`,
    [name, ownerId],
  );
  const groupId = rows[0]!.id;

  await db.query(
    `insert into public.group_members (group_id, user_id, role, rotation_order)
     values ($1, $2, 'owner', 1)`,
    [groupId, ownerId],
  );

  for (let i = 0; i < otherMemberIds.length; i += 1) {
    await db.query(
      `insert into public.group_members (group_id, user_id, role, rotation_order)
       values ($1, $2, 'member', $3)`,
      [groupId, otherMemberIds[i]!, i + 2],
    );
  }

  return groupId;
}

describe.skipIf(!DB_URL)('M8g songs and tops schema, visibility function, and RLS', () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('anon sees a public author track rating on an album with no album review', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pub');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Sem Review', [
        'Faixa Solta',
      ]);
      const { albumId: unratedAlbumId } = await createAlbumWithTracks(db, 'Disco Sem Nota', [
        'Faixa Sem Nota',
      ]);
      const track1 = trackIds[0]!;

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      await resetRole(db);
      await impersonateAnon(db);

      const { rows } = await db.query<{ track_id: string; score: string }>(
        `select track_id, score from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.track_id).toBe(track1);
      expect(Number(rows[0]!.score)).toBe(9.5);

      // Direct function checks + anti-probing:
      const visibleRated = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          albumId,
        ])
      ).rows[0]!.v;
      expect(visibleRated).toBe(true);

      // Unrated album returns false so anon cannot probe open rounds without existing ratings.
      const visibleUnrated = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          unratedAlbumId,
        ])
      ).rows[0]!.v;
      expect(visibleUnrated).toBe(false);

      // Spoofing reader_id as anon returns false.
      const spoofed = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, $3) as v`, [
          alice,
          albumId,
          alice,
        ])
      ).rows[0]!.v;
      expect(spoofed).toBe(false);
    });
  });

  it('anon does not see a track rating on an album in an open round of the author group', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'open_a');
      const bob = await createThrowawayUser(db, 'open_b');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Rodada Aberta', [
        'Faixa Secreta',
      ]);
      const track1 = trackIds[0]!;
      const groupId = await createGroupWithMembers(db, 'Grupo Aberto', alice, [bob]);

      const { rows: roundRows } = await db.query<{ id: string }>(
        `insert into public.rounds (
          group_id, number, album_id, picker_id, picker_rotation_order,
          picker_deadline, opens_at, closes_at
        ) values (
          $1, 1, $2, $3, 1,
          now() - interval '1 hour',
          now() - interval '1 hour',
          now() + interval '5 days'
        ) returning id`,
        [groupId, albumId, alice],
      );
      const roundId = roundRows[0]!.id;

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.0)`,
        [alice, track1, albumId],
      );

      await resetRole(db);
      await impersonateAnon(db);

      const { rows: hiddenRows } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(hiddenRows).toHaveLength(0);

      const fnHidden = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          albumId,
        ])
      ).rows[0]!.v;
      expect(fnHidden).toBe(false);

      // Once the round closes, anon sees the track rating.
      await resetRole(db);
      await db.query(
        `update public.rounds set closes_at = now() - interval '1 minute' where id = $1`,
        [roundId],
      );

      await impersonateAnon(db);
      const { rows: afterClose } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(afterClose).toHaveLength(1);
    });
  });

  it('anon does not see track ratings of a private profile', async () => {
    await withRollback(client, async (db) => {
      const privateUser = await createThrowawayUser(db, 'priv', { isPublic: false });
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Privado', [
        'Faixa Privada',
      ]);
      const track1 = trackIds[0]!;

      await impersonateAuthenticated(db, privateUser);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 8.5)`,
        [privateUser, track1, albumId],
      );
      await db.query(
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [privateUser, track1, albumId],
      );

      await resetRole(db);
      await impersonateAnon(db);

      expect(
        (
          await db.query(`select track_id from public.track_ratings where user_id = $1`, [
            privateUser,
          ])
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(`select track_id from public.profile_top_tracks where user_id = $1`, [
            privateUser,
          ])
        ).rows,
      ).toHaveLength(0);
    });
  });

  it('group member who has not rated the open-round album does not see fellow track ratings, and sees them after rating the album', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'grp_a');
      const bob = await createThrowawayUser(db, 'grp_b');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Blind Track', [
        'Faixa Blind',
      ]);
      const track1 = trackIds[0]!;
      const groupId = await createGroupWithMembers(db, 'Grupo Blind Track', alice, [bob]);

      await db.query(
        `insert into public.rounds (
          group_id, number, album_id, picker_id, picker_rotation_order,
          picker_deadline, opens_at, closes_at
        ) values (
          $1, 1, $2, $3, 1,
          now() - interval '1 hour',
          now() - interval '1 hour',
          now() + interval '5 days'
        )`,
        [groupId, albumId, alice],
      );

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      // Bob has not reviewed the album -> hidden.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const { rows: beforeReview } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(beforeReview).toHaveLength(0);

      // Bob cannot probe with reader_id = null while authenticated.
      const authProbeNull = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          albumId,
        ])
      ).rows[0]!.v;
      expect(authProbeNull).toBe(false);

      // Bob reviews the album -> now sees Alice's track rating.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.0)`, [
        bob,
        albumId,
      ]);
      const { rows: afterReview } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(afterReview).toHaveLength(1);
    });
  });

  it('profile_top_tracks row on an open-round album is hidden from a non-rated member and from anon', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'top_a');
      const bob = await createThrowawayUser(db, 'top_b');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Top Blind', [
        'Faixa Top Blind',
      ]);
      const track1 = trackIds[0]!;
      const groupId = await createGroupWithMembers(db, 'Grupo Top Blind', alice, [bob]);

      await db.query(
        `insert into public.rounds (
          group_id, number, album_id, picker_id, picker_rotation_order,
          picker_deadline, opens_at, closes_at
        ) values (
          $1, 1, $2, $3, 1,
          now() - interval '1 hour',
          now() - interval '1 hour',
          now() + interval '5 days'
        )`,
        [groupId, albumId, alice],
      );

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 10.0)`,
        [alice, track1, albumId],
      );
      await db.query(
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [alice, track1, albumId],
      );

      // Owner sees own pinned track.
      const { rows: ownRows } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(ownRows).toHaveLength(1);

      // Non-rated group member does NOT see it.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const { rows: bobRows } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(bobRows).toHaveLength(0);

      // Anon does NOT see it.
      await resetRole(db);
      await impersonateAnon(db);
      const { rows: anonRows } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(anonRows).toHaveLength(0);

      // Bob reviews the album -> now sees Alice's pinned track.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.5)`, [
        bob,
        albumId,
      ]);
      const { rows: bobAfter } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(bobAfter).toHaveLength(1);
    });
  });

  it('cannot pin a track the user has not rated and enforces position 1..5', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pin');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Pin', [
        'Faixa Sem Nota',
        'Faixa Com Nota',
      ]);
      const unratedTrack = trackIds[0]!;
      const ratedTrack = trackIds[1]!;

      await impersonateAuthenticated(db, alice);

      // Pinning an unrated track fails RLS with check.
      await expectQueryError(
        db,
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [alice, unratedTrack, albumId],
        /row-level security/i,
      );

      // Rate track 2, then invalid positions fail while position 1 succeeds.
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.0)`,
        [alice, ratedTrack, albumId],
      );

      for (const badPos of [0, 6]) {
        await expectQueryError(
          db,
          `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
           values ($1, $2, $3, $4)`,
          [alice, badPos, ratedTrack, albumId],
          /profile_top_tracks_position_check/i,
        );
      }

      await db.query(
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [alice, ratedTrack, albumId],
      );

      // Anon cannot write to profile_top_tracks or track_ratings.
      await resetRole(db);
      await impersonateAnon(db);
      await expectQueryError(
        db,
        `delete from public.profile_top_tracks where user_id = $1`,
        [alice],
        /permission denied/i,
      );
    });
  });

  it('top_albums_size rejects 5 and profile_top_albums accepts position 10, rejects 11', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'size');
      const { albumId: album1 } = await createAlbumWithTracks(db, 'Disco 10', ['F1']);
      const { albumId: album2 } = await createAlbumWithTracks(db, 'Disco 11', ['F1']);

      await impersonateAuthenticated(db, alice);

      // Default top_albums_size is 4 and top_tracks_mode is 'auto'.
      const { rows: defaults } = await db.query<{
        top_albums_size: number;
        top_tracks_mode: string;
      }>(`select top_albums_size, top_tracks_mode from public.profiles where id = $1`, [alice]);
      expect(defaults[0]).toEqual({ top_albums_size: 4, top_tracks_mode: 'auto' });

      // Invalid size 5 rejected.
      await expectQueryError(
        db,
        `update public.profiles set top_albums_size = 5 where id = $1`,
        [alice],
        /profiles_top_albums_size_check/i,
      );

      // Valid sizes 8 and 10 accepted.
      await db.query(`update public.profiles set top_albums_size = 8 where id = $1`, [alice]);
      await db.query(`update public.profiles set top_albums_size = 10 where id = $1`, [alice]);

      // Invalid top_tracks_mode rejected.
      await expectQueryError(
        db,
        `update public.profiles set top_tracks_mode = 'custom' where id = $1`,
        [alice],
        /profiles_top_tracks_mode_check/i,
      );

      // Position 10 accepted in profile_top_albums.
      await db.query(
        `insert into public.profile_top_albums (user_id, position, album_id)
         values ($1, 10, $2)`,
        [alice, album1],
      );

      // Position 11 rejected.
      await expectQueryError(
        db,
        `insert into public.profile_top_albums (user_id, position, album_id)
         values ($1, 11, $2)`,
        [alice, album2],
        /profile_top_albums_position_check/i,
      );
    });
  });
});
