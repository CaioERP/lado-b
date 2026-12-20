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

interface RoundFixture {
  alice: string;
  bob: string;
  carol: string;
  groupId: string;
  albumId: string;
  roundId: string;
}

/**
 * Group of three where Alice has already rated the round's album and Bob and Carol have not.
 * The round starts far from any reminder window; tests move opens_at/closes_at with `setWindow`.
 */
async function createRound(db: Client, prefix: string): Promise<RoundFixture> {
  const alice = await createThrowawayUser(db, `${prefix}_a`);
  const bob = await createThrowawayUser(db, `${prefix}_b`);
  const carol = await createThrowawayUser(db, `${prefix}_c`);
  const albumId = await createThrowawayAlbum(db, `Disco ${prefix}`);

  const groupRes = await db.query<{ id: string }>(
    `insert into public.groups (name, owner_id, rounds_enabled)
     values ($1, $2, true) returning id`,
    [`Grupo ${prefix}`, alice],
  );
  const groupId = groupRes.rows[0]!.id;

  await db.query(
    `insert into public.group_members (group_id, user_id, role, rotation_order)
     values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
    [groupId, alice, bob, carol],
  );

  await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 9.0)`, [
    alice,
    albumId,
  ]);

  const roundRes = await db.query<{ id: string }>(
    `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
     values ($1, 1, $2, $3, 1, now() + interval '1 day', now() - interval '1 hour', now() + interval '30 days')
     returning id`,
    [groupId, albumId, alice],
  );

  return { alice, bob, carol, groupId, albumId, roundId: roundRes.rows[0]!.id };
}

/** now() is frozen inside the transaction, so shift the round instead of the clock. */
async function setWindow(
  db: Client,
  roundId: string,
  lengthHours: number,
  closesInHours: number,
): Promise<void> {
  await db.query(
    `update public.rounds
        set closes_at = now() + $2::numeric * interval '1 hour',
            opens_at = now() + ($2::numeric - $3::numeric) * interval '1 hour'
      where id = $1`,
    [roundId, closesInHours, lengthHours],
  );
}

interface ReminderRow {
  user_id: string;
  dedupe_key: string;
  stage: string | null;
  payload: Record<string, unknown>;
}

async function reminderRows(db: Client, roundId: string): Promise<ReminderRow[]> {
  const res = await db.query<ReminderRow>(
    `select user_id, dedupe_key, payload->>'reminder_stage' as stage, payload
       from public.notifications
      where kind = 'round_closing_soon' and payload->>'round_id' = $1
      order by dedupe_key asc, user_id asc`,
    [roundId],
  );
  return res.rows;
}

/** Runs the scheduler on a clean slate for this round and returns the stages that were inserted. */
async function stagesAt(
  db: Client,
  roundId: string,
  lengthHours: number,
  closesInHours: number,
): Promise<string[]> {
  await db.query(`delete from public.notifications where payload->>'round_id' = $1`, [roundId]);
  await setWindow(db, roundId, lengthHours, closesInHours);
  await db.query(`select public.send_round_reminders()`);
  const rows = await reminderRows(db, roundId);
  return [...new Set(rows.map((row) => row.stage ?? 'none'))].sort();
}

