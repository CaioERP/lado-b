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

describe.skipIf(!DB_URL)('save_review RPC', () => {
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

  it('inserts a review with tags on first call (is_first = true) and updates both atomically on second call (is_first = false)', async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'sr_a');
      const albumId = await createThrowawayAlbum(db, 'Disco Save Review');

      await impersonateAuthenticated(db, userA);
      const first = await db.query<{ review_id: string; is_first: boolean }>(
        `select review_id, is_first
         from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumId, 8.5, 'Primeira resenha', null, ['Viciante', 'Clássico']],
      );
      await resetRole(db);

      expect(first.rows).toHaveLength(1);
      const reviewId = first.rows[0]!.review_id;
      expect(first.rows[0]!.is_first).toBe(true);

      const reviewsAfterFirst = await db.query<{ id: string; score: string; body: string | null }>(
        `select id, score::text, body from public.reviews where user_id = $1 and album_id = $2`,
        [userA, albumId],
      );
      expect(reviewsAfterFirst.rows).toEqual([
        { id: reviewId, score: '8.5', body: 'Primeira resenha' },
      ]);

      const tagsAfterFirst = await db.query<{ tag: string }>(
        `select tag from public.review_tags where review_id = $1 order by tag`,
        [reviewId],
      );
      expect(tagsAfterFirst.rows.map((r) => r.tag)).toEqual(['Clássico', 'Viciante']);

      await impersonateAuthenticated(db, userA);
      const second = await db.query<{ review_id: string; is_first: boolean }>(
        `select review_id, is_first
         from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumId, 9.0, 'Editada', null, ['Letra forte']],
      );
      await resetRole(db);

      expect(second.rows).toHaveLength(1);
      expect(second.rows[0]!.review_id).toBe(reviewId);
      expect(second.rows[0]!.is_first).toBe(false);

      const reviewsAfterSecond = await db.query<{ score: string; body: string | null }>(
        `select score::text, body from public.reviews where id = $1`,
        [reviewId],
      );
      expect(reviewsAfterSecond.rows).toEqual([{ score: '9.0', body: 'Editada' }]);

      const tagsAfterSecond = await db.query<{ tag: string }>(
        `select tag from public.review_tags where review_id = $1 order by tag`,
        [reviewId],
      );
      expect(tagsAfterSecond.rows.map((r) => r.tag)).toEqual(['Letra forte']);
    });
  });

  // The atomicity itself comes from save_review running as a single PostgREST statement;
  // here expectQueryError wraps the call in a savepoint, so this only proves the RPC raises
  // on an invalid tag and leaves no partial write behind it.
  it('raises on an invalid tag and leaves no partial write (new and existing reviews)', async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'sr_rb');
      const albumNew = await createThrowawayAlbum(db, 'Disco Rollback Novo');
      const albumExisting = await createThrowawayAlbum(db, 'Disco Rollback Existente');

      // Case 1: no prior review -> invalid tag leaves 0 rows in reviews.
      await impersonateAuthenticated(db, userA);
      await expectQueryError(
        db,
        `select review_id, is_first
         from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumNew, 7.5, 'Texto', null, ['Viciante', 'TagInvalida']],
        /review_tags_allowed_check/i,
      );
      await resetRole(db);

      const newReviewRows = await db.query<{ id: string }>(
        `select id from public.reviews where user_id = $1 and album_id = $2`,
        [userA, albumNew],
      );
      expect(newReviewRows.rows).toHaveLength(0);

      // Case 2: existing review -> invalid tag leaves old score and tags intact.
      await impersonateAuthenticated(db, userA);
      const created = await db.query<{ review_id: string }>(
        `select review_id from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumExisting, 6.0, 'Original', null, ['Clássico']],
      );
      const existingId = created.rows[0]!.review_id;

      await expectQueryError(
        db,
        `select review_id, is_first
         from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumExisting, 9.5, 'Alterada', null, ['TagInvalida']],
        /review_tags_allowed_check/i,
      );
      await resetRole(db);

      const existingAfter = await db.query<{ score: string; body: string | null }>(
        `select score::text, body from public.reviews where id = $1`,
        [existingId],
      );
      expect(existingAfter.rows).toEqual([{ score: '6.0', body: 'Original' }]);

      const tagsAfter = await db.query<{ tag: string }>(
        `select tag from public.review_tags where review_id = $1`,
        [existingId],
      );
      expect(tagsAfter.rows.map((r) => r.tag)).toEqual(['Clássico']);
    });
  });

  it('clears old tags when edited with an empty tag list', async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'sr_clr');
      const albumId = await createThrowawayAlbum(db, 'Disco Limpar Tags');

      await impersonateAuthenticated(db, userA);
      const created = await db.query<{ review_id: string }>(
        `select review_id from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumId, 7.0, null, null, ['Viciante', 'Clássico']],
      );
      await db.query(`select review_id from public.save_review($1, $2, $3, $4, $5::text[])`, [
        albumId,
        7.5,
        null,
        null,
        [],
      ]);
      await resetRole(db);

      const tags = await db.query<{ tag: string }>(
        `select tag from public.review_tags where review_id = $1`,
        [created.rows[0]!.review_id],
      );
      expect(tags.rows).toHaveLength(0);
    });
  });

  it("reports is_first from the caller's own review only", async () => {
    await withRollback(client, async (db) => {
      const userA = await createThrowawayUser(db, 'sr_own_a');
      const userB = await createThrowawayUser(db, 'sr_own_b');
      const albumId = await createThrowawayAlbum(db, 'Disco Primeira Própria');

      await impersonateAuthenticated(db, userB);
      await db.query(`select review_id from public.save_review($1, $2, $3, $4, $5::text[])`, [
        albumId,
        6.5,
        null,
        null,
        [],
      ]);
      await resetRole(db);

      await impersonateAuthenticated(db, userA);
      const first = await db.query<{ is_first: boolean }>(
        `select is_first from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumId, 8.0, null, null, []],
      );
      await resetRole(db);

      expect(first.rows).toEqual([{ is_first: true }]);
    });
  });

  it('rejects anon execution', async () => {
    await withRollback(client, async (db) => {
      const albumId = await createThrowawayAlbum(db, 'Disco Anon');

      await impersonateAnon(db);
      await expectQueryError(
        db,
        `select review_id, is_first
         from public.save_review($1, $2, $3, $4, $5::text[])`,
        [albumId, 8.0, null, null, []],
        /permission denied/i,
      );
      await resetRole(db);
    });
  });
});
