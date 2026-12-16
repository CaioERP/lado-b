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
    '[db tests] Skipping M2 RLS tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function insertSyntheticCatalog(db: Client): Promise<{
  albumAId: string;
  albumBId: string;
  trackA1Id: string;
  trackB1Id: string;
  genreId: string;
}> {
  const randomBase = Math.floor(1_000_000_000 + Math.random() * 800_000_000);

  const albumA = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, track_count)
     values ($1, 'Disco Teste A', 'Artista A', 2020, 1)
     returning id`,
    [randomBase],
  );
  const albumB = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, track_count)
     values ($1, 'Disco Teste B', 'Artista B', 2021, 1)
     returning id`,
    [randomBase + 1],
  );

  const albumAId = albumA.rows[0]!.id;
  const albumBId = albumB.rows[0]!.id;

  const trackA1 = await db.query<{ id: string }>(
    `insert into public.tracks (album_id, disc_number, position, title, duration_s)
     values ($1, 1, 1, 'Faixa A1', 210)
     returning id`,
    [albumAId],
  );
  const trackB1 = await db.query<{ id: string }>(
    `insert into public.tracks (album_id, disc_number, position, title, duration_s)
     values ($1, 1, 1, 'Faixa B1', 195)
     returning id`,
    [albumBId],
  );

  const genre = await db.query<{ id: string }>(
    `insert into public.genres (slug, name, source)
     values ($1, 'Genero Teste', 'deezer')
     returning id`,
    [`genero-teste-${randomBase}`],
  );

  const genreId = genre.rows[0]!.id;
  await db.query(
    `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 0.5)`,
    [albumAId, genreId],
  );

  return {
    albumAId,
    albumBId,
    trackA1Id: trackA1.rows[0]!.id,
    trackB1Id: trackB1.rows[0]!.id,
    genreId,
  };
}

