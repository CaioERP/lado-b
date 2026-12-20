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

describe.skipIf(!DB_URL)('M8c Web Push schema, RLS, limits, and 3h closing reminder', () => {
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

  it('enforces owner-only RLS, HTTPS check, and max 10 subscriptions per user', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pusha');
      const bob = await createThrowawayUser(db, 'pushb');
      const validP256dh = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1';
      const validAuth = 'tBHItJI5svbpez7KI4CCXg';

      // Anon has zero access
      await impersonateAnon(db);
      await expectQueryError(
        db,
        `select * from public.push_subscriptions`,
        [],
        /permission denied/i,
      );
      await expectQueryError(db, `select * from public.push_preferences`, [], /permission denied/i);

      await resetRole(db);
      await impersonateAuthenticated(db, alice);

      // Non-HTTPS endpoint rejected
      await expectQueryError(
        db,
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
         values ($1, 'http://insecure.example/sub', $2, $3)`,
        [alice, validP256dh, validAuth],
        /push_subscriptions_endpoint_https_check/i,
      );

      // Alice inserts 10 valid subscriptions
      for (let i = 1; i <= 10; i += 1) {
        await db.query(
          `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
           values ($1, $2, $3, $4)`,
          [alice, `https://push.example.test/alice/${alice}/${i}`, validP256dh, validAuth],
        );
      }

      // 11th subscription hits the per-user cap trigger
      await expectQueryError(
        db,
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
         values ($1, $2, $3, $4)`,
        [alice, `https://push.example.test/alice/${alice}/11`, validP256dh, validAuth],
        /push_subscription_limit_exceeded/i,
      );

      // Preferences: valid kinds work, invalid kinds rejected
      await db.query(
        `insert into public.push_preferences (user_id, disabled_kinds) values ($1, array['reaction', 'weekly_retro'])`,
        [alice],
      );
      await expectQueryError(
        db,
        `update public.push_preferences set disabled_kinds = array['bogus_kind'] where user_id = $1`,
        [alice],
        /push_preferences_disabled_kinds_check/i,
      );

      // Bob cannot read or delete Alice's subscriptions or preferences
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const bobSubs = await db.query(
        `select id from public.push_subscriptions where user_id = $1`,
        [alice],
      );
      expect(bobSubs.rows).toHaveLength(0);

      const bobDel = await db.query(
        `delete from public.push_subscriptions where user_id = $1 returning id`,
        [alice],
      );
      expect(bobDel.rows).toHaveLength(0);

      const bobPrefs = await db.query(
        `select user_id from public.push_preferences where user_id = $1`,
        [alice],
      );
      expect(bobPrefs.rows).toHaveLength(0);
    });
  });

  it('emits only the 3h round_closing_soon reminder (no 24h duplicate) for unrated members under 3h left, without breaking notification inserts', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'rem_a');
      const bob = await createThrowawayUser(db, 'rem_b');

      // Give Bob an active push subscription so the AFTER INSERT trigger executes its full check path.
      await db.query(
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
         values ($1, $2, 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1', 'tBHItJI5svbpez7KI4CCXg')`,
        [bob, `https://push.example.test/bob/${bob}`],
      );

      const albumRes = await db.query<{ id: string }>(
        `insert into public.albums (deezer_id, title, artist, year, track_count)
         values ($1, 'Disco 3h', 'Artista', 2024, 10) returning id`,
        [9_900_000 + Math.floor(Math.random() * 100_000)],
      );
      const albumId = albumRes.rows[0]!.id;

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo 3h', $1, true) returning id`,
        [alice],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, alice, bob],
      );

      // Alice already rated; Bob has NOT rated. Round closes in 2 hours.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 9.0)`, [
        alice,
        albumId,
      ]);

      const roundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '1 day', now() - interval '2 days', now() + interval '2 hours')
         returning id`,
        [groupId, albumId, alice],
      );
      const roundId = roundRes.rows[0]!.id;

      await db.query(`select public.send_round_reminders()`);
      await db.query(`select public.send_round_reminders()`); // idempotent

      const closingNotifs = await db.query<{
        user_id: string;
        dedupe_key: string;
        payload: Record<string, unknown>;
      }>(
        `select user_id, dedupe_key, payload
         from public.notifications
         where kind = 'round_closing_soon' and payload->>'round_id' = $1
         order by dedupe_key asc`,
        [roundId],
      );

      // Closing in 2h: the 24h stage stands down so Bob doesn't get two pushes at once.
      expect(closingNotifs.rows).toHaveLength(1);
      expect(closingNotifs.rows.every((r) => r.user_id === bob)).toBe(true);
      expect(closingNotifs.rows.map((r) => r.dedupe_key)).toEqual([`round:${roundId}:3h`]);
      expect(typeof closingNotifs.rows[0]?.payload.closes_at).toBe('string');
      expect(closingNotifs.rows[0]?.payload.reminder_stage).toBe('3h');
    });
  });
});
