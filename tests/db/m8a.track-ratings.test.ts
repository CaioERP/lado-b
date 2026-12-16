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
    '[db tests] Skipping M8a track_ratings tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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
  await client.query(`select set_config('request.jwt.claims', '{}', true)`);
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

async function createThrowawayUser(db: Client, label: string): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const email = `m8a-tr-${label}-${suffix}@ladob.dev`;
  const username = `tr_${label}_${suffix}`.slice(0, 20);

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

  await db.query(`update public.profiles set username = $1 where id = $2`, [username, id]);
  return id;
}

async function createAlbumWithTracks(
  db: Client,
  title: string,
  trackTitles: string[],
): Promise<{ albumId: string; trackIds: string[] }> {
  const deezerId = Math.floor(1_800_000_000 + Math.random() * 150_000_000);
  const { rows: albumRows } = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, original_year, track_count)
     values ($1, $2, 'Artista Teste', 2010, 1972, $3)
     returning id`,
    [deezerId, title, trackTitles.length],
  );
  const albumId = albumRows[0]!.id;

  const trackIds: string[] = [];
  for (let i = 0; i < trackTitles.length; i += 1) {
    const { rows: trackRows } = await db.query<{ id: string }>(
      `insert into public.tracks (album_id, disc_number, position, title, duration_s)
       values ($1, 1, $2, $3, 210)
       returning id`,
      [albumId, i + 1, trackTitles[i]!],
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

describe.skipIf(!DB_URL)('M8a track_ratings RLS, constraints, and blind-round protection', () => {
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

  it('supports own CRUD without requiring an album review and blocks cross-user mutations', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'alice');
      const bob = await createThrowawayUser(db, 'bob');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Faixas', [
        'Faixa 1',
        'Faixa 2',
      ]);
      const track1 = trackIds[0]!;
      const track2 = trackIds[1]!;

      // Alice rates track 1 WITHOUT having written any album review.
      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      const { rows: afterInsert } = await db.query<{ score: string }>(
        `select score from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(afterInsert).toHaveLength(1);
      expect(Number(afterInsert[0]!.score)).toBe(9.5);

      // Alice updates own track rating.
      await db.query(
        `update public.track_ratings set score = 8.0 where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      const { rows: afterUpdate } = await db.query<{ score: string }>(
        `select score from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(Number(afterUpdate[0]!.score)).toBe(8.0);

      // Bob cannot insert a track rating impersonating Alice.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      await expectQueryError(
        db,
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 5.0)`,
        [alice, track2, albumId],
        /row-level security/i,
      );

      // Bob's update/delete against Alice's row affects 0 rows.
      const updRes = await db.query(
        `update public.track_ratings set score = 1.0 where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(updRes.rowCount).toBe(0);

      const delRes = await db.query(
        `delete from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(delRes.rowCount).toBe(0);

      // Alice deletes own track rating cleanly.
      await resetRole(db);
      await impersonateAuthenticated(db, alice);
      const ownDel = await db.query(
        `delete from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(ownDel.rowCount).toBe(1);
    });
  });

  it('rejects invalid scores, mismatched (track_id, album_id) pairs, and anon access', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'val');
      const albumA = await createAlbumWithTracks(db, 'Disco A', ['Faixa A1']);
      const albumB = await createAlbumWithTracks(db, 'Disco B', ['Faixa B1']);

      await impersonateAuthenticated(db, alice);

      for (const badScore of [-0.5, 10.5, 7.3, 8.2]) {
        await expectQueryError(
          db,
          `insert into public.track_ratings (user_id, track_id, album_id, score)
           values ($1, $2, $3, $4)`,
          [alice, albumA.trackIds[0]!, albumA.albumId, badScore],
          /track_ratings_score_step_check/i,
        );
      }

      // Valid boundary scores succeed.
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 0.0), ($1, $4, $5, 10.0)`,
        [alice, albumA.trackIds[0]!, albumA.albumId, albumB.trackIds[0]!, albumB.albumId],
      );

      // Cross-album FK rejects track from albumA paired with albumB.
      await expectQueryError(
        db,
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 7.5)
         on conflict (user_id, track_id) do update set album_id = excluded.album_id`,
        [alice, albumA.trackIds[0]!, albumB.albumId],
        /track_ratings_track_same_album_fkey/i,
      );

      // Anon has read-only access (gated by track_rating_visible_to in M8g) and no write permission.
      await resetRole(db);
      await impersonateAnon(db);
      await expectQueryError(
        db,
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 5.0)`,
        [alice, albumA.trackIds[0]!, albumA.albumId],
        /permission denied/i,
      );
    });
  });

  it('enforces blind-round hiding until reader reviews the album or the round closes', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'blind_a');
      const bob = await createThrowawayUser(db, 'blind_b');
      const carol = await createThrowawayUser(db, 'blind_c');
      const stranger = await createThrowawayUser(db, 'stranger');

      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Rodada Cega', [
        'Abertura',
        'Faixa Dois',
      ]);
      const track1 = trackIds[0]!;

      const groupId = await createGroupWithMembers(db, 'Grupo Cego', alice, [bob, carol]);

      // Create an OPEN blind round for this album.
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

      // Alice writes an album review AND rates track 1.
      await impersonateAuthenticated(db, alice);
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 9.0)`, [
        alice,
        albumId,
      ]);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      // Bob has NOT reviewed the album -> Bob CANNOT see Alice's track rating.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const { rows: bobBefore } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(bobBefore).toHaveLength(0);

      // Even if Bob rates track 1 himself (without reviewing the album), he sees ONLY his own
      // track rating — Alice's stays hidden because blind rounds key on album reviews!
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 8.0)`,
        [bob, track1, albumId],
      );
      const { rows: bobAfterTrackOnly } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(bobAfterTrackOnly.map((r) => r.user_id)).toEqual([bob]);

      // Stranger (not in the group) CAN still see Alice's and Bob's track ratings.
      await resetRole(db);
      await impersonateAuthenticated(db, stranger);
      const { rows: strangerRows } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1 order by score desc`,
        [albumId],
      );
      expect(strangerRows).toHaveLength(2);

      // Once Bob publishes his album review, Alice's track rating becomes visible to Bob!
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.5)`, [
        bob,
        albumId,
      ]);
      const { rows: bobAfterReview } = await db.query<{ user_id: string; score: string }>(
        `select user_id, score from public.track_ratings where album_id = $1 order by score desc`,
        [albumId],
      );
      expect(bobAfterReview).toHaveLength(2);
      expect(bobAfterReview.map((r) => r.user_id)).toEqual([alice, bob]);

      // Carol still hasn't reviewed -> still sees 0 track ratings while round is open.
      await resetRole(db);
      await impersonateAuthenticated(db, carol);
      const { rows: carolBeforeClose } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(carolBeforeClose).toHaveLength(0);

      // Close the round -> Carol now sees both Alice's and Bob's track ratings without reviewing.
      await resetRole(db);
      await db.query(
        `update public.rounds set closes_at = now() - interval '1 minute' where id = $1`,
        [roundId],
      );
      await impersonateAuthenticated(db, carol);
      const { rows: carolAfterClose } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(carolAfterClose).toHaveLength(2);
    });
  });

  it('returns original_year over year from SQL views/functions when populated', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'yr_a');
      const { albumId } = await createAlbumWithTracks(db, 'Disco Ano Original', ['Faixa 1']);
      const groupId = await createGroupWithMembers(db, 'Grupo Ano', alice, []);

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
        [groupId, albumId, alice],
      );

      await impersonateAuthenticated(db, alice);
      const { rows } = await db.query<{ year: number }>(
        `select year from public.group_album_stats where group_id = $1 and album_id = $2`,
        [groupId, albumId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.year).toBe(1972);
    });
  });
});
