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
    '[db tests] Skipping M8a account deletion tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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
  const email = `m8a-test-${label}-${suffix}@ladob.dev`;
  const username = `m8a_${label}_${suffix}`.slice(0, 20);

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

async function createSyntheticAlbums(db: Client, count: number): Promise<string[]> {
  const base = Math.floor(1_800_000_000 + Math.random() * 200_000_000);
  const ids: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.albums (deezer_id, title, artist, year, track_count)
       values ($1, $2, $3, 2024, 1)
       returning id`,
      [base + i, `Disco Conta ${i + 1}`, `Artista Conta ${i + 1}`],
    );
    ids.push(rows[0]!.id);
  }

  return ids;
}

describe.skipIf(!DB_URL)('M8a delete_own_account() cleanup and cascades', () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it('rejects unauthenticated callers and anon role', async () => {
    await withRollback(client, async (db) => {
      await impersonateAnon(db);
      await expectQueryError(db, `select public.delete_own_account()`, [], /permission denied/i);

      await resetRole(db);
      await db.query('set local role authenticated');
      await db.query(`select set_config('request.jwt.claims', '{}', true)`);
      await expectQueryError(db, `select public.delete_own_account()`, [], /not_authenticated/i);
    });
  });

  it('cascades owned records, nullifies shared references, and never deletes another user', async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'del_a');
      const userB = await createThrowawayUser(db, 'keep_b');
      const [album1, album2] = await createSyntheticAlbums(db, 2);

      // Group owned by B with A as member so B's group survives and we can test comments/reactions/invites/albums.
      const { rows: grpRows } = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Sobrevivente', $1) returning id`,
        [userB],
      );
      const groupId = grpRows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'admin', 2)`,
        [groupId, userB, userA],
      );

      // A creates an invite and adds an album to B's group.
      const { rows: inviteRows } = await db.query<{ id: string }>(
        `insert into public.group_invites (group_id, created_by) values ($1, $2) returning id`,
        [groupId, userA],
      );
      const inviteId = inviteRows[0]!.id;

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by, note)
         values ($1, $2, $3, 'Indicação de A')`,
        [groupId, album1, userA],
      );

      // Follows in both directions (also creates new_follower notifications).
      await db.query(
        `insert into public.follows (follower_id, followee_id) values ($1, $2), ($2, $1)`,
        [userA, userB],
      );

      // Reviews by A and B, plus tag on A's review, top album, and listen queue.
      const { rows: revARows } = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 9.0, 'Review de A') returning id`,
        [userA, album1],
      );
      const reviewA = revARows[0]!.id;

      const { rows: revBRows } = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 8.5, 'Review de B') returning id`,
        [userB, album2],
      );
      const reviewB = revBRows[0]!.id;

      await db.query(`insert into public.review_tags (review_id, tag) values ($1, 'Clássico')`, [
        reviewA,
      ]);

      await db.query(
        `insert into public.profile_top_albums (user_id, position, album_id) values ($1, 1, $2)`,
        [userA, album1],
      );

      // A has album2 in queue; B has album1 in queue recommended by A.
      await db.query(
        `insert into public.listen_queue (user_id, album_id, recommended_by)
         values ($1, $2, null), ($3, $4, $1)`,
        [userA, album2, userB, album1],
      );

      // A comments & reacts on B's review; B comments & reacts on A's review.
      await db.query(
        `insert into public.comments (review_id, group_id, user_id, body)
         values ($1, $2, $3, 'Comentário de A em B'), ($4, $2, $5, 'Comentário de B em A')`,
        [reviewB, groupId, userA, reviewA, userB],
      );
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind)
         values ($1, $2, $3, 'fogo'), ($4, $2, $5, 'coracao')`,
        [reviewB, groupId, userA, reviewA, userB],
      );

      // User A calls delete_own_account() as authenticated user A.
      await impersonateAuthenticated(db, userA);
      await db.query(`select public.delete_own_account()`);
      await resetRole(db);

      // User A's profile and all owned records are gone.
      const profileA = await db.query(`select id from public.profiles where id = $1`, [userA]);
      expect(profileA.rowCount).toBe(0);

      const reviewsA = await db.query(`select id from public.reviews where user_id = $1`, [userA]);
      expect(reviewsA.rowCount).toBe(0);

      const tagsA = await db.query(`select * from public.review_tags where review_id = $1`, [
        reviewA,
      ]);
      expect(tagsA.rowCount).toBe(0);

      const topA = await db.query(`select * from public.profile_top_albums where user_id = $1`, [
        userA,
      ]);
      expect(topA.rowCount).toBe(0);

      const queueA = await db.query(`select * from public.listen_queue where user_id = $1`, [
        userA,
      ]);
      expect(queueA.rowCount).toBe(0);

      const followsAny = await db.query(
        `select * from public.follows where follower_id = $1 or followee_id = $1`,
        [userA],
      );
      expect(followsAny.rowCount).toBe(0);

      const commentsAny = await db.query(
        `select * from public.comments where user_id = $1 or review_id = $2`,
        [userA, reviewA],
      );
      expect(commentsAny.rowCount).toBe(0);

      const reactionsAny = await db.query(
        `select * from public.reactions where user_id = $1 or review_id = $2`,
        [userA, reviewA],
      );
      expect(reactionsAny.rowCount).toBe(0);

      const notifA = await db.query(`select * from public.notifications where user_id = $1`, [
        userA,
      ]);
      expect(notifA.rowCount).toBe(0);

      // Stale notifications in B's inbox pointing to A as actor/review author are removed.
      const staleNotifB = await db.query(
        `select * from public.notifications
         where user_id = $1
           and (payload->>'actor_id' = $2 or payload->>'review_author_id' = $2)`,
        [userB, userA],
      );
      expect(staleNotifB.rowCount).toBe(0);

      // User B and all of B's own data remain intact!
      const profileB = await db.query(`select id from public.profiles where id = $1`, [userB]);
      expect(profileB.rowCount).toBe(1);

      const reviewsB = await db.query(`select id from public.reviews where id = $1`, [reviewB]);
      expect(reviewsB.rowCount).toBe(1);

      // Shared references on B's queue, group_invites, and group_albums are preserved with NULL attribution.
      const queueB = await db.query<{ recommended_by: string | null }>(
        `select recommended_by from public.listen_queue where user_id = $1 and album_id = $2`,
        [userB, album1],
      );
      expect(queueB.rows).toEqual([{ recommended_by: null }]);

      const invite = await db.query<{ created_by: string | null }>(
        `select created_by from public.group_invites where id = $1`,
        [inviteId],
      );
      expect(invite.rows).toEqual([{ created_by: null }]);

      const groupAlbum = await db.query<{ added_by: string | null }>(
        `select added_by from public.group_albums where group_id = $1 and album_id = $2`,
        [groupId, album1],
      );
      expect(groupAlbum.rows).toEqual([{ added_by: null }]);
    });
  });

  it('transfers multi-member group ownership to the oldest remaining member and deletes sole-member groups', async () => {
    await withRollback(client, async (db) => {
      const ownerA = await createThrowawayUser(db, 'own_a');
      const memberOlder = await createThrowawayUser(db, 'mem_old');
      const memberNewer = await createThrowawayUser(db, 'mem_new');
      const [album1] = await createSyntheticAlbums(db, 1);

      // Multi-member group owned by A.
      const { rows: sharedRows } = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Compartilhado', $1) returning id`,
        [ownerA],
      );
      const sharedGroupId = sharedRows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, joined_at, rotation_order)
         values
           ($1, $2, 'owner', now() - interval '10 days', 1),
           ($1, $3, 'member', now() - interval '5 days', 2),
           ($1, $4, 'admin', now() - interval '1 day', 3)`,
        [sharedGroupId, ownerA, memberOlder, memberNewer],
      );

      // Sole-member group owned by A.
      const { rows: soloRows } = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Solo', $1) returning id`,
        [ownerA],
      );
      const soloGroupId = soloRows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1)`,
        [soloGroupId, ownerA],
      );
      await db.query(`insert into public.group_invites (group_id, created_by) values ($1, $2)`, [
        soloGroupId,
        ownerA,
      ]);
      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
        [soloGroupId, album1, ownerA],
      );

      await impersonateAuthenticated(db, ownerA);
      await db.query(`select public.delete_own_account()`);
      await resetRole(db);

      // Shared group survives and ownership transferred to the oldest remaining member (memberOlder).
      const sharedGroup = await db.query<{ owner_id: string }>(
        `select owner_id from public.groups where id = $1`,
        [sharedGroupId],
      );
      expect(sharedGroup.rows).toEqual([{ owner_id: memberOlder }]);

      const remainingMembers = await db.query<{ user_id: string; role: string }>(
        `select user_id, role from public.group_members where group_id = $1 order by joined_at asc`,
        [sharedGroupId],
      );
      expect(remainingMembers.rows).toEqual([
        { user_id: memberOlder, role: 'owner' },
        { user_id: memberNewer, role: 'admin' },
      ]);

      // Sole-member group and its children are completely deleted.
      const soloGroup = await db.query(`select id from public.groups where id = $1`, [soloGroupId]);
      expect(soloGroup.rowCount).toBe(0);

      const soloInvites = await db.query(`select id from public.group_invites where group_id = $1`, [
        soloGroupId,
      ]);
      expect(soloInvites.rowCount).toBe(0);

      const soloAlbums = await db.query(
        `select album_id from public.group_albums where group_id = $1`,
        [soloGroupId],
      );
      expect(soloAlbums.rowCount).toBe(0);
    });
  });

  it('advances an awaiting-pick round immediately when the assigned picker deletes their account', async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'pick_a');
      const userB = await createThrowawayUser(db, 'pick_b');
      const userC = await createThrowawayUser(db, 'pick_c');
      const [album1] = await createSyntheticAlbums(db, 1);

      const { rows: grpRows } = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Rodada Awaiting', $1, true) returning id`,
        [userA],
      );
      const groupId = grpRows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, joined_at, rotation_order)
         values
           ($1, $2, 'owner', now() - interval '3 days', 1),
           ($1, $3, 'member', now() - interval '2 days', 2),
           ($1, $4, 'member', now() - interval '1 day', 3)`,
        [groupId, userA, userB, userC],
      );

      // Start rounds so userA (rotation_order 1) is the awaiting picker of Round 1.
      await impersonateAuthenticated(db, userA);
      const { rows: startRows } = await db.query<{ start_rounds: string }>(
        `select public.start_rounds($1)`,
        [groupId],
      );
      const roundId = startRows[0]!.start_rounds;

      // User A deletes their own account while assigned as picker.
      await db.query(`select public.delete_own_account()`);
      await resetRole(db);

      // Round 1 immediately advanced to userB (rotation_order 2) with a fresh future deadline.
      const { rows: roundRows } = await db.query<{
        picker_id: string | null;
        picker_rotation_order: number | null;
        album_id: string | null;
        deadline_in_future: boolean;
      }>(
        `select picker_id, picker_rotation_order, album_id, (picker_deadline > now()) as deadline_in_future
         from public.rounds where id = $1`,
        [roundId],
      );
      expect(roundRows).toEqual([
        {
          picker_id: userB,
          picker_rotation_order: 2,
          album_id: null,
          deadline_in_future: true,
        },
      ]);

      // User B received the your_turn_to_pick notification and can pick the album cleanly.
      const notifB = await db.query(
        `select id from public.notifications
         where user_id = $1 and kind = 'your_turn_to_pick' and payload->>'round_id' = $2`,
        [userB, roundId],
      );
      expect(notifB.rowCount).toBe(1);

      await impersonateAuthenticated(db, userB);
      const picked = await db.query<{ picked_album_id: string }>(
        `select picked_album_id from public.pick_round_album($1, $2)`,
        [roundId, album1],
      );
      expect(picked.rows).toEqual([{ picked_album_id: album1 }]);
    });
  });

  it('keeps an open round working when its picker deletes their account, and advances rotation cleanly after close', async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'open_a');
      const userB = await createThrowawayUser(db, 'open_b');
      const userC = await createThrowawayUser(db, 'open_c');
      const [album1] = await createSyntheticAlbums(db, 1);

      const { rows: grpRows } = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Rodada Aberta', $1, true) returning id`,
        [userA],
      );
      const groupId = grpRows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, joined_at, rotation_order)
         values
           ($1, $2, 'owner', now() - interval '3 days', 1),
           ($1, $3, 'member', now() - interval '2 days', 2),
           ($1, $4, 'member', now() - interval '1 day', 3)`,
        [groupId, userA, userB, userC],
      );

      // Start Round 1 and have userA pick album1 so the round is OPEN.
      await impersonateAuthenticated(db, userA);
      const { rows: startRows } = await db.query<{ start_rounds: string }>(
        `select public.start_rounds($1)`,
        [groupId],
      );
      const round1Id = startRows[0]!.start_rounds;
      await db.query(`select * from public.pick_round_album($1, $2)`, [round1Id, album1]);

      // User A deletes their own account while Round 1 is open.
      await db.query(`select public.delete_own_account()`);
      await resetRole(db);

      // Round 1 stays open with album intact, picker_id = NULL, picker_rotation_order preserved.
      const { rows: r1Rows } = await db.query<{
        album_id: string | null;
        picker_id: string | null;
        picker_rotation_order: number | null;
        still_open: boolean;
      }>(
        `select album_id, picker_id, picker_rotation_order, (closes_at > now()) as still_open
         from public.rounds where id = $1`,
        [round1Id],
      );
      expect(r1Rows).toEqual([
        {
          album_id: album1,
          picker_id: null,
          picker_rotation_order: 1,
          still_open: true,
        },
      ]);

      // round_opened notification in userB's inbox survives with picker metadata scrubbed.
      const { rows: openedNotif } = await db.query<{ payload: Record<string, unknown> }>(
        `select payload from public.notifications
         where user_id = $1 and kind = 'round_opened' and payload->>'round_id' = $2`,
        [userB, round1Id],
      );
      expect(openedNotif).toHaveLength(1);
      expect(openedNotif[0]!.payload.picker_id).toBeUndefined();
      expect(openedNotif[0]!.payload.picker_display_name).toBeUndefined();

      // Remaining member B can still check round progress and advance once closes_at passes.
      await impersonateAuthenticated(db, userB);
      const progress = await db.query<{ user_id: string }>(
        `select user_id from public.round_progress($1)`,
        [round1Id],
      );
      expect(progress.rows.map((row) => row.user_id)).toEqual([userB, userC]);

      // Simulate Round 1 closing and verify Round 2 assigns picker to userB (rotation_order 2).
      await resetRole(db);
      await db.query(
        `update public.rounds
         set opens_at = now() - interval '2 hours',
             closes_at = now() - interval '1 minute'
         where id = $1`,
        [round1Id],
      );

      await impersonateAuthenticated(db, userB);
      const { rows: nextRows } = await db.query<{ advance_group_rounds: string }>(
        `select public.advance_group_rounds($1)`,
        [groupId],
      );
      const round2Id = nextRows[0]!.advance_group_rounds;
      expect(round2Id).not.toBe(round1Id);

      await resetRole(db);
      const { rows: r2Rows } = await db.query<{
        number: number;
        picker_id: string | null;
        picker_rotation_order: number | null;
      }>(`select number, picker_id, picker_rotation_order from public.rounds where id = $1`, [
        round2Id,
      ]);
      expect(r2Rows).toEqual([
        {
          number: 2,
          picker_id: userB,
          picker_rotation_order: 2,
        },
      ]);
    });
  });
});
