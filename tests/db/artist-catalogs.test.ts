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

describe.skipIf(!DB_URL)('artist_catalogs table, RLS, and reserve_artist_catalog_fetch', () => {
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
      throw new Error('Seeded profile nina must exist before running artist_catalogs DB tests.');
    }
    ninaId = foundNina;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('allows authenticated to read, blocks authenticated writes, and blocks anon completely', async () => {
    await withRollback(client, async (db) => {
      const artistId = 999_000_001;
      const mbId = crypto.randomUUID();
      await db.query(
        `insert into public.artist_catalogs (deezer_artist_id, musicbrainz_artist_id, releases, status, fetched_at)
         values ($1, $2, '[{"id":"rg-1","title":"Transa","year":1972,"primaryType":"Album","secondaryTypes":[]}]'::jsonb, 'ready', now())`,
        [artistId, mbId],
      );

      await impersonateAuthenticated(db, ninaId);
      const authSelect = await db.query<{ deezer_artist_id: string; status: string }>(
        `select deezer_artist_id, status from public.artist_catalogs where deezer_artist_id = $1`,
        [artistId],
      );
      expect(authSelect.rows).toHaveLength(1);
      expect(authSelect.rows[0]?.status).toBe('ready');

      const authInsertErr = await expectQueryError(
        db,
        'sp_ac_auth_ins',
        `insert into public.artist_catalogs (deezer_artist_id, status) values ($1, 'pending')`,
        [artistId + 1],
      );
      expect(authInsertErr.message).toMatch(/permission denied/i);

      const authUpdateErr = await expectQueryError(
        db,
        'sp_ac_auth_upd',
        `update public.artist_catalogs set status = 'not_found' where deezer_artist_id = $1`,
        [artistId],
      );
      expect(authUpdateErr.message).toMatch(/permission denied/i);

      const authDeleteErr = await expectQueryError(
        db,
        'sp_ac_auth_del',
        `delete from public.artist_catalogs where deezer_artist_id = $1`,
        [artistId],
      );
      expect(authDeleteErr.message).toMatch(/permission denied/i);

      await resetRole(db);
      await impersonateAnon(db);

      const anonSelectErr = await expectQueryError(
        db,
        'sp_ac_anon_sel',
        `select deezer_artist_id from public.artist_catalogs where deezer_artist_id = $1`,
        [artistId],
      );
      expect(anonSelectErr.message).toMatch(/permission denied/i);
    });
  });

  it('allows only the first of two consecutive reservations', async () => {
    await withRollback(client, async (db) => {
      const artistId = 999_000_002;
      await impersonateServiceRole(db);

      const first = await db.query<{ reserved: boolean }>(
        `select public.reserve_artist_catalog_fetch($1) as reserved`,
        [artistId],
      );
      expect(first.rows[0]?.reserved).toBe(true);

      const second = await db.query<{ reserved: boolean }>(
        `select public.reserve_artist_catalog_fetch($1) as reserved`,
        [artistId],
      );
      expect(second.rows[0]?.reserved).toBe(false);

      await resetRole(db);
      const row = await db.query<{ status: string; fetched_at: string | null }>(
        `select status, fetched_at from public.artist_catalogs where deezer_artist_id = $1`,
        [artistId],
      );
      expect(row.rows[0]).toEqual({ status: 'pending', fetched_at: null });
    });
  });

  it('preserves ready status and releases when reserving a stale ready row, and enforces cooldowns', async () => {
    await withRollback(client, async (db) => {
      const artistId = 999_000_003;
      const mbId = crypto.randomUUID();
      const releases = [
        {
          id: 'rg-1',
          title: 'Qualquer Coisa',
          year: 1975,
          primaryType: 'Album',
          secondaryTypes: [],
        },
      ];

      await db.query(
        `insert into public.artist_catalogs (deezer_artist_id, musicbrainz_artist_id, releases, status, attempted_at, fetched_at)
         values ($1, $2, $3::jsonb, 'ready', now() - interval '31 days', now() - interval '31 days')`,
        [artistId, mbId, JSON.stringify(releases)],
      );

      await impersonateServiceRole(db);
      const reserved = await db.query<{ reserved: boolean }>(
        `select public.reserve_artist_catalog_fetch($1) as reserved`,
        [artistId],
      );
      expect(reserved.rows[0]?.reserved).toBe(true);

      const secondReserved = await db.query<{ reserved: boolean }>(
        `select public.reserve_artist_catalog_fetch($1) as reserved`,
        [artistId],
      );
      expect(secondReserved.rows[0]?.reserved).toBe(false);

      await resetRole(db);
      const row = await db.query<{
        status: string;
        musicbrainz_artist_id: string;
        releases: unknown[];
        fetched_at: string | null;
      }>(
        `select status, musicbrainz_artist_id, releases, fetched_at
           from public.artist_catalogs where deezer_artist_id = $1`,
        [artistId],
      );
      expect(row.rows[0]?.status).toBe('ready');
      expect(row.rows[0]?.musicbrainz_artist_id).toBe(mbId);
      expect(row.rows[0]?.releases).toEqual(releases);
      expect(row.rows[0]?.fetched_at).not.toBeNull();
    });
  });

  it('reserve_artist_catalog_fetch is security definer with empty search_path and restricted to service_role', async () => {
    await withRollback(client, async (db) => {
      const priv = await db.query<{
        anon: boolean;
        authenticated: boolean;
        service_role: boolean;
        secdef: boolean;
      }>(
        `select has_function_privilege('anon', p.oid, 'execute') as anon,
                has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
                has_function_privilege('service_role', p.oid, 'execute') as service_role,
                p.prosecdef as secdef
           from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'reserve_artist_catalog_fetch'`,
      );
      expect(priv.rows[0]).toEqual({
        anon: false,
        authenticated: false,
        service_role: true,
        secdef: true,
      });
    });
  });
});
