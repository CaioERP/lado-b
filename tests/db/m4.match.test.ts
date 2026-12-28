import crypto from 'node:crypto';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL } from './support/env';
import { createSyntheticAlbums, createThrowawayUser, insertReview } from './support/factories';
import { impersonateAuthenticated, resetRole } from './support/session';
import { withRollback } from './support/transaction';

async function createSyntheticGenre(
  db: Client,
  name: string,
  source: 'deezer' | 'curated',
): Promise<string> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${suffix}`;
  const { rows } = await db.query<{ id: string }>(
    `insert into public.genres (slug, name, source) values ($1, $2, $3) returning id`,
    [slug, name, source],
  );
  return rows[0]!.id;
}

interface MatchRow {
  common_count: number;
  s_notas: number | null;
  s: number | null;
  s_genero: number | null;
  final_match: number | null;
  confidence: string | null;
  mean_abs_diff: number | null;
  genre_affinity_only: boolean;
}

describe.skipIf(!DB_URL)('M4 match algorithm, genre profile, group comparison, and feed', () => {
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

  it('computes smoothed_mean accurately for 0, 3, and 4 reviews', async () => {
    await withRollback(client, async (db) => {
      const userId = await createThrowawayUser(db, { prefix: 'm4', label: 'mean' });
      const albums = await createSyntheticAlbums(db, {
        count: 4,
        prefix: 'Disco Match',
        year: 2023,
      });

      await impersonateAuthenticated(db, userId);

      // 0 reviews -> (0 + 3*7.0) / (0 + 3) = 7.0
      const zeroRes = await db.query<{ mu: number }>(`select public.smoothed_mean($1) as mu`, [
        userId,
      ]);
      expect(zeroRes.rows[0]!.mu).toBeCloseTo(7.0, 6);

      await resetRole(db);
      await insertReview(db, { userId: userId, albumId: albums[0]!, score: 9.0 });
      await insertReview(db, { userId: userId, albumId: albums[1]!, score: 9.5 });
      await insertReview(db, { userId: userId, albumId: albums[2]!, score: 9.0 });

      await impersonateAuthenticated(db, userId);
      // 3 reviews (27.5 + 21.0) / 6 = 48.5 / 6 = 8.083333...
      const threeRes = await db.query<{ mu: number }>(`select public.smoothed_mean($1) as mu`, [
        userId,
      ]);
      expect(threeRes.rows[0]!.mu).toBeCloseTo(48.5 / 6, 6);

      await resetRole(db);
      await insertReview(db, { userId: userId, albumId: albums[3]!, score: 3.5 });

      await impersonateAuthenticated(db, userId);
      // 4 reviews (31.0 + 21.0) / 7 = 52.0 / 7
      const fourRes = await db.query<{ mu: number }>(`select public.smoothed_mean($1) as mu`, [
        userId,
      ]);
      expect(fourRes.rows[0]!.mu).toBeCloseTo(52.0 / 7, 6);
    });
  });

  it('matches hand-computed d, S_notas, S, mean_abs_diff, and fallback final_match when means differ', async () => {
    await withRollback(client, async (db) => {
      const u = await createThrowawayUser(db, { prefix: 'm4', label: 'hand_u' });
      const v = await createThrowawayUser(db, { prefix: 'm4', label: 'hand_v' });
      const albums = await createSyntheticAlbums(db, {
        count: 4,
        prefix: 'Disco Match',
        year: 2023,
      });

      // u = (10, 9, 8, 7) => mu_u = 55/7
      // v = (8, 7, 6, 5)  => mu_v = 47/7
      // Every album has r_u - r_v = 2, (r_u - mu_u) - (r_v - mu_v) = 6/7
      // d = 0.75 * (6/7) + 0.25 * 2 = 8/7
      // S_notas = 100 * (1 - (8/7)/4) = 500/7 ≈ 71.428571
      // S = (4/9)*(500/7) + (5/9)*50 = 1250/21 ≈ 59.523810
      const uScores = [10.0, 9.0, 8.0, 7.0];
      const vScores = [8.0, 7.0, 6.0, 5.0];

      for (let i = 0; i < 4; i += 1) {
        await insertReview(db, { userId: u, albumId: albums[i]!, score: uScores[i]! });
        await insertReview(db, { userId: v, albumId: albums[i]!, score: vScores[i]! });
      }

      await impersonateAuthenticated(db, u);
      const { rows } = await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [
        u,
        v,
      ]);
      const res = rows[0]!;

      expect(res.common_count).toBe(4);
      expect(res.mean_abs_diff).toBeCloseTo(2.0, 6);
      expect(res.s_notas).toBeCloseTo(500 / 7, 5);
      expect(res.s).toBeCloseTo(1250 / 21, 5);
      expect(res.s_genero).toBeNull();
      // Falls back to S alone when s_genero is null
      expect(res.final_match).toBeCloseTo(1250 / 21, 5);
      expect(res.confidence).toBe('preliminar');
      expect(res.genre_affinity_only).toBe(false);
    });
  });

  it('gives high rating similarity (~88) on the swap case u=(9, 9.5, 9) vs v=(9.5, 9, 9.5)', async () => {
    await withRollback(client, async (db) => {
      const u = await createThrowawayUser(db, { prefix: 'm4', label: 'swap_u' });
      const v = await createThrowawayUser(db, { prefix: 'm4', label: 'swap_v' });
      const albums = await createSyntheticAlbums(db, {
        count: 3,
        prefix: 'Disco Match',
        year: 2023,
      });

      // Hand-computed:
      // mu_u = 48.5/6, mu_v = 49.0/6 => mu_v - mu_u = 1/12
      // d = [7/16, 9/16, 7/16] => mean(d) = 23/48
      // S_notas = 100 * (1 - 23/192) = 16900/192 ≈ 88.020833
      // S = (3/8)*S_notas + (5/8)*50 = 64.2578125
      const uScores = [9.0, 9.5, 9.0];
      const vScores = [9.5, 9.0, 9.5];

      for (let i = 0; i < 3; i += 1) {
        await insertReview(db, { userId: u, albumId: albums[i]!, score: uScores[i]! });
        await insertReview(db, { userId: v, albumId: albums[i]!, score: vScores[i]! });
      }

      await impersonateAuthenticated(db, u);
      const { rows } = await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [
        u,
        v,
      ]);
      const res = rows[0]!;

      expect(res.common_count).toBe(3);
      expect(res.s_notas).toBeGreaterThanOrEqual(85);
      expect(res.s_notas).toBeCloseTo(16900 / 192, 5);
      expect(res.s).toBeCloseTo((3 / 8) * (16900 / 192) + (5 / 8) * 50, 5);
      expect(res.mean_abs_diff).toBeCloseTo(0.5, 6);
      expect(res.confidence).toBe('preliminar');
    });
  });

  it('gives S_notas = 100 for identical ratings and low score for opposite tastes', async () => {
    await withRollback(client, async (db) => {
      const a = await createThrowawayUser(db, { prefix: 'm4', label: 'id_a' });
      const b = await createThrowawayUser(db, { prefix: 'm4', label: 'id_b' });
      const c = await createThrowawayUser(db, { prefix: 'm4', label: 'opp_c' });
      const albums = await createSyntheticAlbums(db, {
        count: 4,
        prefix: 'Disco Match',
        year: 2023,
      });

      const scoresA = [10.0, 9.5, 2.0, 1.5];
      const scoresOpposite = [1.5, 2.0, 9.5, 10.0];

      for (let i = 0; i < 4; i += 1) {
        await insertReview(db, { userId: a, albumId: albums[i]!, score: scoresA[i]! });
        await insertReview(db, { userId: b, albumId: albums[i]!, score: scoresA[i]! });
        await insertReview(db, { userId: c, albumId: albums[i]!, score: scoresOpposite[i]! });
      }

      await impersonateAuthenticated(db, a);

      const identical = (
        await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [a, b])
      ).rows[0]!;
      expect(identical.s_notas).toBeCloseTo(100.0, 6);
      expect(identical.s).toBeCloseTo((4 / 9) * 100 + (5 / 9) * 50, 5);
      expect(identical.mean_abs_diff).toBeCloseTo(0.0, 6);

      const opposite = (
        await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [a, c])
      ).rows[0]!;
      expect(opposite.s_notas).toBeCloseTo(0.0, 6);
      expect(opposite.s).toBeCloseTo((5 / 9) * 50, 5);
      expect(opposite.final_match).toBeLessThan(30);
    });
  });

  it('returns null final_match and genre_affinity_only mode when common_count < 3', async () => {
    await withRollback(client, async (db) => {
      const u = await createThrowawayUser(db, { prefix: 'm4', label: 'low_u' });
      const v = await createThrowawayUser(db, { prefix: 'm4', label: 'low_v' });
      const w = await createThrowawayUser(db, { prefix: 'm4', label: 'tiny_w' });
      const albums = await createSyntheticAlbums(db, {
        count: 4,
        prefix: 'Disco Match',
        year: 2023,
      });
      const genreFine = await createSyntheticGenre(db, 'Jazz Teste', 'curated');
      const genreBroad = await createSyntheticGenre(db, 'Pop Teste', 'deezer');

      // Attach genres
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`,
        [albums[0], genreFine],
      );
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`,
        [albums[1], genreBroad],
      );
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`,
        [albums[2], genreFine],
      );
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 0.5)`,
        [albums[3], genreBroad],
      );

      // u reviews albums 0, 1, 2 (3 reviews)
      await insertReview(db, { userId: u, albumId: albums[0]!, score: 9.5 });
      await insertReview(db, { userId: u, albumId: albums[1]!, score: 4.0 });
      await insertReview(db, { userId: u, albumId: albums[2]!, score: 9.0 });

      // v reviews albums 0, 1, 3 (3 reviews, only 2 in common with u)
      await insertReview(db, { userId: v, albumId: albums[0]!, score: 9.5 });
      await insertReview(db, { userId: v, albumId: albums[1]!, score: 4.5 });
      await insertReview(db, { userId: v, albumId: albums[3]!, score: 4.0 });

      // w reviews only 2 albums (too few for genre affinity)
      await insertReview(db, { userId: w, albumId: albums[0]!, score: 9.5 });
      await insertReview(db, { userId: w, albumId: albums[1]!, score: 4.5 });

      await impersonateAuthenticated(db, u);

      const uv = (await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [u, v]))
        .rows[0]!;
      expect(uv.common_count).toBe(2);
      expect(uv.final_match).toBeNull();
      expect(uv.confidence).toBeNull();
      expect(uv.s_genero).not.toBeNull();
      expect(uv.genre_affinity_only).toBe(true);

      const uw = (await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [u, w]))
        .rows[0]!;
      expect(uw.common_count).toBe(2);
      expect(uw.final_match).toBeNull();
      expect(uw.s_genero).toBeNull();
      expect(uw.genre_affinity_only).toBe(false);
    });
  });

  it('enforces confidence thresholds at 3, 5, and 10 common albums', async () => {
    await withRollback(client, async (db) => {
      const u = await createThrowawayUser(db, { prefix: 'm4', label: 'conf_u' });
      const v = await createThrowawayUser(db, { prefix: 'm4', label: 'conf_v' });
      const albums = await createSyntheticAlbums(db, {
        count: 10,
        prefix: 'Disco Match',
        year: 2023,
      });

      const readConfidence = async () => {
        await impersonateAuthenticated(db, u);
        const { rows } = await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [
          u,
          v,
        ]);
        await resetRole(db);
        return rows[0]!;
      };

      // 2 common -> null
      for (let i = 0; i < 2; i += 1) {
        await insertReview(db, { userId: u, albumId: albums[i]!, score: 8.0 });
        await insertReview(db, { userId: v, albumId: albums[i]!, score: 8.0 });
      }
      expect((await readConfidence()).confidence).toBeNull();

      // 3 common -> preliminar
      await insertReview(db, { userId: u, albumId: albums[2]!, score: 8.0 });
      await insertReview(db, { userId: v, albumId: albums[2]!, score: 8.0 });
      expect((await readConfidence()).confidence).toBe('preliminar');

      // 4 common -> preliminar
      await insertReview(db, { userId: u, albumId: albums[3]!, score: 8.0 });
      await insertReview(db, { userId: v, albumId: albums[3]!, score: 8.0 });
      expect((await readConfidence()).confidence).toBe('preliminar');

      // 5 common -> confiavel
      await insertReview(db, { userId: u, albumId: albums[4]!, score: 8.0 });
      await insertReview(db, { userId: v, albumId: albums[4]!, score: 8.0 });
      expect((await readConfidence()).confidence).toBe('confiavel');

      // 9 common -> confiavel
      for (let i = 5; i < 9; i += 1) {
        await insertReview(db, { userId: u, albumId: albums[i]!, score: 8.0 });
        await insertReview(db, { userId: v, albumId: albums[i]!, score: 8.0 });
      }
      expect((await readConfidence()).confidence).toBe('confiavel');

      // 10 common -> solido
      await insertReview(db, { userId: u, albumId: albums[9]!, score: 8.0 });
      await insertReview(db, { userId: v, albumId: albums[9]!, score: 8.0 });
      const ten = await readConfidence();
      expect(ten.common_count).toBe(10);
      expect(ten.confidence).toBe('solido');
    });
  });

  it('computes genre cosine (identical -> 100, opposite -> 0, zero vector -> null) and combines 70/30', async () => {
    await withRollback(client, async (db) => {
      const u = await createThrowawayUser(db, { prefix: 'm4', label: 'gen_u' });
      const same = await createThrowawayUser(db, { prefix: 'm4', label: 'gen_same' });
      const opp = await createThrowawayUser(db, { prefix: 'm4', label: 'gen_opp' });
      const flat = await createThrowawayUser(db, { prefix: 'm4', label: 'gen_flat' });
      const albums = await createSyntheticAlbums(db, {
        count: 4,
        prefix: 'Disco Match',
        year: 2023,
      });

      const gA = await createSyntheticGenre(db, 'MPB Fina', 'curated');
      const gB = await createSyntheticGenre(db, 'Eletrônica Ampla', 'deezer');

      // Albums 0,1 -> gA (weight 1.0); Albums 2,3 -> gB (weight 0.5)
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`,
        [albums[0], gA],
      );
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`,
        [albums[1], gA],
      );
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 0.5)`,
        [albums[2], gB],
      );
      await db.query(
        `insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 0.5)`,
        [albums[3], gB],
      );

      // u & same: [9, 9, 5, 5] => mu = (28+21)/7 = 7.0
      // affinity(gA) = (2 + 2) * 1.0 = +4.0, affinity(gB) = (-2 - 2) * 0.5 = -2.0
      // opp: [5, 5, 9, 9] => mu = 7.0 => affinity(gA) = -4.0, affinity(gB) = +2.0 (exact opposite!)
      // flat: [7, 7, 7, 7] => mu = 7.0 => affinity(gA) = 0, affinity(gB) = 0 (zero vector -> s_genero null)
      const uScores = [9.0, 9.0, 5.0, 5.0];
      const oppScores = [5.0, 5.0, 9.0, 9.0];

      for (let i = 0; i < 4; i += 1) {
        await insertReview(db, { userId: u, albumId: albums[i]!, score: uScores[i]! });
        await insertReview(db, { userId: same, albumId: albums[i]!, score: uScores[i]! });
        await insertReview(db, { userId: opp, albumId: albums[i]!, score: oppScores[i]! });
        await insertReview(db, { userId: flat, albumId: albums[i]!, score: 7.0 });
      }

      await impersonateAuthenticated(db, u);

      // Verify genre_profile weights (1.0 vs 0.5)
      const profile = await db.query<{ genre_id: string; affinity: number }>(
        `select genre_id, affinity from public.genre_profile($1)`,
        [u],
      );
      const byGenre = new Map(profile.rows.map((r) => [r.genre_id, r.affinity]));
      expect(byGenre.get(gA)).toBeCloseTo(4.0, 6);
      expect(byGenre.get(gB)).toBeCloseTo(-2.0, 6);

      // Identical genre profiles -> s_genero = 100 and final_match = 0.7 * S + 0.3 * 100
      const sameMatch = (
        await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [u, same])
      ).rows[0]!;
      expect(sameMatch.s_genero).toBeCloseTo(100.0, 6);
      expect(sameMatch.final_match).toBeCloseTo(0.7 * sameMatch.s! + 0.3 * 100.0, 5);

      // Opposite genre profiles -> s_genero = 0 and final_match = 0.7 * S + 0.3 * 0
      const oppMatch = (
        await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [u, opp])
      ).rows[0]!;
      expect(oppMatch.s_genero).toBeCloseTo(0.0, 6);
      expect(oppMatch.final_match).toBeCloseTo(0.7 * oppMatch.s!, 5);

      // Zero genre vector -> s_genero = null
      const flatMatch = (
        await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [u, flat])
      ).rows[0]!;
      expect(flatMatch.s_genero).toBeNull();
      expect(flatMatch.final_match).toBeCloseTo(flatMatch.s!, 5);
    });
  });

  it('excludes hidden reviews (via review_visible_to) from match, details, group comparison, and feed', async () => {
    await withRollback(client, async (db) => {
      const reader = await createThrowawayUser(db, { prefix: 'm4', label: 'vis_r' });
      const author = await createThrowawayUser(db, { prefix: 'm4', label: 'vis_a' });
      const albums = await createSyntheticAlbums(db, {
        count: 3,
        prefix: 'Disco Match',
        year: 2023,
      });

      // Create group with reader & author and add album[2]
      await impersonateAuthenticated(db, reader);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Cego') as id`)
      ).rows[0]!.id;
      const token = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [groupId, reader],
        )
      ).rows[0]!.token;
      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
        [groupId, albums[2], reader],
      );

      await impersonateAuthenticated(db, author);
      await db.query(`select * from public.accept_invite($1)`, [token]);

      await resetRole(db);
      // Reader follows author so author appears in Seguindo & Tudo
      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        reader,
        author,
      ]);

      // Both review all 3 albums (common_count = 3)
      await insertReview(db, { userId: reader, albumId: albums[0]!, score: 9.0 });
      await insertReview(db, { userId: reader, albumId: albums[1]!, score: 8.0 });
      await insertReview(db, { userId: reader, albumId: albums[2]!, score: 9.0 });

      await insertReview(db, { userId: author, albumId: albums[0]!, score: 9.0 });
      await insertReview(db, { userId: author, albumId: albums[1]!, score: 8.0 });
      await insertReview(db, { userId: author, albumId: albums[2]!, score: 2.0 });

      // Redefine review_visible_to INSIDE this rolled-back transaction to hide author's review on album[2] from reader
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
        as $fn$
          select not (
            author_id = '${author}'::uuid
            and album_id = '${albums[2]}'::uuid
            and reader_id = '${reader}'::uuid
          );
        $fn$;
      `);

      await impersonateAuthenticated(db, reader);

      // 1. match_between: common_count drops from 3 to 2 => final_match is null!
      const match = (
        await db.query<MatchRow>(`select * from public.match_between($1, $2)`, [reader, author])
      ).rows[0]!;
      expect(match.common_count).toBe(2);
      expect(match.final_match).toBeNull();

      // 2. match_details: album[2] (which would be a 7-point clash) must not appear in clashes or agreements!
      const details = (
        await db.query<{
          agreements: Array<{ album_id: string }>;
          clashes: Array<{ album_id: string }>;
        }>(`select agreements, clashes from public.match_details($1, $2)`, [reader, author])
      ).rows[0]!;
      expect(details.clashes.some((c) => c.album_id === albums[2])).toBe(false);
      expect(details.agreements.some((a) => a.album_id === albums[2])).toBe(false);

      // 3. album_group_comparison on album[2]: only reader's 9.0 review is visible (mean = 9.0, count = 1)
      const cmp = await db.query<{ user_id: string; group_mean: number; rating_count: number }>(
        `select user_id, group_mean, rating_count from public.album_group_comparison($1, $2)`,
        [albums[2], groupId],
      );
      expect(cmp.rowCount).toBe(1);
      expect(cmp.rows[0]!.user_id).toBe(reader);
      expect(cmp.rows[0]!.group_mean).toBeCloseTo(9.0, 6);
      expect(cmp.rows[0]!.rating_count).toBe(1);

      // 4. home_feed: hidden review on album[2] must not appear on any tab
      for (const tab of ['tudo', 'grupos', 'seguindo']) {
        const feed = await db.query<{ album_id: string; author_id: string }>(
          `select album_id, author_id from public.home_feed($1, 30, null, null)`,
          [tab],
        );
        const leaked = feed.rows.some(
          (row) => row.author_id === author && row.album_id === albums[2],
        );
        expect(leaked).toBe(false);
      }
    });
  });

  it('excludes open blind-round reviews >= 8 from match_details and RLS suggestion queries for unrated members', async () => {
    await withRollback(client, async (db) => {
      const reader = await createThrowawayUser(db, { prefix: 'm4', label: 'blind_r' });
      const author = await createThrowawayUser(db, { prefix: 'm4', label: 'blind_a' });
      const [publicAlbum, blindAlbum] = await createSyntheticAlbums(db, {
        count: 2,
        prefix: 'Disco Match',
        year: 2023,
      });

      await impersonateAuthenticated(db, reader);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Cego Match') as id`)
      ).rows[0]!.id;
      const token = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [groupId, reader],
        )
      ).rows[0]!.token;

      await impersonateAuthenticated(db, author);
      await db.query(`select * from public.accept_invite($1)`, [token]);

      await resetRole(db);
      // Open blind round on blindAlbum where author rates 9.5 (>= 8) and reader has not rated yet
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '48 hours', now() - interval '1 hour', now() + interval '5 days')`,
        [groupId, blindAlbum, reader],
      );

      await insertReview(db, { userId: author, albumId: publicAlbum!, score: 9.0 });
      await insertReview(db, { userId: author, albumId: blindAlbum!, score: 9.5 });

      await impersonateAuthenticated(db, reader);

      // match_details must not include blindAlbum
      const details = (
        await db.query<{
          agreements: Array<{ album_id: string }>;
          clashes: Array<{ album_id: string }>;
        }>(`select agreements, clashes from public.match_details($1, $2)`, [reader, author])
      ).rows[0]!;
      expect(details.agreements.some((a) => a.album_id === blindAlbum)).toBe(false);
      expect(details.clashes.some((c) => c.album_id === blindAlbum)).toBe(false);

      // Suggestion query (author's reviews >= 8 visible to reader) returns publicAlbum only, never blindAlbum
      const suggestionRows = (
        await db.query<{ album_id: string }>(
          `select album_id from public.reviews where user_id = $1 and score >= 8 order by score desc`,
          [author],
        )
      ).rows;
      expect(suggestionRows.map((r) => r.album_id)).toEqual([publicAlbum]);
    });
  });

  it('blocks non-members from group_match_ranking and album_group_comparison while serving accurate group stats to members', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, { prefix: 'm4', label: 'grp_own' });
      const member = await createThrowawayUser(db, { prefix: 'm4', label: 'grp_mem' });
      const outsider = await createThrowawayUser(db, { prefix: 'm4', label: 'grp_out' });
      const albums = await createSyntheticAlbums(db, {
        count: 3,
        prefix: 'Disco Match',
        year: 2023,
      });

      await impersonateAuthenticated(db, owner);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Privado M4') as id`)
      ).rows[0]!.id;
      const token = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [groupId, owner],
        )
      ).rows[0]!.token;

      await impersonateAuthenticated(db, member);
      await db.query(`select * from public.accept_invite($1)`, [token]);

      await resetRole(db);
      // Both members rate 3 albums so they have a final match and group comparison on album[0]
      await insertReview(db, { userId: owner, albumId: albums[0]!, score: 9.0 });
      await insertReview(db, { userId: owner, albumId: albums[1]!, score: 8.0 });
      await insertReview(db, { userId: owner, albumId: albums[2]!, score: 7.0 });

      await insertReview(db, { userId: member, albumId: albums[0]!, score: 7.0 });
      await insertReview(db, { userId: member, albumId: albums[1]!, score: 8.0 });
      await insertReview(db, { userId: member, albumId: albums[2]!, score: 7.0 });

      // Outsider gets 0 rows from both group functions
      await impersonateAuthenticated(db, outsider);
      const outsiderRanking = await db.query(`select * from public.group_match_ranking($1)`, [
        groupId,
      ]);
      expect(outsiderRanking.rowCount).toBe(0);

      const outsiderComparison = await db.query(
        `select * from public.album_group_comparison($1, $2)`,
        [albums[0], groupId],
      );
      expect(outsiderComparison.rowCount).toBe(0);

      // Member gets the pair ranking and exact population std dev on album[0] (9.0 and 7.0 -> mean 8.0, stddev_pop 1.0)
      await impersonateAuthenticated(db, member);
      const memberRanking = await db.query<{ final_match: number; common_count: number }>(
        `select final_match, common_count from public.group_match_ranking($1)`,
        [groupId],
      );
      expect(memberRanking.rowCount).toBe(1);
      expect(memberRanking.rows[0]!.common_count).toBe(3);
      expect(memberRanking.rows[0]!.final_match).toBeGreaterThan(50);

      const memberComparison = await db.query<{
        group_mean: number;
        group_stddev: number;
        rating_count: number;
        member_count: number;
      }>(
        `select group_mean, group_stddev, rating_count, member_count from public.album_group_comparison($1, $2)`,
        [albums[0], groupId],
      );
      expect(memberComparison.rowCount).toBe(2);
      expect(memberComparison.rows[0]!.group_mean).toBeCloseTo(8.0, 6);
      expect(memberComparison.rows[0]!.group_stddev).toBeCloseTo(1.0, 6);
      expect(memberComparison.rows[0]!.rating_count).toBe(2);
      expect(memberComparison.rows[0]!.member_count).toBe(2);
    });
  });
});