describe.skipIf(!DB_URL)('M2 catalog, reviews, tags, Top 4, queue, and stats RLS', () => {
  let client: Client;
  let ninaId: string;
  let rafaId: string;
  let leoId: string;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    const { rows } = await client.query<{ id: string; email: string }>(
      `select id, email from auth.users where email in ($1, $2, $3)`,
      ['nina@ladob.dev', 'rafa@ladob.dev', 'leo@ladob.dev'],
    );

    const byEmail = new Map(rows.map((row) => [row.email.toLowerCase(), row.id]));
    const foundNina = byEmail.get('nina@ladob.dev');
    const foundRafa = byEmail.get('rafa@ladob.dev');
    const foundLeo = byEmail.get('leo@ladob.dev');

    if (!foundNina || !foundRafa || !foundLeo) {
      throw new Error(
        'Seed users nina@ladob.dev, rafa@ladob.dev, and leo@ladob.dev must exist before running M2 RLS tests.',
      );
    }

    ninaId = foundNina;
    rafaId = foundRafa;
    leoId = foundLeo;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('prevents authenticated users from writing catalog tables while allowing reads', async () => {
    await withRollback(client, async (db) => {
      const cat = await insertSyntheticCatalog(db);
      await impersonateAuthenticated(db, ninaId);

      // Authenticated can read catalog tables
      const readAlbum = await db.query(`select id from public.albums where id = $1`, [
        cat.albumAId,
      ]);
      expect(readAlbum.rowCount).toBe(1);
      const readTracks = await db.query(`select id from public.tracks where album_id = $1`, [
        cat.albumAId,
      ]);
      expect(readTracks.rowCount).toBe(1);

      // Authenticated cannot insert/update/delete catalog tables
      const writeQueries: Array<[string, unknown[]]> = [
        [
          `insert into public.albums (deezer_id, title, artist) values (999999991, 'Hack', 'Hack')`,
          [],
        ],
        [`update public.albums set title = 'Hack' where id = $1`, [cat.albumAId]],
        [`delete from public.albums where id = $1`, [cat.albumAId]],
        [
          `insert into public.tracks (album_id, disc_number, position, title) values ($1, 1, 2, 'Hack')`,
          [cat.albumAId],
        ],
        [`insert into public.genres (slug, name, source) values ('hack', 'Hack', 'curated')`, []],
        [
          `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1)`,
          [cat.albumBId, cat.genreId],
        ],
      ];

      for (const [idx, [sql, params]] of writeQueries.entries()) {
        await db.query(`savepoint sp_cat_${idx}`);
        await expect(db.query(sql, params)).rejects.toThrow(
          /permission denied|row-level security/i,
        );
        await db.query(`rollback to savepoint sp_cat_${idx}`);
      }
    });
  });

  it('allows creating, updating, and deleting only own reviews and review tags', async () => {
    await withRollback(client, async (db) => {
      const cat = await insertSyntheticCatalog(db);

      // Rafa creates a review with a tag
      await impersonateAuthenticated(db, rafaId);
      const rafaReviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body, favorite_track_id)
         values ($1, $2, 8.5, 'Ótimo disco', $3)
         returning id`,
        [rafaId, cat.albumAId, cat.trackA1Id],
      );
      const rafaReviewId = rafaReviewRes.rows[0]!.id;

      await db.query(`insert into public.review_tags (review_id, tag) values ($1, 'Clássico')`, [
        rafaReviewId,
      ]);

      // Switch to Nina: she can read Rafa's review, cannot insert as Rafa, update, delete, or tag Rafa's review
      await impersonateAuthenticated(db, ninaId);

      const visibleToNina = await db.query(`select id from public.reviews where id = $1`, [
        rafaReviewId,
      ]);
      expect(visibleToNina.rowCount).toBe(1);

      await db.query('savepoint sp_insert_as_other');
      await expect(
        db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 9.0)`, [
          rafaId,
          cat.albumBId,
        ]),
      ).rejects.toThrow(/row-level security/i);
      await db.query('rollback to savepoint sp_insert_as_other');

      const updateOther = await db.query(`update public.reviews set score = 1.0 where id = $1`, [
        rafaReviewId,
      ]);
      expect(updateOther.rowCount).toBe(0);

      const deleteOther = await db.query(`delete from public.reviews where id = $1`, [
        rafaReviewId,
      ]);
      expect(deleteOther.rowCount).toBe(0);

      await db.query('savepoint sp_tag_other');
      await expect(
        db.query(`insert into public.review_tags (review_id, tag) values ($1, 'Viciante')`, [
          rafaReviewId,
        ]),
      ).rejects.toThrow(/row-level security/i);
      await db.query('rollback to savepoint sp_tag_other');

      const deleteOtherTag = await db.query(`delete from public.review_tags where review_id = $1`, [
        rafaReviewId,
      ]);
      expect(deleteOtherTag.rowCount).toBe(0);

      // Nina creates, updates, and deletes her own review
      const ninaReviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 7.5, 'Curti')
         returning id`,
        [ninaId, cat.albumAId],
      );
      const ninaReviewId = ninaReviewRes.rows[0]!.id;

      const updated = await db.query<{ score: string }>(
        `update public.reviews set score = 9.0 where id = $1 returning score`,
        [ninaReviewId],
      );
      expect(Number(updated.rows[0]?.score)).toBe(9);

      const deleted = await db.query(`delete from public.reviews where id = $1`, [ninaReviewId]);
      expect(deleted.rowCount).toBe(1);
    });
  });

  it('enforces score step checks, favorite track album match, uniqueness, and allowed tags', async () => {
    await withRollback(client, async (db) => {
      const cat = await insertSyntheticCatalog(db);
      await impersonateAuthenticated(db, ninaId);

      // Rejects 10.5, 7.3, -1
      for (const badScore of [10.5, 7.3, -1]) {
        await db.query('savepoint sp_bad_score');
        await expect(
          db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, $3)`, [
            ninaId,
            cat.albumAId,
            badScore,
          ]),
        ).rejects.toThrow(/reviews_score_step_check/i);
        await db.query('rollback to savepoint sp_bad_score');
      }

      // Accepts 0, 7.5, and 10
      const created = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score) values ($1, $2, 0) returning id`,
        [ninaId, cat.albumAId],
      );
      const reviewId = created.rows[0]!.id;

      await db.query(`update public.reviews set score = 7.5 where id = $1`, [reviewId]);
      await db.query(`update public.reviews set score = 10 where id = $1`, [reviewId]);

      // One review per (user, album)
      await db.query('savepoint sp_dup_review');
      await expect(
        db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.0)`, [
          ninaId,
          cat.albumAId,
        ]),
      ).rejects.toThrow(/reviews_user_album_key|duplicate key/i);
      await db.query('rollback to savepoint sp_dup_review');

      // Favorite track from another album is rejected
      await db.query('savepoint sp_wrong_track');
      await expect(
        db.query(`update public.reviews set favorite_track_id = $1 where id = $2`, [
          cat.trackB1Id,
          reviewId,
        ]),
      ).rejects.toThrow(/reviews_favorite_track_same_album_fkey/i);
      await db.query('rollback to savepoint sp_wrong_track');

      // Favorite track from the same album is accepted
      const goodTrack = await db.query(
        `update public.reviews set favorite_track_id = $1 where id = $2`,
        [cat.trackA1Id, reviewId],
      );
      expect(goodTrack.rowCount).toBe(1);

      // Invalid tag rejected; valid tag accepted
      await db.query('savepoint sp_bad_tag');
      await expect(
        db.query(`insert into public.review_tags (review_id, tag) values ($1, 'Tag Inexistente')`, [
          reviewId,
        ]),
      ).rejects.toThrow(/review_tags_allowed_check/i);
      await db.query('rollback to savepoint sp_bad_tag');

      const goodTag = await db.query(
        `insert into public.review_tags (review_id, tag) values ($1, 'Pra ouvir de fone')`,
        [reviewId],
      );
      expect(goodTag.rowCount).toBe(1);
    });
  });

  it('enforces Top albums position range (1..10) and per-user uniqueness', async () => {
    await withRollback(client, async (db) => {
      const cat = await insertSyntheticCatalog(db);
      await impersonateAuthenticated(db, ninaId);

      // Clear Nina's existing top albums inside transaction for deterministic slot test
      await db.query(`delete from public.profile_top_albums where user_id = $1`, [ninaId]);

      // Positions 0 and 11 rejected (range widened to 1..10 in M8g)
      for (const badPos of [0, 11]) {
        await db.query('savepoint sp_bad_pos');
        await expect(
          db.query(
            `insert into public.profile_top_albums (user_id, position, album_id) values ($1, $2, $3)`,
            [ninaId, badPos, cat.albumAId],
          ),
        ).rejects.toThrow(/profile_top_albums_position_check/i);
        await db.query('rollback to savepoint sp_bad_pos');
      }

      // Position 1 accepted
      await db.query(
        `insert into public.profile_top_albums (user_id, position, album_id) values ($1, 1, $2)`,
        [ninaId, cat.albumAId],
      );

      // Duplicate position rejected
      await db.query('savepoint sp_dup_pos');
      await expect(
        db.query(
          `insert into public.profile_top_albums (user_id, position, album_id) values ($1, 1, $2)`,
          [ninaId, cat.albumBId],
        ),
      ).rejects.toThrow(/profile_top_albums_pkey|duplicate key/i);
      await db.query('rollback to savepoint sp_dup_pos');

      // Duplicate album for same user rejected
      await db.query('savepoint sp_dup_album');
      await expect(
        db.query(
          `insert into public.profile_top_albums (user_id, position, album_id) values ($1, 2, $2)`,
          [ninaId, cat.albumAId],
        ),
      ).rejects.toThrow(/profile_top_albums_user_album_key|duplicate key/i);
      await db.query('rollback to savepoint sp_dup_album');
    });
  });

  it('keeps listen_queue private to its owner', async () => {
    await withRollback(client, async (db) => {
      const cat = await insertSyntheticCatalog(db);

      await impersonateAuthenticated(db, ninaId);
      await db.query(`insert into public.listen_queue (user_id, album_id) values ($1, $2)`, [
        ninaId,
        cat.albumAId,
      ]);

      const ownRead = await db.query(
        `select album_id from public.listen_queue where user_id = $1 and album_id = $2`,
        [ninaId, cat.albumAId],
      );
      expect(ownRead.rowCount).toBe(1);

      // Rafa cannot see or modify Nina's queue
      await impersonateAuthenticated(db, rafaId);
      const otherRead = await db.query(
        `select album_id from public.listen_queue where user_id = $1 and album_id = $2`,
        [ninaId, cat.albumAId],
      );
      expect(otherRead.rowCount).toBe(0);

      await db.query('savepoint sp_queue_insert_other');
      await expect(
        db.query(`insert into public.listen_queue (user_id, album_id) values ($1, $2)`, [
          ninaId,
          cat.albumBId,
        ]),
      ).rejects.toThrow(/row-level security/i);
      await db.query('rollback to savepoint sp_queue_insert_other');

      const otherDelete = await db.query(
        `delete from public.listen_queue where user_id = $1 and album_id = $2`,
        [ninaId, cat.albumAId],
      );
      expect(otherDelete.rowCount).toBe(0);
    });
  });

  it('denies anon from reading non-public M2 tables/views and denies anon probing via review_visible_to', async () => {
    await withRollback(client, async (db) => {
      await db.query('set local role anon');
      await db.query(`select set_config('request.jwt.claims', '', true)`);

      const targets = [
        `select * from public.genres`,
        `select * from public.album_genres`,
        `select * from public.listen_queue`,
        `select * from public.album_review_stats`,
      ];

      for (const [idx, sql] of targets.entries()) {
        await db.query(`savepoint sp_anon_${idx}`);
        await expect(db.query(sql)).rejects.toThrow(/permission denied/i);
        await db.query(`rollback to savepoint sp_anon_${idx}`);
      }

      // Passing a non-null reader_id as anon is rejected by anti-probing (returns false).
      const probeRes = await db.query<{ vis: boolean }>(
        `select public.review_visible_to($1, gen_random_uuid(), $2) as vis`,
        [ninaId, rafaId],
      );
      expect(probeRes.rows[0]?.vis).toBe(false);
    });
  });

  it('enforces review_visible_to inside stats views and review_tags (security_invoker proof)', async () => {
    await withRollback(client, async (db) => {
      const cat = await insertSyntheticCatalog(db);

      // Insert two reviews on synthetic album A: Rafa (10.0) and Leo (4.0) + tag on Leo's review
      await db.query(
        `insert into public.reviews (user_id, album_id, score) values ($1, $2, 10.0)`,
        [rafaId, cat.albumAId],
      );
      const leoRev = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score) values ($1, $2, 4.0) returning id`,
        [leoId, cat.albumAId],
      );
      const leoReviewId = leoRev.rows[0]!.id;
      await db.query(
        `insert into public.review_tags (review_id, tag) values ($1, 'Superestimado')`,
        [leoReviewId],
      );

      // Before hiding: Nina sees both reviews (count=2, avg=7.00) and Leo's review stats
      await impersonateAuthenticated(db, ninaId);
      const beforeAlbumStats = await db.query<{ review_count: number; average_score: string }>(
        `select review_count, average_score from public.album_review_stats where album_id = $1`,
        [cat.albumAId],
      );
      expect(beforeAlbumStats.rows[0]?.review_count).toBe(2);
      expect(Number(beforeAlbumStats.rows[0]?.average_score)).toBe(7);

      const beforeLeoTag = await db.query(
        `select tag from public.review_tags where review_id = $1`,
        [leoReviewId],
      );
      expect(beforeLeoTag.rowCount).toBe(1);

      // Temporarily redefine review_visible_to inside the rolled-back transaction to hide Leo's reviews
      await db.query('reset role');
      await db.query(`
        create or replace function public.review_visible_to(
          author_id uuid,
          album_id uuid,
          reader_id uuid
        )
        returns boolean
        language sql
        stable
        set search_path = ''
        as $$
          select author_id <> '${leoId}'::uuid;
        $$;
      `);

      // Now impersonate Nina again: Leo's review must disappear from reviews, tags, album stats, and profile stats/distribution
      await impersonateAuthenticated(db, ninaId);

      const afterAlbumStats = await db.query<{ review_count: number; average_score: string }>(
        `select review_count, average_score from public.album_review_stats where album_id = $1`,
        [cat.albumAId],
      );
      expect(afterAlbumStats.rows[0]?.review_count).toBe(1);
      expect(Number(afterAlbumStats.rows[0]?.average_score)).toBe(10);

      const afterLeoTag = await db.query(
        `select tag from public.review_tags where review_id = $1`,
        [leoReviewId],
      );
      expect(afterLeoTag.rowCount).toBe(0);

      const afterLeoProfileStats = await db.query<{
        review_count: number;
        average_score: string | null;
      }>(`select review_count, average_score from public.profile_review_stats where user_id = $1`, [
        leoId,
      ]);
      expect(afterLeoProfileStats.rows[0]?.review_count).toBe(0);
      expect(afterLeoProfileStats.rows[0]?.average_score).toBeNull();

      const afterLeoDist = await db.query(
        `select score, review_count from public.profile_score_distribution where user_id = $1`,
        [leoId],
      );
      expect(afterLeoDist.rowCount).toBe(0);
    });
  });
});
