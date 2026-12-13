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
    '[db tests] Skipping M8a top_albums_mode tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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
  await client.query(`select set_config('request.jwt.claims', '', true)`);
}

async function impersonateAuthenticated(client: Client, userId: string): Promise<void> {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
  await client.query('set local role authenticated');
  await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
}

async function resetRole(client: Client): Promise<void> {
  await client.query('reset role');
}

describe.skipIf(!DB_URL)('M8a profiles.top_albums_mode migration and RLS', () => {
  let client: Client;
  let voceId: string;
  let biaId: string;
  let ninaId: string;
  let acabouChorareId: string;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    const { rows: users } = await client.query<{ id: string; username: string }>(
      `select id, username::text as username
       from public.profiles
       where username in ('voce', 'bia', 'nina')`,
    );
    const byUsername = new Map(users.map((row) => [row.username.toLowerCase(), row.id]));
    const foundVoce = byUsername.get('voce');
    const foundBia = byUsername.get('bia');
    const foundNina = byUsername.get('nina');

    if (!foundVoce || !foundBia || !foundNina) {
      throw new Error('Seeded profiles voce, bia, and nina must exist before running DB tests.');
    }

    voceId = foundVoce;
    biaId = foundBia;
    ninaId = foundNina;

    const { rows: roundRows } = await client.query<{ album_id: string }>(
      `select r.album_id
       from public.rounds r
       join public.groups g on g.id = r.group_id
       join public.albums a on a.id = r.album_id
       where g.name = 'Domingo de Disco'
         and r.number = 5
         and a.title ilike '%Acabou Chorare%'
         and r.opens_at <= now()
         and now() < r.closes_at`,
    );
    if (!roundRows[0]) {
      throw new Error('Seeded open Round 5 (Acabou Chorare) must exist.');
    }
    acabouChorareId = roundRows[0].album_id;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('defaults top_albums_mode to auto and backfills profiles with existing profile_top_albums rows to manual', async () => {
    const colMeta = await client.query<{
      column_default: string | null;
      is_nullable: string;
    }>(
      `select column_default, is_nullable
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'profiles'
         and column_name = 'top_albums_mode'`,
    );

    expect(colMeta.rows).toHaveLength(1);
    expect(colMeta.rows[0]!.is_nullable).toBe('NO');
    expect(colMeta.rows[0]!.column_default).toContain("'auto'");

    // Every profile with existing rows in profile_top_albums should be 'manual',
    // and seeded 'voce' (0 manual picks) should be 'auto'.
    const { rows: profileStates } = await client.query<{
      username: string;
      top_albums_mode: string;
      manual_count: number;
    }>(
      `select
         p.username::text as username,
         p.top_albums_mode,
         (select count(*)::int from public.profile_top_albums t where t.user_id = p.id) as manual_count
       from public.profiles p
       where p.username in ('voce', 'nina', 'rafa', 'bia', 'leo', 'theo')
       order by p.username`,
    );

    const byUsername = new Map(profileStates.map((row) => [row.username.toLowerCase(), row]));
    expect(byUsername.get('voce')?.manual_count).toBe(0);
    expect(byUsername.get('voce')?.top_albums_mode).toBe('auto');

    for (const curatedUser of ['nina', 'rafa', 'bia', 'leo', 'theo']) {
      const row = byUsername.get(curatedUser);
      expect(row?.manual_count).toBeGreaterThan(0);
      expect(row?.top_albums_mode).toBe('manual');
    }
  });

  it('enforces the CHECK constraint and lets owners update while anon can read public profiles only', async () => {
    await withRollback(client, async (db) => {
      // 1. Anon can read top_albums_mode on public profiles (both 'auto' and 'manual').
      await impersonateAnon(db);
      const anonPublic = await db.query<{ username: string; top_albums_mode: string }>(
        `select username::text as username, top_albums_mode
         from public.profiles
         where id in ($1, $2)
         order by username`,
        [biaId, voceId],
      );
      expect(anonPublic.rows).toEqual([
        { username: 'bia', top_albums_mode: 'manual' },
        { username: 'voce', top_albums_mode: 'auto' },
      ]);

      // 2. Anon auto Top 4 query on Bia automatically excludes open-round Acabou Chorare.
      const anonAutoTop4 = await db.query<{ album_id: string; score: string }>(
        `select album_id, score::text as score
         from public.reviews
         where user_id = $1
         order by score desc, created_at desc, album_id asc
         limit 4`,
        [biaId],
      );
      expect(anonAutoTop4.rows).toHaveLength(4);
      expect(anonAutoTop4.rows.some((r) => r.album_id === acabouChorareId)).toBe(false);

      // 3. Owner (Bia) can update her own top_albums_mode and cannot set an invalid value.
      await resetRole(db);
      await impersonateAuthenticated(db, biaId);

      const updated = await db.query<{ top_albums_mode: string }>(
        `update public.profiles
         set top_albums_mode = 'auto'
         where id = $1
         returning top_albums_mode`,
        [biaId],
      );
      expect(updated.rowCount).toBe(1);
      expect(updated.rows[0]!.top_albums_mode).toBe('auto');

      await db.query('savepoint sp_invalid_mode');
      let checkError: unknown = null;
      try {
        await db.query(
          `update public.profiles set top_albums_mode = 'invalid' where id = $1`,
          [biaId],
        );
      } catch (err) {
        checkError = err;
      } finally {
        await db.query('rollback to savepoint sp_invalid_mode');
        await db.query('release savepoint sp_invalid_mode');
      }
      expect(checkError).toBeInstanceOf(Error);
      expect((checkError as Error).message).toMatch(/profiles_top_albums_mode_check/i);

      // 4. Another user (Nina) cannot update Bia's top_albums_mode.
      await resetRole(db);
      await impersonateAuthenticated(db, ninaId);
      const otherUpdate = await db.query(
        `update public.profiles set top_albums_mode = 'manual' where id = $1`,
        [biaId],
      );
      expect(otherUpdate.rowCount).toBe(0);

      // 5. When Bia sets is_public = false, anon cannot read her profile or top_albums_mode.
      await resetRole(db);
      await impersonateAuthenticated(db, biaId);
      await db.query(`update public.profiles set is_public = false where id = $1`, [biaId]);

      await resetRole(db);
      await impersonateAnon(db);
      const anonHidden = await db.query(
        `select top_albums_mode from public.profiles where id = $1`,
        [biaId],
      );
      expect(anonHidden.rows).toHaveLength(0);
    });
  });
});
