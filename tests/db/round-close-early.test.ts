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
  await client.query('savepoint sp_expect_err');
  let caught: unknown = null;
  try {
    await client.query(sql, params);
  } catch (error) {
    caught = error;
  } finally {
    await client.query('rollback to savepoint sp_expect_err');
    await client.query('release savepoint sp_expect_err');
  }

  expect(caught).toBeTruthy();
  const message = caught instanceof Error ? caught.message : String(caught);
  expect(message).toMatch(pattern);
}

async function createThrowawayUser(db: Client, prefix: string): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const username = `${prefix}_${suffix}`.toLowerCase();
  const email = `${username}@example.test`;

  await db.query(
    `insert into auth.users (
       instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
       raw_app_meta_data, raw_user_meta_data, created_at, updated_at
     ) values (
       '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated',
       $2, '', now(), '{"provider":"email","providers":["email"]}'::jsonb,
       jsonb_build_object('full_name', $3::text), now(), now()
     )`,
    [id, email, `User ${prefix}`],
  );

  await db.query(`update public.profiles set username = $2, display_name = $3 where id = $1`, [
    id,
    username,
    `User ${prefix}`,
  ]);

  return id;
}

async function createThrowawayAlbum(db: Client, title: string): Promise<string> {
  const deezerId = 8_000_000_000 + Math.floor(Math.random() * 900_000_000);
  const res = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, track_count)
     values ($1, $2, 'Artista Teste', 2024, 10)
     returning id`,
    [deezerId, title],
  );
  return res.rows[0]!.id;
}

describe.skipIf(!DB_URL)('Round close early RPC and automatic 24h cap trigger', () => {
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

  it('allows the picker to close an open round early, sets closed_early_by, emits deduped round_revealed, skips closing reminders, and creates the next round', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'ce_own');
      const picker = await createThrowawayUser(db, 'ce_pck');
      const member = await createThrowawayUser(db, 'ce_mem');
      const albumId = await createThrowawayAlbum(db, 'Disco Picker Close');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Close Picker', $1, true) returning id`,
        [owner],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
        [groupId, owner, picker, member],
      );

      const roundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 2, now() - interval '1 day', now() - interval '2 hours', now() + interval '5 days')
         returning id`,
        [groupId, albumId, picker],
      );
      const roundId = roundRes.rows[0]!.id;

      // Picker (regular member role, but picker_id = picker) closes the round early.
      await impersonateAuthenticated(db, picker);
      await db.query(`select public.close_round_early($1)`, [roundId]);
      await resetRole(db);

      const updatedRound = await db.query<{
        closed_early_by: string | null;
        is_closed: boolean;
      }>(
        `select closed_early_by, (closes_at <= now()) as is_closed
         from public.rounds where id = $1`,
        [roundId],
      );
      expect(updatedRound.rows[0]?.closed_early_by).toBe(picker);
      expect(updatedRound.rows[0]?.is_closed).toBe(true);

      // Next round (Round 2) was created for the next member in rotation (member, rotation 3).
      const nextRound = await db.query<{
        number: number;
        picker_id: string | null;
        album_id: string | null;
      }>(
        `select number, picker_id, album_id
         from public.rounds
         where group_id = $1 and number = 2`,
        [groupId],
      );
      expect(nextRound.rows).toHaveLength(1);
      expect(nextRound.rows[0]?.picker_id).toBe(member);
      expect(nextRound.rows[0]?.album_id).toBeNull();

      // round_revealed inserted once per member (3 members).
      const revealedBefore = await db.query<{ user_id: string }>(
        `select user_id
         from public.notifications
         where kind = 'round_revealed' and payload->>'round_id' = $1
         order by user_id`,
        [roundId],
      );
      expect(revealedBefore.rows).toHaveLength(3);
      expect(new Set(revealedBefore.rows.map((r) => r.user_id))).toEqual(
        new Set([owner, picker, member]),
      );

      // Calling send_round_reminders() after closing must NOT duplicate round_revealed
      // and must NOT send round_closing_soon.
      await db.query(`select public.send_round_reminders()`);

      const revealedAfter = await db.query<{ user_id: string }>(
        `select user_id
         from public.notifications
         where kind = 'round_revealed' and payload->>'round_id' = $1`,
        [roundId],
      );
      expect(revealedAfter.rows).toHaveLength(3);

      const closingReminders = await db.query<{ id: string }>(
        `select id
         from public.notifications
         where kind = 'round_closing_soon' and payload->>'round_id' = $1`,
        [roundId],
      );
      expect(closingReminders.rows).toHaveLength(0);
    });
  });

  it('allows a group admin (who is not the picker) to close an open round early', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'ca_own');
      const admin = await createThrowawayUser(db, 'ca_adm');
      const picker = await createThrowawayUser(db, 'ca_pck');
      const albumId = await createThrowawayAlbum(db, 'Disco Admin Close');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Close Admin', $1, true) returning id`,
        [owner],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'admin', 2), ($1, $4, 'member', 3)`,
        [groupId, owner, admin, picker],
      );

      const roundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 3, now() - interval '1 day', now() - interval '1 hour', now() + interval '5 days')
         returning id`,
        [groupId, albumId, picker],
      );
      const roundId = roundRes.rows[0]!.id;

      await impersonateAuthenticated(db, admin);
      await db.query(`select public.close_round_early($1)`, [roundId]);
      await resetRole(db);

      const updated = await db.query<{ closed_early_by: string | null; is_closed: boolean }>(
        `select closed_early_by, (closes_at <= now()) as is_closed
         from public.rounds where id = $1`,
        [roundId],
      );
      expect(updated.rows[0]?.closed_early_by).toBe(admin);
      expect(updated.rows[0]?.is_closed).toBe(true);

      // Wraps rotation from 3 back to 1 (owner).
      const nextRound = await db.query<{ number: number; picker_id: string }>(
        `select number, picker_id from public.rounds where group_id = $1 and number = 2`,
        [groupId],
      );
      expect(nextRound.rows).toHaveLength(1);
      expect(nextRound.rows[0]?.picker_id).toBe(owner);
    });
  });

  it('rejects regular non-picker members, non-members, anon, closed rounds, awaiting-pick rounds, and not-yet-opened rounds', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'cr_own');
      const member = await createThrowawayUser(db, 'cr_mem');
      const outsider = await createThrowawayUser(db, 'cr_out');
      const albumId = await createThrowawayAlbum(db, 'Disco Reject');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Close Reject', $1, true) returning id`,
        [owner],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, owner, member],
      );

      // Closed Round 1
      const closedRoundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() - interval '10 days', now() - interval '8 days', now() - interval '1 day')
         returning id`,
        [groupId, albumId, owner],
      );
      const closedRoundId = closedRoundRes.rows[0]!.id;

      // Open Round 2
      const openRoundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 2, $2, $3, 1, now() - interval '1 day', now() - interval '2 hours', now() + interval '5 days')
         returning id`,
        [groupId, albumId, owner],
      );
      const openRoundId = openRoundRes.rows[0]!.id;

      // Anon cannot execute close_round_early
      await impersonateAnon(db);
      await expectQueryError(
        db,
        `select public.close_round_early($1)`,
        [openRoundId],
        /permission denied/i,
      );
      await resetRole(db);

      // Non-member gets not_a_member
      await impersonateAuthenticated(db, outsider);
      await expectQueryError(
        db,
        `select public.close_round_early($1)`,
        [openRoundId],
        /not_a_member/i,
      );
      await resetRole(db);

      // Regular member (not picker, not admin) gets not_authorized
      await impersonateAuthenticated(db, member);
      await expectQueryError(
        db,
        `select public.close_round_early($1)`,
        [openRoundId],
        /not_authorized/i,
      );
      await resetRole(db);

      // Already closed round cannot be closed again
      await impersonateAuthenticated(db, owner);
      await expectQueryError(
        db,
        `select public.close_round_early($1)`,
        [closedRoundId],
        /round_already_closed/i,
      );
      await resetRole(db);

      // Round with opens_at = now() is rejected instead of writing a future closes_at
      await db.query(`update public.rounds set opens_at = now() where id = $1`, [openRoundId]);
      await impersonateAuthenticated(db, owner);
      await expectQueryError(
        db,
        `select public.close_round_early($1)`,
        [openRoundId],
        /round_not_open/i,
      );
      await resetRole(db);

      // Close open round cleanly, creating awaiting-pick Round 3, then try to close Round 3
      await db.query(
        `update public.rounds set opens_at = now() - interval '1 hour' where id = $1`,
        [openRoundId],
      );
      await impersonateAuthenticated(db, owner);
      await db.query(`select public.close_round_early($1)`, [openRoundId]);
      await resetRole(db);

      const awaitingRes = await db.query<{ id: string }>(
        `select id from public.rounds where group_id = $1 and number = 3`,
        [groupId],
      );
      const awaitingRoundId = awaitingRes.rows[0]!.id;

      await impersonateAuthenticated(db, owner);
      await expectQueryError(
        db,
        `select public.close_round_early($1)`,
        [awaitingRoundId],
        /round_not_open/i,
      );
      await resetRole(db);
    });
  });

  it('automatically sets all_rated_at and caps closes_at at <= now + 24h when the last member rates, without shortening prematurely or extending shorter deadlines', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'ar_ali');
      const bob = await createThrowawayUser(db, 'ar_bob');
      const carol = await createThrowawayUser(db, 'ar_car');
      const dave = await createThrowawayUser(db, 'ar_dav');
      const albumId = await createThrowawayAlbum(db, 'Disco All Rated');

      // Group A: 3 members (alice, bob, carol), round closes in 5 days
      const groupARes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Auto A', $1, true) returning id`,
        [alice],
      );
      const groupAId = groupARes.rows[0]!.id;
      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
        [groupAId, alice, bob, carol],
      );

      // Group B: 2 members (alice, carol), round closes in 6 hours (already < 24h!)
      const groupBRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Auto B', $1, true) returning id`,
        [alice],
      );
      const groupBId = groupBRes.rows[0]!.id;
      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupBId, alice, carol],
      );

      const roundARes = await db.query<{ id: string; closes_at: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '2 days', now() + interval '5 days')
         returning id, closes_at::text`,
        [groupAId, albumId, alice],
      );
      const roundAId = roundARes.rows[0]!.id;
      const originalRoundAClosesAt = roundARes.rows[0]!.closes_at;

      const roundBRes = await db.query<{ id: string; closes_at: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '6 days', now() + interval '6 hours')
         returning id, closes_at::text`,
        [groupBId, albumId, alice],
      );
      const roundBId = roundBRes.rows[0]!.id;
      const originalRoundBClosesAt = roundBRes.rows[0]!.closes_at;

      // Alice rates: Group A is 1/3, Group B is 1/2 -> neither should change.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.5)`, [
        alice,
        albumId,
      ]);

      let checkA = await db.query<{ all_rated_at: string | null; closes_at: string }>(
        `select all_rated_at::text, closes_at::text from public.rounds where id = $1`,
        [roundAId],
      );
      const checkB = await db.query<{ all_rated_at: string | null; closes_at: string }>(
        `select all_rated_at::text, closes_at::text from public.rounds where id = $1`,
        [roundBId],
      );
      expect(checkA.rows[0]?.all_rated_at).toBeNull();
      expect(checkA.rows[0]?.closes_at).toBe(originalRoundAClosesAt);
      expect(checkB.rows[0]?.all_rated_at).toBeNull();
      expect(checkB.rows[0]?.closes_at).toBe(originalRoundBClosesAt);

      // Bob rates: Group A is 2/3 -> still missing Carol, nothing changes.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.0)`, [
        bob,
        albumId,
      ]);
      checkA = await db.query<{ all_rated_at: string | null; closes_at: string }>(
        `select all_rated_at::text, closes_at::text from public.rounds where id = $1`,
        [roundAId],
      );
      expect(checkA.rows[0]?.all_rated_at).toBeNull();
      expect(checkA.rows[0]?.closes_at).toBe(originalRoundAClosesAt);

      // Carol rates: completes BOTH Group A (3/3) and Group B (2/2)!
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 9.0)`, [
        carol,
        albumId,
      ]);

      const afterA = await db.query<{
        all_rated_at: string | null;
        within_24h: boolean;
        still_open: boolean;
      }>(
        `select
           all_rated_at::text,
           (closes_at <= now() + interval '24 hours') as within_24h,
           (closes_at > now()) as still_open
         from public.rounds where id = $1`,
        [roundAId],
      );
      expect(afterA.rows[0]?.all_rated_at).not.toBeNull();
      expect(afterA.rows[0]?.within_24h).toBe(true);
      expect(afterA.rows[0]?.still_open).toBe(true);

      // Group B already had closes_at = now + 6h (< 24h): all_rated_at is set, closes_at is NOT extended.
      const afterB = await db.query<{
        all_rated_at: string | null;
        closes_at: string;
        not_extended: boolean;
      }>(
        `select
           all_rated_at::text,
           closes_at::text,
           (closes_at <= now() + interval '6 hours') as not_extended
         from public.rounds where id = $1`,
        [roundBId],
      );
      expect(afterB.rows[0]?.all_rated_at).not.toBeNull();
      expect(afterB.rows[0]?.closes_at).toBe(originalRoundBClosesAt);
      expect(afterB.rows[0]?.not_extended).toBe(true);

      // A new member joining afterwards does NOT reopen or clear all_rated_at, and deleting a review does NOT extend closes_at.
      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'member', 4)`,
        [groupAId, dave],
      );
      await db.query(`delete from public.reviews where user_id = $1 and album_id = $2`, [
        carol,
        albumId,
      ]);

      const finalA = await db.query<{ all_rated_at: string | null; within_24h: boolean }>(
        `select all_rated_at::text, (closes_at <= now() + interval '24 hours') as within_24h
         from public.rounds where id = $1`,
        [roundAId],
      );
      expect(finalA.rows[0]?.all_rated_at).toBe(afterA.rows[0]?.all_rated_at);
      expect(finalA.rows[0]?.within_24h).toBe(true);
    });
  });
  it('caps closes_at at pick time when every member already rated the picked album', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pk_ali');
      const bob = await createThrowawayUser(db, 'pk_bob');
      const ratedAlbum = await createThrowawayAlbum(db, 'Disco Ja Avaliado');
      const halfRatedAlbum = await createThrowawayAlbum(db, 'Disco Meio Avaliado');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Pick', $1, true) returning id`,
        [alice],
      );
      const groupId = groupRes.rows[0]!.id;
      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, alice, bob],
      );
      await db.query(
        `insert into public.reviews (user_id, album_id, score)
         values ($1, $3, 8.0), ($2, $3, 6.5), ($1, $4, 7.0)`,
        [alice, bob, ratedAlbum, halfRatedAlbum],
      );

      // Partially rated album: picking it keeps the full duration.
      const r1 = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, picker_id, picker_rotation_order, picker_deadline)
         values ($1, 1, $2, 1, now() + interval '1 day') returning id`,
        [groupId, alice],
      );
      const half = await db.query<{ all_rated_at: string | null; full: boolean }>(
        `update public.rounds
         set album_id = $2, opens_at = now(), closes_at = now() + interval '7 days'
         where id = $1
         returning all_rated_at::text, (closes_at = now() + interval '7 days') as full`,
        [r1.rows[0]!.id, halfRatedAlbum],
      );
      expect(half.rows[0]?.all_rated_at).toBeNull();
      expect(half.rows[0]?.full).toBe(true);

      // Close it so the next round can be created, then pick an album everyone already rated.
      await db.query(
        `update public.rounds set opens_at = now() - interval '2 days', closes_at = now() - interval '1 day' where id = $1`,
        [r1.rows[0]!.id],
      );
      const r2 = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, picker_id, picker_rotation_order, picker_deadline)
         values ($1, 2, $2, 2, now() + interval '1 day') returning id`,
        [groupId, bob],
      );
      const full = await db.query<{ all_rated_at: string | null; capped: boolean; open: boolean }>(
        `update public.rounds
         set album_id = $2, opens_at = now(), closes_at = now() + interval '7 days'
         where id = $1
         returning all_rated_at::text,
           (closes_at = now() + interval '24 hours') as capped,
           (closes_at > opens_at) as open`,
        [r2.rows[0]!.id, ratedAlbum],
      );
      expect(full.rows[0]?.all_rated_at).not.toBeNull();
      expect(full.rows[0]?.capped).toBe(true);
      expect(full.rows[0]?.open).toBe(true);
    });
  });
});
