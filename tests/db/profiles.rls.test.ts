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

const AVATAR_PALETTE = new Set([
  '#B9A6FF',
  '#7FB8FF',
  '#F4A6C6',
  '#FFB86B',
  '#FFE07A',
  '#7EE0B8',
  '#9AD1D4',
  '#D7F75B',
]);

if (!DB_URL) {
  console.warn(
    '[db tests] Skipping profiles RLS tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

describe.skipIf(!DB_URL)('profiles RLS and constraints (cloud DB)', () => {
  let client: Client;
  let ninaId: string;
  let rafaId: string;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    const { rows } = await client.query<{ id: string; email: string }>(
      `select id, email from auth.users where email in ($1, $2)`,
      ['nina@ladob.dev', 'rafa@ladob.dev'],
    );

    const byEmail = new Map(rows.map((row) => [row.email.toLowerCase(), row.id]));
    const foundNina = byEmail.get('nina@ladob.dev');
    const foundRafa = byEmail.get('rafa@ladob.dev');

    if (!foundNina || !foundRafa) {
      throw new Error(
        'Seed users nina@ladob.dev and rafa@ladob.dev must exist before running RLS tests. Run `pnpm db:seed`.',
      );
    }

    ninaId = foundNina;
    rafaId = foundRafa;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('allows an authenticated user to read all profiles', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      const { rows } = await db.query<{
        id: string;
        username: string | null;
        display_name: string;
      }>(
        `select id, username::text as username, display_name from public.profiles order by username`,
      );

      expect(rows.length).toBeGreaterThanOrEqual(6);
      const usernames = rows.map((row) => row.username);
      expect(usernames).toEqual(
        expect.arrayContaining(['voce', 'nina', 'rafa', 'bia', 'leo', 'theo']),
      );
    });
  });

  it('allows an authenticated user to update their own display_name', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      const result = await db.query<{ id: string; display_name: string }>(
        `update public.profiles set display_name = $1 where id = $2 returning id, display_name`,
        ['Nina Atualizada', ninaId],
      );

      expect(result.rowCount).toBe(1);
      expect(result.rows[0]?.display_name).toBe('Nina Atualizada');
    });
  });

  it('prevents an authenticated user from updating another user profile (0 rows affected)', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      const updateResult = await db.query(
        `update public.profiles set display_name = $1 where id = $2`,
        ['Hackeado', rafaId],
      );

      expect(updateResult.rowCount).toBe(0);

      const checkResult = await db.query<{ display_name: string }>(
        `select display_name from public.profiles where id = $1`,
        [rafaId],
      );
      expect(checkResult.rows[0]?.display_name).toBe('Rafa');
    });
  });

  it('allows anon read-only access only to public profiles and denies writes', async () => {
    await withRollback(client, async (db) => {
      await db.query('set local role anon');

      const { rows } = await db.query<{ username: string | null; is_public: boolean }>(
        `select username::text as username, is_public from public.profiles`,
      );
      expect(rows.length).toBeGreaterThanOrEqual(1);
      expect(rows.every((row) => row.is_public === true && row.username !== null)).toBe(true);

      await db.query('savepoint sp_anon_update');
      await expect(
        db.query(`update public.profiles set display_name = 'Intruso' where id = $1`, [ninaId]),
      ).rejects.toThrow(/permission denied/i);
      await db.query('rollback to savepoint sp_anon_update');
    });
  });

  it('denies direct insert and delete on profiles for authenticated users', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      await db.query('savepoint sp_insert');
      await expect(
        db.query(`insert into public.profiles (id, display_name) values ($1, $2)`, [
          crypto.randomUUID(),
          'Intruso',
        ]),
      ).rejects.toThrow(/permission denied/i);
      await db.query('rollback to savepoint sp_insert');

      await db.query('savepoint sp_delete');
      await expect(db.query(`delete from public.profiles where id = $1`, [ninaId])).rejects.toThrow(
        /permission denied/i,
      );
      await db.query('rollback to savepoint sp_delete');
    });
  });

  it('rejects invalid usernames (AB, a!b) via format check constraint', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      for (const invalidUsername of ['AB', 'a!b']) {
        await db.query('savepoint sp_username');
        await expect(
          db.query(`update public.profiles set username = $1 where id = $2`, [
            invalidUsername,
            ninaId,
          ]),
        ).rejects.toThrow(/profiles_username_format_check/i);
        await db.query('rollback to savepoint sp_username');
      }
    });
  });

  it('rejects bio longer than 160 characters and accepts 160 characters', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      const validBio = 'a'.repeat(160);
      const validResult = await db.query<{ bio: string }>(
        `update public.profiles set bio = $1 where id = $2 returning bio`,
        [validBio, ninaId],
      );
      expect(validResult.rowCount).toBe(1);
      expect(validResult.rows[0]?.bio.length).toBe(160);

      await db.query('savepoint sp_bio');
      const tooLongBio = 'a'.repeat(161);
      await expect(
        db.query(`update public.profiles set bio = $1 where id = $2`, [tooLongBio, ninaId]),
      ).rejects.toThrow(/profiles_bio_length_check/i);
      await db.query('rollback to savepoint sp_bio');
    });
  });

  it('creates a profile with a palette color via on_auth_user_created trigger when inserting into auth.users', async () => {
    await withRollback(client, async (db) => {
      const newUserId = crypto.randomUUID();
      const email = `trigger-test-${newUserId.slice(0, 8)}@ladob.dev`;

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
          '{"full_name":"Teste Trigger"}'::jsonb,
          now(),
          now()
        )`,
        [newUserId, email],
      );

      const { rows } = await db.query<{
        id: string;
        display_name: string;
        avatar_color: string;
        username: string | null;
      }>(
        `select id, display_name, avatar_color, username::text as username
         from public.profiles
         where id = $1`,
        [newUserId],
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]?.display_name).toBe('Teste Trigger');
      expect(rows[0]?.username).toBeNull();
      expect(AVATAR_PALETTE.has(rows[0]?.avatar_color ?? '')).toBe(true);
    });
  });
});
