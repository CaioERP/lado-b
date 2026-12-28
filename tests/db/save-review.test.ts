import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL } from './support/env';
import { createThrowawayAlbum, createThrowawayUser } from './support/factories';
import {
  expectQueryError,
  impersonateAnon,
  impersonateAuthenticated,
  resetRole,
} from './support/session';
import { withRollback } from './support/transaction';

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
      const userA = await createThrowawayUser(db, { prefix: 'sr', label: 'sr_a' });
      const albumId = await createThrowawayAlbum(db, { prefix: 'sr', label: 'Disco Save Review' });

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
      const userA = await createThrowawayUser(db, { prefix: 'sr', label: 'sr_rb' });
      const albumNew = await createThrowawayAlbum(db, {
        prefix: 'sr',
        label: 'Disco Rollback Novo',
      });
      const albumExisting = await createThrowawayAlbum(db, {
        prefix: 'sr',
        label: 'Disco Rollback Existente',
      });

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
      const userA = await createThrowawayUser(db, { prefix: 'sr', label: 'sr_clr' });
      const albumId = await createThrowawayAlbum(db, { prefix: 'sr', label: 'Disco Limpar Tags' });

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
      const userA = await createThrowawayUser(db, { prefix: 'sr', label: 'sr_own_a' });
      const userB = await createThrowawayUser(db, { prefix: 'sr', label: 'sr_own_b' });
      const albumId = await createThrowawayAlbum(db, {
        prefix: 'sr',
        label: 'Disco Primeira Própria',
      });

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
      const albumId = await createThrowawayAlbum(db, { prefix: 'sr', label: 'Disco Anon' });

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

  it('accepts omitted optional arguments', async () => {
    await withRollback(client, async (db) => {
      const userId = await createThrowawayUser(db, { prefix: 'sr', label: 'sr_opt' });
      const albumId = await createThrowawayAlbum(db, {
        prefix: 'sr',
        label: 'Disco Opcionais Omitidos',
      });

      await impersonateAuthenticated(db, userId);
      const res = await db.query<{ review_id: string; is_first: boolean }>(
        `select * from public.save_review(p_album_id => $1, p_score => $2)`,
        [albumId, 7.5],
      );
      await resetRole(db);

      expect(res.rows).toHaveLength(1);
      const row = res.rows[0]!;
      expect(row.is_first).toBe(true);

      const saved = await db.query<{
        score: string;
        body: string | null;
        favorite_track_id: string | null;
      }>(`select score::text, body, favorite_track_id from public.reviews where id = $1`, [
        row.review_id,
      ]);
      expect(saved.rows[0]).toEqual({
        score: '7.5',
        body: null,
        favorite_track_id: null,
      });

      const tags = await db.query<{ tag: string }>(
        `select tag from public.review_tags where review_id = $1`,
        [row.review_id],
      );
      expect(tags.rows).toHaveLength(0);
    });
  });
});
