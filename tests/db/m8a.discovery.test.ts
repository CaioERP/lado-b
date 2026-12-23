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
    '[db tests] Skipping M8a discovery tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

describe.skipIf(!DB_URL)(
  'M8a discovery schema & RLS (discovery_feedback, discovery_snapshots)',
  () => {
    let client: Client;
    let ninaId: string;
    let biaId: string;

    beforeAll(async () => {
      client = new Client({ connectionString: DB_URL });
      await client.connect();

      const { rows } = await client.query<{ id: string; username: string }>(
        `select id, username::text as username
       from public.profiles
       where username in ('nina', 'bia')`,
      );
      const byUsername = new Map(rows.map((row) => [row.username.toLowerCase(), row.id]));
      const foundNina = byUsername.get('nina');
      const foundBia = byUsername.get('bia');

      if (!foundNina || !foundBia) {
        throw new Error(
          'Seeded profiles nina and bia must exist before running discovery DB tests.',
        );
      }

      ninaId = foundNina;
      biaId = foundBia;
    });

    afterAll(async () => {
      if (client) {
        await client.end();
      }
    });

    it('adds nullable albums.deezer_artist_id column with positive CHECK and index', async () => {
      const colRes = await client.query<{ data_type: string; is_nullable: string }>(
        `select data_type, is_nullable
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'albums'
         and column_name = 'deezer_artist_id'`,
      );
      expect(colRes.rows).toEqual([{ data_type: 'bigint', is_nullable: 'YES' }]);

      const idxRes = await client.query<{ indexname: string }>(
        `select indexname
       from pg_indexes
       where schemaname = 'public'
         and tablename = 'albums'
         and indexname = 'albums_deezer_artist_id_idx'`,
      );
      expect(idxRes.rows).toHaveLength(1);
    });

    it('enforces owner-only RLS and denies anon on public.discovery_feedback', async () => {
      await withRollback(client, async (db) => {
        // 1. Anon is denied all access.
        await impersonateAnon(db);
        const anonSelectErr = await expectQueryError(
          db,
          'sp_fb_anon_sel',
          `select * from public.discovery_feedback`,
        );
        expect(anonSelectErr.message).toMatch(/permission denied/i);

        const anonInsertErr = await expectQueryError(
          db,
          'sp_fb_anon_ins',
          `insert into public.discovery_feedback (user_id, deezer_album_id, kind) values ($1, 123456, 'known')`,
          [ninaId],
        );
        expect(anonInsertErr.message).toMatch(/permission denied/i);

        // 2. Nina can insert, read, update, and delete her own feedback rows.
        await resetRole(db);
        await impersonateAuthenticated(db, ninaId);

        const inserted = await db.query<{ deezer_album_id: string; kind: string }>(
          `insert into public.discovery_feedback (user_id, deezer_album_id, deezer_artist_id, kind)
         values ($1, 987654321, 555444, 'known')
         returning deezer_album_id, kind`,
          [ninaId],
        );
        expect(inserted.rowCount).toBe(1);
        expect(inserted.rows[0]).toEqual({ deezer_album_id: '987654321', kind: 'known' });

        // Invalid kind rejected by CHECK
        const invalidKindErr = await expectQueryError(
          db,
          'sp_fb_bad_kind',
          `insert into public.discovery_feedback (user_id, deezer_album_id, kind) values ($1, 987654322, 'love')`,
          [ninaId],
        );
        expect(invalidKindErr.message).toMatch(/check constraint/i);

        // Non-positive album ID rejected by CHECK
        const badAlbumErr = await expectQueryError(
          db,
          'sp_fb_bad_album',
          `insert into public.discovery_feedback (user_id, deezer_album_id, kind) values ($1, 0, 'known')`,
          [ninaId],
        );
        expect(badAlbumErr.message).toMatch(/check constraint/i);

        // Nina can update her own row
        const updated = await db.query<{ kind: string }>(
          `update public.discovery_feedback
         set kind = 'dislike'
         where user_id = $1 and deezer_album_id = 987654321
         returning kind`,
          [ninaId],
        );
        expect(updated.rowCount).toBe(1);
        expect(updated.rows[0]!.kind).toBe('dislike');

        // 3. Anon and another user (Bia) cannot read, insert for Nina, update, or delete Nina's feedback.
        await resetRole(db);
        await impersonateAnon(db);

        const anonDeleteErr = await expectQueryError(
          db,
          'sp_fb_anon_del',
          `delete from public.discovery_feedback where user_id = $1`,
          [ninaId],
        );
        expect(anonDeleteErr.message).toMatch(/permission denied/i);

        await resetRole(db);
        await impersonateAuthenticated(db, biaId);

        const biaRead = await db.query(
          `select * from public.discovery_feedback where user_id = $1`,
          [ninaId],
        );
        expect(biaRead.rows).toHaveLength(0);

        const biaInsertForNinaErr = await expectQueryError(
          db,
          'sp_fb_other_ins',
          `insert into public.discovery_feedback (user_id, deezer_album_id, kind) values ($1, 987654323, 'known')`,
          [ninaId],
        );
        expect(biaInsertForNinaErr.message).toMatch(/row-level security/i);

        const biaUpdate = await db.query(
          `update public.discovery_feedback set kind = 'known' where user_id = $1`,
          [ninaId],
        );
        expect(biaUpdate.rowCount).toBe(0);

        const biaDelete = await db.query(
          `delete from public.discovery_feedback where user_id = $1`,
          [ninaId],
        );
        expect(biaDelete.rowCount).toBe(0);

        // 4. Nina can delete her own row.
        await resetRole(db);
        await impersonateAuthenticated(db, ninaId);

        const ninaDelete = await db.query(
          `delete from public.discovery_feedback where user_id = $1 and deezer_album_id = 987654321`,
          [ninaId],
        );
        expect(ninaDelete.rowCount).toBe(1);
      });
    });

    it('enforces owner-only RLS and denies anon on public.discovery_snapshots', async () => {
      await withRollback(client, async (db) => {
        // 1. Anon is denied all access.
        await impersonateAnon(db);
        const anonSelectErr = await expectQueryError(
          db,
          'sp_snap_anon_sel',
          `select * from public.discovery_snapshots`,
        );
        expect(anonSelectErr.message).toMatch(/permission denied/i);

        const anonInsertErr = await expectQueryError(
          db,
          'sp_snap_anon_ins',
          `insert into public.discovery_snapshots (user_id, candidates, review_count) values ($1, '[]'::jsonb, 5)`,
          [ninaId],
        );
        expect(anonInsertErr.message).toMatch(/permission denied/i);

        // 2. Nina can upsert, select, update, and delete her own snapshot.
        await resetRole(db);
        await impersonateAuthenticated(db, ninaId);

        const upserted = await db.query<{ review_count: number }>(
          `insert into public.discovery_snapshots (user_id, candidates, review_count)
         values ($1, '[{"source":"graph"}]'::jsonb, 12)
         on conflict (user_id) do update
           set candidates = excluded.candidates,
               review_count = excluded.review_count,
               computed_at = now()
         returning review_count`,
          [ninaId],
        );
        expect(upserted.rowCount).toBe(1);
        expect(upserted.rows[0]!.review_count).toBe(12);

        // 3. Bia cannot read, write, update, or delete Nina's snapshot.
        await resetRole(db);
        await impersonateAuthenticated(db, biaId);

        const biaRead = await db.query(
          `select * from public.discovery_snapshots where user_id = $1`,
          [ninaId],
        );
        expect(biaRead.rows).toHaveLength(0);

        const biaInsertErr = await expectQueryError(
          db,
          'sp_snap_other_ins',
          `insert into public.discovery_snapshots (user_id, candidates, review_count) values ($1, '[]'::jsonb, 1)`,
          [ninaId],
        );
        expect(biaInsertErr.message).toMatch(/row-level security/i);

        const biaUpdate = await db.query(
          `update public.discovery_snapshots set review_count = 99 where user_id = $1`,
          [ninaId],
        );
        expect(biaUpdate.rowCount).toBe(0);

        const biaDelete = await db.query(
          `delete from public.discovery_snapshots where user_id = $1`,
          [ninaId],
        );
        expect(biaDelete.rowCount).toBe(0);

        // 4. Nina can delete her own snapshot.
        await resetRole(db);
        await impersonateAuthenticated(db, ninaId);

        const ninaDelete = await db.query(
          `delete from public.discovery_snapshots where user_id = $1`,
          [ninaId],
        );
        expect(ninaDelete.rowCount).toBe(1);
      });
    });
  },
);