describe.skipIf(!DB_URL)('Staged round_closing_soon reminders in send_round_reminders()', () => {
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

  it('10-day round: mid at 5 days left, 48h, 24h and 3h, with quiet gaps in between', async () => {
    await withRollback(client, async (db) => {
      const { roundId } = await createRound(db, 'st10');
      const length = 10 * 24;

      const cases: Array<[closesInHours: number, expected: string[]]> = [
        [130, []], // more than 5 days left
        [119, ['mid']], // 5 days left
        [100, ['mid']],
        [59, []], // between the mid and the 48h reminder
        [47, ['48h']],
        [25, ['48h']],
        [23, ['24h']],
        [3.5, ['24h']],
        [2.5, ['3h']], // inside the last 3h only the last call fires
        [0.5, ['3h']],
      ];

      for (const [closesInHours, expected] of cases) {
        expect(
          await stagesAt(db, roundId, length, closesInHours),
          `closes in ${closesInHours}h`,
        ).toEqual(expected);
      }

      // Closed rounds get no closing reminder.
      expect(await stagesAt(db, roundId, length, -1)).toEqual([]);
    });
  });

  it('2-day round: no mid and no 48h, only 24h and 3h', async () => {
    await withRollback(client, async (db) => {
      const { roundId } = await createRound(db, 'st2');
      const length = 2 * 24;

      const cases: Array<[closesInHours: number, expected: string[]]> = [
        [47, []],
        [30, []],
        [23, ['24h']],
        [2, ['3h']],
      ];

      for (const [closesInHours, expected] of cases) {
        expect(
          await stagesAt(db, roundId, length, closesInHours),
          `closes in ${closesInHours}h`,
        ).toEqual(expected);
      }
    });
  });

  it('mid fires at floor(D/2) whole days left and only for rounds of 7+ days', async () => {
    await withRollback(client, async (db) => {
      const { roundId } = await createRound(db, 'stmid');

      // 3-day and 6-day rounds never get a mid reminder.
      expect(await stagesAt(db, roundId, 72, 47)).toEqual([]); // 3 days: not longer than 72h, so no 48h either
      expect(await stagesAt(db, roundId, 6 * 24, 71)).toEqual([]);
      expect(await stagesAt(db, roundId, 6 * 24, 47)).toEqual(['48h']);

      // 7 days (D = 7): mid at 3 days left, not before.
      expect(await stagesAt(db, roundId, 7 * 24, 73)).toEqual([]);
      expect(await stagesAt(db, roundId, 7 * 24, 71.75)).toEqual(['mid']);

      // 7 days and 20 hours is still D = 7.
      expect(await stagesAt(db, roundId, 7 * 24 + 20, 73)).toEqual([]);
      expect(await stagesAt(db, roundId, 7 * 24 + 20, 71.75)).toEqual(['mid']);

      // 8 days (D = 8): mid at 4 days left.
      expect(await stagesAt(db, roundId, 8 * 24, 97)).toEqual([]);
      expect(await stagesAt(db, roundId, 8 * 24, 95)).toEqual(['mid']);

      // 30 days (D = 30): mid at 15 days left.
      expect(await stagesAt(db, roundId, 30 * 24, 15 * 24 + 1)).toEqual([]);
      expect(await stagesAt(db, roundId, 30 * 24, 15 * 24 - 1)).toEqual(['mid']);
    });
  });

  it('only unrated members get reminders, each stage once, and the payload carries the stage', async () => {
    await withRollback(client, async (db) => {
      const { alice, bob, carol, groupId, albumId, roundId } = await createRound(db, 'stded');
      const length = 10 * 24;

      // mid: Bob and Carol (Alice already rated). Running twice must not add rows.
      await setWindow(db, roundId, length, 119);
      await db.query(`select public.send_round_reminders()`);
      await db.query(`select public.send_round_reminders()`);
      let rows = await reminderRows(db, roundId);
      expect(rows.map((r) => [r.user_id, r.dedupe_key].join('|')).sort()).toEqual(
        [bob, carol].map((user) => `${user}|round:${roundId}:mid`).sort(),
      );
      expect(rows.some((r) => r.user_id === alice)).toBe(false);

      const payload = rows[0]!.payload;
      expect(payload).toMatchObject({
        round_id: roundId,
        round_number: 1,
        group_id: groupId,
        group_name: 'Grupo stded',
        album_id: albumId,
        album_title: 'Disco stded',
        reminder_stage: 'mid',
      });
      expect(typeof payload.closes_at).toBe('string');

      // Bob rates after the mid reminder -> only Carol gets the 48h one.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.5)`, [
        bob,
        albumId,
      ]);
      await setWindow(db, roundId, length, 47);
      await db.query(`select public.send_round_reminders()`);
      await db.query(`select public.send_round_reminders()`);
      rows = await reminderRows(db, roundId);
      expect(rows.filter((r) => r.stage === '48h').map((r) => r.user_id)).toEqual([carol]);

      // 24h and 3h follow, once each, still only for Carol.
      await setWindow(db, roundId, length, 23);
      await db.query(`select public.send_round_reminders()`);
      await db.query(`select public.send_round_reminders()`);
      await setWindow(db, roundId, length, 2);
      await db.query(`select public.send_round_reminders()`);
      await db.query(`select public.send_round_reminders()`);

      rows = await reminderRows(db, roundId);
      expect(rows.map((r) => [r.user_id, r.dedupe_key].join('|')).sort()).toEqual(
        [
          `${bob}|round:${roundId}:mid`,
          `${carol}|round:${roundId}:mid`,
          `${carol}|round:${roundId}:48h`,
          `${carol}|round:${roundId}`,
          `${carol}|round:${roundId}:3h`,
        ].sort(),
      );
      expect(rows.find((r) => r.dedupe_key === `round:${roundId}`)?.stage).toBe('24h');
    });
  });

  it('keeps the legacy 24h dedupe_key so an already-sent 24h reminder is not sent again', async () => {
    await withRollback(client, async (db) => {
      const { bob, carol, groupId, albumId, roundId } = await createRound(db, 'stleg');

      // Row written by the previous version of the function (no reminder_stage in the payload).
      await db.query(
        `insert into public.notifications (user_id, kind, payload, dedupe_key)
         values ($1, 'round_closing_soon',
                 jsonb_build_object('round_id', $2::uuid, 'round_number', 1, 'group_id', $3::uuid,
                                    'album_id', $4::uuid, 'closes_at', now() + interval '20 hours'),
                 'round:' || $5::text)`,
        [bob, roundId, groupId, albumId, roundId],
      );

      await setWindow(db, roundId, 7 * 24, 20);
      await db.query(`select public.send_round_reminders()`);

      const rows = await reminderRows(db, roundId);
      expect(rows.map((r) => r.user_id).sort()).toEqual([bob, carol].sort());
      expect(rows.filter((r) => r.user_id === bob)).toHaveLength(1);
      expect(rows.find((r) => r.user_id === bob)?.stage).toBeNull();
      expect(rows.find((r) => r.user_id === carol)?.stage).toBe('24h');
    });
  });

  it('skips members who are no longer in the group', async () => {
    await withRollback(client, async (db) => {
      const { bob, carol, groupId, roundId } = await createRound(db, 'stleft');
      await db.query(`delete from public.group_members where group_id = $1 and user_id = $2`, [
        groupId,
        carol,
      ]);

      await setWindow(db, roundId, 10 * 24, 119);
      await db.query(`select public.send_round_reminders()`);
      const rows = await reminderRows(db, roundId);
      expect(rows.map((r) => r.user_id)).toEqual([bob]); // Carol left; Alice already rated
    });
  });
});
