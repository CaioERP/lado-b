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
    '[db tests] Skipping M8d admin tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function impersonateAnon(client: Client): Promise<void> {
  await client.query('set local role anon');
  await client.query(`select set_config('request.jwt.claims', '{}', true)`);
}

async function impersonateAuthenticated(client: Client, userId: string): Promise<void> {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
  await client.query('set local role authenticated');
  await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
}

async function impersonateServiceRole(client: Client): Promise<void> {
  await client.query('set local role service_role');
  await client.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
}

async function resetRole(client: Client): Promise<void> {
  await client.query('reset role');
}

async function expectQueryError(
  db: Client,
  savepointName: string,
  sql: string,
  params: unknown[] = [],
): Promise<Error> {
  await db.query(`savepoint ${savepointName}`);
  let caught: unknown = null;
  try {
    await db.query(sql, params);
  } catch (err) {
    caught = err;
  } finally {
    await db.query(`rollback to savepoint ${savepointName}`);
    await db.query(`release savepoint ${savepointName}`);
  }
  expect(caught).toBeInstanceOf(Error);
  return caught as Error;
}

async function createThrowawayUsers(db: Client, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = crypto.randomUUID();
    const suffix = id.slice(0, 8);
    const email = `m8d-admin-${i}-${suffix}@ladob.dev`;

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
      [id, email, JSON.stringify({ full_name: `Admin Test User ${i}` })],
    );
    ids.push(id);
  }
  return ids;
}

describe.skipIf(!DB_URL)('M8d admin RPCs (admin_usage_stats, admin_list_users)', () => {
  let client: Client;
  let ninaId: string;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    const { rows } = await client.query<{ id: string }>(
      `select id from public.profiles where username = 'nina' limit 1`,
    );
    const foundNina = rows[0]?.id;
    if (!foundNina) {
      throw new Error('Seeded profile nina must exist before running M8d admin DB tests.');
    }
    ninaId = foundNina;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('denies execution of admin_usage_stats and admin_list_users to anon and authenticated', async () => {
    await withRollback(client, async (db) => {
      await impersonateAnon(db);

      const anonStatsErr = await expectQueryError(
        db,
        'sp_admin_stats_anon',
        'select public.admin_usage_stats()',
      );
      expect(anonStatsErr.message).toMatch(/permission denied/i);

      const anonListErr = await expectQueryError(
        db,
        'sp_admin_list_anon',
        'select * from public.admin_list_users(20, 0)',
      );
      expect(anonListErr.message).toMatch(/permission denied/i);

      await resetRole(db);
      await impersonateAuthenticated(db, ninaId);

      const authStatsErr = await expectQueryError(
        db,
        'sp_admin_stats_auth',
        'select public.admin_usage_stats()',
      );
      expect(authStatsErr.message).toMatch(/permission denied/i);

      const authListErr = await expectQueryError(
        db,
        'sp_admin_list_auth',
        'select * from public.admin_list_users(20, 0)',
      );
      expect(authListErr.message).toMatch(/permission denied/i);
    });
  });

  it('returns the expected jsonb shape from admin_usage_stats for service_role', async () => {
    await withRollback(client, async (db) => {
      await impersonateServiceRole(db);

      const { rows } = await db.query<{ stats: Record<string, unknown> }>(
        'select public.admin_usage_stats() as stats',
      );

      expect(rows).toHaveLength(1);
      const stats = rows[0]!.stats;

      expect(stats).toMatchObject({
        overview: {
          total_users: expect.any(Number),
          new_users_7d: expect.any(Number),
          new_users_30d: expect.any(Number),
          active_users_7d: expect.any(Number),
          active_users_30d: expect.any(Number),
        },
        funnel: {
          signed_up: expect.any(Number),
          with_username: expect.any(Number),
          in_a_group: expect.any(Number),
          rated_1_plus: expect.any(Number),
          rated_5_plus: expect.any(Number),
        },
        groups: {
          total: expect.any(Number),
          avg_members: expect.any(Number),
          active_30d: expect.any(Number),
          with_rounds_enabled: expect.any(Number),
          invites_created: expect.any(Number),
          invites_accepted: expect.any(Number),
        },
        rounds: {
          open_now: expect.any(Number),
          closed: expect.any(Number),
          awaiting_pick: expect.any(Number),
        },
        reviews: {
          total: expect.any(Number),
          last_7d: expect.any(Number),
          avg_per_active_user_30d: expect.any(Number),
          pct_with_text: expect.any(Number),
          track_ratings_total: expect.any(Number),
        },
        social: {
          follows: expect.any(Number),
          comments: expect.any(Number),
          reactions: expect.any(Number),
          listen_queue_items: expect.any(Number),
        },
        discovery: expect.objectContaining({
          known: expect.any(Number),
          dislike: expect.any(Number),
        }),
        storage: {
          db_size_bytes: expect.any(Number),
          limit_bytes: 524_288_000,
        },
      });

      const weekly = stats.weekly as Array<{
        week_start: string;
        new_users: number;
        reviews: number;
      }>;
      expect(Array.isArray(weekly)).toBe(true);
      expect(weekly).toHaveLength(12);
      for (let i = 1; i < weekly.length; i += 1) {
        expect(weekly[i]!.week_start > weekly[i - 1]!.week_start).toBe(true);
      }

      const topAlbums = stats.top_albums as Array<Record<string, unknown>>;
      expect(Array.isArray(topAlbums)).toBe(true);
      expect(topAlbums.length).toBeLessThanOrEqual(5);

      const topGenres = stats.top_genres as Array<Record<string, unknown>>;
      expect(Array.isArray(topGenres)).toBe(true);
      expect(topGenres.length).toBeLessThanOrEqual(5);
    });
  });

  it('clamps page_size > 20 to 20, handles negative offset, and never exposes email', async () => {
    await withRollback(client, async (db) => {
      // Ensure at least 25 profiles exist inside the rolled-back transaction.
      await createThrowawayUsers(db, 22);

      await impersonateServiceRole(db);

      const res = await db.query<Record<string, unknown>>(
        'select * from public.admin_list_users(50, -10)',
      );

      expect(res.rows).toHaveLength(20);

      const firstRow = res.rows[0]!;
      const columnNames = Object.keys(firstRow);
      expect(columnNames).toEqual([
        'user_id',
        'display_name',
        'username',
        'avatar_url',
        'avatar_color',
        'created_at',
        'last_activity_at',
        'review_count',
        'group_count',
        'total_count',
      ]);
      expect(columnNames).not.toContain('email');
      expect(JSON.stringify(res.rows)).not.toContain('@ladob.dev');

      const totalCount = Number(firstRow.total_count);
      expect(totalCount).toBeGreaterThanOrEqual(22);

      // page_size <= 0 clamps to 1
      const minClampRes = await db.query<Record<string, unknown>>(
        'select * from public.admin_list_users(0, 0)',
      );
      expect(minClampRes.rows).toHaveLength(1);
    });
  });
});
