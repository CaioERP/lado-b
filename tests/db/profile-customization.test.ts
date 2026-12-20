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

async function createReview(db: Client, userId: string, albumId: string): Promise<string> {
  const res = await db.query<{ id: string }>(
    `insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.0) returning id`,
    [userId, albumId],
  );
  return res.rows[0]!.id;
}

interface PgError {
  code?: string;
  constraint?: string;
  message?: string;
}

/**
 * Runs a statement expected to fail inside a savepoint (so the outer transaction survives) and
 * returns the Postgres error.
 */
async function expectRejected(db: Client, sql: string, params: unknown[]): Promise<PgError> {
  await db.query('savepoint attempt');
  try {
    await db.query(sql, params);
  } catch (error) {
    await db.query('rollback to savepoint attempt');
    return error as PgError;
  }
  await db.query('rollback to savepoint attempt');
  throw new Error(`Expected the statement to be rejected: ${sql}`);
}

describe.skipIf(!DB_URL)('Profile customization columns, checks and validation trigger', () => {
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

  it('defaults: color banner with grooves, no pinned review, empty order/hidden lists', async () => {
    await withRollback(client, async (db) => {
      const userId = await createThrowawayUser(db, 'pcdef');
      const res = await db.query(
        `select banner_mode, banner_color, banner_pattern, banner_album_id, banner_photo_path,
                pinned_review_id, now_playing_album_id, now_playing_set_at,
                section_order, hidden_sections
           from public.profiles where id = $1`,
        [userId],
      );
      expect(res.rows[0]).toEqual({
        banner_mode: 'cor',
        banner_color: null,
        banner_pattern: 'sulcos',
        banner_album_id: null,
        banner_photo_path: null,
        pinned_review_id: null,
        now_playing_album_id: null,
        now_playing_set_at: null,
        section_order: [],
        hidden_sections: [],
      });
    });
  });

  it('accepts valid values (own review pinned, reviewed banner album, palette color, sections)', async () => {
    await withRollback(client, async (db) => {
      const userId = await createThrowawayUser(db, 'pcok');
      const albumId = await createThrowawayAlbum(db, 'Disco pcok');
      const nowPlayingAlbumId = await createThrowawayAlbum(db, 'Disco pcok ouvindo');
      const reviewId = await createReview(db, userId, albumId);

      await db.query(
        `update public.profiles
            set banner_mode = 'capa', banner_album_id = $2, banner_color = '#B9A6FF',
                banner_pattern = 'liso', pinned_review_id = $3,
                now_playing_album_id = $4, now_playing_set_at = now(),
                section_order = array['notas','review','top_discos','musicas','numeros','generos'],
                hidden_sections = array['generos']
          where id = $1`,
        [userId, albumId, reviewId, nowPlayingAlbumId],
      );

      const res = await db.query(
        `select banner_mode, banner_album_id, pinned_review_id, hidden_sections
           from public.profiles where id = $1`,
        [userId],
      );
      expect(res.rows[0]).toMatchObject({
        banner_mode: 'capa',
        banner_album_id: albumId,
        pinned_review_id: reviewId,
        hidden_sections: ['generos'],
      });

      await db.query(
        `update public.profiles
            set banner_mode = 'foto', banner_photo_path = $2
          where id = $1`,
        [userId, `${userId}/banner-1766000000000.webp`],
      );
    });
  });

  it("rejects pinning someone else's review", async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pcpa');
      const bob = await createThrowawayUser(db, 'pcpb');
      const albumId = await createThrowawayAlbum(db, 'Disco pcp');
      const bobReview = await createReview(db, bob, albumId);

      const error = await expectRejected(
        db,
        `update public.profiles set pinned_review_id = $2 where id = $1`,
        [alice, bobReview],
      );
      expect(error.code).toBe('23514');
      expect(error.constraint).toBe('profiles_pinned_review_owner_check');
    });
  });

  it('rejects a review that does not exist', async () => {
    await withRollback(client, async (db) => {
      const userId = await createThrowawayUser(db, 'pcne');
      const error = await expectRejected(
        db,
        `update public.profiles set pinned_review_id = $2 where id = $1`,
        [userId, crypto.randomUUID()],
      );
      // Either the foreign key or the trigger stops it; both are a rejection.
      expect(['23503', '23514']).toContain(error.code);
    });
  });

  it('rejects a banner album the user never reviewed', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pcba');
      const bob = await createThrowawayUser(db, 'pcbb');
      const albumId = await createThrowawayAlbum(db, 'Disco pcb');
      await createReview(db, bob, albumId);

      const error = await expectRejected(
        db,
        `update public.profiles set banner_mode = 'capa', banner_album_id = $2 where id = $1`,
        [alice, albumId],
      );
      expect(error.code).toBe('23514');
      expect(error.constraint).toBe('profiles_banner_album_reviewed_check');
    });
  });

  it('check constraints reject unknown section keys, bad colors, modes and patterns', async () => {
    await withRollback(client, async (db) => {
      const userId = await createThrowawayUser(db, 'pcck');

      const sectionOrder = await expectRejected(
        db,
        `update public.profiles set section_order = array['review','nope'] where id = $1`,
        [userId],
      );
      expect(sectionOrder.constraint).toBe('profiles_section_order_check');

      const hidden = await expectRejected(
        db,
        `update public.profiles set hidden_sections = array['bogus'] where id = $1`,
        [userId],
      );
      expect(hidden.constraint).toBe('profiles_hidden_sections_check');

      const color = await expectRejected(
        db,
        `update public.profiles set banner_color = '#123456' where id = $1`,
        [userId],
      );
      expect(color.constraint).toBe('profiles_banner_color_check');

      const mode = await expectRejected(
        db,
        `update public.profiles set banner_mode = 'video' where id = $1`,
        [userId],
      );
      expect(mode.constraint).toBe('profiles_banner_mode_check');

      const pattern = await expectRejected(
        db,
        `update public.profiles set banner_pattern = 'xadrez' where id = $1`,
        [userId],
      );
      expect(pattern.constraint).toBe('profiles_banner_pattern_check');
    });
  });

  it("check constraint rejects a photo path outside the user's own folder", async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'pcfa');
      const bob = await createThrowawayUser(db, 'pcfb');

      for (const badPath of [
        `${bob}/banner-1.webp`,
        `${alice}/sub/banner-1.webp`,
        `${alice}/../${bob}/banner-1.webp`,
      ]) {
        const error = await expectRejected(
          db,
          `update public.profiles set banner_photo_path = $2 where id = $1`,
          [alice, badPath],
        );
        expect(error.constraint).toBe('profiles_banner_photo_path_check');
      }
    });
  });

  it('the validation function is security definer and not callable by anon or authenticated', async () => {
    await withRollback(client, async (db) => {
      const res = await db.query<{ anon: boolean; authenticated: boolean; secdef: boolean }>(
        `select has_function_privilege('anon', p.oid, 'execute') as anon,
                has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
                p.prosecdef as secdef
           from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'profiles_validate_customization'`,
      );
      expect(res.rows[0]).toEqual({ anon: false, authenticated: false, secdef: true });
    });
  });
});
