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
    '[db tests] Skipping M8a public-profile tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function expectPermissionDenied(
  client: Client,
  sql: string,
  params: unknown[] = [],
): Promise<void> {
  await client.query('savepoint sp_perm_denied');
  let caught: unknown = null;
  try {
    await client.query(sql, params);
  } catch (err) {
    caught = err;
  } finally {
    await client.query('rollback to savepoint sp_perm_denied');
    await client.query('release savepoint sp_perm_denied');
  }

  expect(caught, `Expected permission denied for SQL: ${sql}`).toBeInstanceOf(Error);
  expect((caught as Error).message).toMatch(/permission denied/i);
}

describe.skipIf(!DB_URL)('M8a public profiles for anon visitors', () => {
  let client: Client;
  let ninaId: string;
  let rafaId: string;
  let acabouChorareId: string;
  let blondeId: string;
  let openRoundId: string;
  let albumNinaNeverReviewedId: string;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    const { rows: users } = await client.query<{ id: string; username: string }>(
      `select id, username::text as username
       from public.profiles
       where username in ('nina', 'rafa')`,
    );
    const byUsername = new Map(users.map((row) => [row.username.toLowerCase(), row.id]));
    const foundNina = byUsername.get('nina');
    const foundRafa = byUsername.get('rafa');

    if (!foundNina || !foundRafa) {
      throw new Error('Seeded profiles nina and rafa must exist before running M8a DB tests.');
    }

    ninaId = foundNina;
    rafaId = foundRafa;

    // Seeded open Round 5 in "Domingo de Disco" for album Acabou Chorare.
    const { rows: roundRows } = await client.query<{ round_id: string; album_id: string }>(
      `select r.id as round_id, r.album_id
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
      throw new Error(
        'Seeded open Round 5 (Acabou Chorare) in Domingo de Disco must exist before running M8a DB tests.',
      );
    }

    openRoundId = roundRows[0].round_id;
    acabouChorareId = roundRows[0].album_id;

    const { rows: blondeRows } = await client.query<{ id: string }>(
      `select id from public.albums where title ilike 'Blonde' limit 1`,
    );
    if (!blondeRows[0]) {
      throw new Error('Seeded album Blonde must exist before running M8a DB tests.');
    }
    blondeId = blondeRows[0].id;

    // Any catalog album Nina has not reviewed (picked as superuser, before impersonation).
    const { rows: unreviewedRows } = await client.query<{ id: string }>(
      `select a.id from public.albums a
       where not exists (
         select 1 from public.reviews r where r.user_id = $1 and r.album_id = a.id
       )
       limit 1`,
      [ninaId],
    );
    if (!unreviewedRows[0]) {
      throw new Error('Expected at least one catalog album that Nina has not reviewed.');
    }
    albumNinaNeverReviewedId = unreviewedRows[0].id;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('allows anon to read public profile basics, follows, visible reviews, tags, Top 4, and stats while hiding open-round reviews', async () => {
    await withRollback(client, async (db) => {
      // Pin Acabou Chorare to Nina's Top 4 (slot 4) inside this rolled-back transaction to verify
      // that even Top 4 never leaks an open-round album to anon.
      await db.query(
        `insert into public.profile_top_albums (user_id, position, album_id)
         values ($1, 4, $2)
         on conflict (user_id, position) do update set album_id = excluded.album_id`,
        [ninaId, acabouChorareId],
      );

      // Count Nina's total reviews as superuser (includes Acabou Chorare)
      const totalReviewsRes = await db.query<{ c: number; acabou_review_id: string | null }>(
        `select
           count(*)::int as c,
           max(case when album_id = $2 then id::text else null end) as acabou_review_id
         from public.reviews
         where user_id = $1`,
        [ninaId, acabouChorareId],
      );
      const totalNinaReviews = totalReviewsRes.rows[0]!.c;
      const acabouReviewId = totalReviewsRes.rows[0]!.acabou_review_id;
      expect(totalNinaReviews).toBeGreaterThanOrEqual(2);
      expect(acabouReviewId).toBeTruthy();

      await impersonateAnon(db);

      // 1. Public profile basics
      const profileRes = await db.query<{
        id: string;
        username: string;
        display_name: string;
        is_public: boolean;
      }>(
        `select id, username::text as username, display_name, is_public
         from public.profiles
         where username = 'nina'`,
      );
      expect(profileRes.rows).toHaveLength(1);
      expect(profileRes.rows[0]).toMatchObject({
        id: ninaId,
        username: 'nina',
        display_name: 'Nina',
        is_public: true,
      });

      // 2. Follower/following counts and follows
      const countsRes = await db.query<{ followers_count: number; following_count: number }>(
        `select followers_count, following_count
         from public.profile_follow_counts
         where profile_id = $1`,
        [ninaId],
      );
      expect(countsRes.rows).toHaveLength(1);
      expect(countsRes.rows[0]!.followers_count).toBeGreaterThan(0);

      const followsRes = await db.query(
        `select follower_id, followee_id from public.follows where followee_id = $1`,
        [ninaId],
      );
      expect(followsRes.rows.length).toBe(countsRes.rows[0]!.followers_count);

      // 3. Visible reviews include Blonde (with album + favorite track + tags) and EXCLUDE Acabou Chorare
      const reviewsRes = await db.query<{
        id: string;
        album_id: string;
        album_title: string;
        track_title: string | null;
      }>(
        `select r.id, r.album_id, a.title as album_title, t.title as track_title
         from public.reviews r
         join public.albums a on a.id = r.album_id
         left join public.tracks t on t.id = r.favorite_track_id
         where r.user_id = $1`,
        [ninaId],
      );
      expect(reviewsRes.rows).toHaveLength(totalNinaReviews - 1);
      expect(reviewsRes.rows.some((r) => r.album_id === blondeId)).toBe(true);
      expect(reviewsRes.rows.some((r) => r.album_id === acabouChorareId)).toBe(false);

      // 4. Review tags: hidden for open-round review, visible for normal reviews
      const hiddenTagsRes = await db.query(
        `select tag from public.review_tags where review_id = $1`,
        [acabouReviewId],
      );
      expect(hiddenTagsRes.rows).toHaveLength(0);

      const blondeReviewId = reviewsRes.rows.find((r) => r.album_id === blondeId)!.id;
      const visibleTagsRes = await db.query(
        `select tag from public.review_tags where review_id = $1`,
        [blondeReviewId],
      );
      expect(visibleTagsRes.rows.length).toBeGreaterThan(0);

      // 5. Top 4 of a public profile is visible to anon, like it is to every logged-in reader
      //    (M2 policy `using (true)`). It carries no score, so a group member who logs out learns
      //    nothing they couldn't see logged in (hardening migration 20261221010000).
      const topAlbumsRes = await db.query<{ album_id: string }>(
        `select album_id from public.profile_top_albums where user_id = $1`,
        [ninaId],
      );
      expect(topAlbumsRes.rows.some((row) => row.album_id === acabouChorareId)).toBe(true);

      // 6. Stats views (security_invoker) exclude the open-round review
      const statsRes = await db.query<{ review_count: number; average_score: string }>(
        `select review_count, average_score from public.profile_review_stats where user_id = $1`,
        [ninaId],
      );
      expect(statsRes.rows[0]!.review_count).toBe(totalNinaReviews - 1);

      const distRes = await db.query<{ score: string; review_count: number }>(
        `select score, review_count from public.profile_score_distribution where user_id = $1`,
        [ninaId],
      );
      const distSum = distRes.rows.reduce((sum, row) => sum + row.review_count, 0);
      expect(distSum).toBe(totalNinaReviews - 1);

      // 7. review_visible_to() direct checks + anti-probing
      const visVisible = (
        await db.query<{ v: boolean }>(`select public.review_visible_to($1, $2, null) as v`, [
          ninaId,
          blondeId,
        ])
      ).rows[0]!.v;
      expect(visVisible).toBe(true);

      const visHidden = (
        await db.query<{ v: boolean }>(`select public.review_visible_to($1, $2, null) as v`, [
          ninaId,
          acabouChorareId,
        ])
      ).rows[0]!.v;
      expect(visHidden).toBe(false);

      const visProbeAsUser = (
        await db.query<{ v: boolean }>(`select public.review_visible_to($1, $2, $3) as v`, [
          ninaId,
          acabouChorareId,
          ninaId,
        ])
      ).rows[0]!.v;
      expect(visProbeAsUser).toBe(false);

      // Anti-probing for anon: an album the author never reviewed is "false" exactly like a
      // hidden one, so calling the function directly can't reveal which album is in an open round.
      const visNeverReviewed = (
        await db.query<{ v: boolean }>(`select public.review_visible_to($1, $2, null) as v`, [
          ninaId,
          albumNinaNeverReviewedId,
        ])
      ).rows[0]!.v;
      expect(visNeverReviewed).toBe(false);

      // 8. Once Round 5 closes, anon can see Acabou Chorare and stats reflect all reviews
      await resetRole(db);
      await db.query(`update public.rounds set closes_at = now() - interval '1 minute' where id = $1`, [
        openRoundId,
      ]);

      await impersonateAnon(db);
      const afterCloseReviews = await db.query<{ album_id: string }>(
        `select album_id from public.reviews where user_id = $1`,
        [ninaId],
      );
      expect(afterCloseReviews.rows).toHaveLength(totalNinaReviews);
      expect(afterCloseReviews.rows.some((r) => r.album_id === acabouChorareId)).toBe(true);

      const afterCloseStats = await db.query<{ review_count: number }>(
        `select review_count from public.profile_review_stats where user_id = $1`,
        [ninaId],
      );
      expect(afterCloseStats.rows[0]!.review_count).toBe(totalNinaReviews);
    });
  });

  it('hides the entire profile, reviews, tags, Top 4, stats, and follows from anon when is_public = false while keeping logged-in access intact', async () => {
    await withRollback(client, async (db) => {
      // Nina sets her own profile to private as authenticated user
      await impersonateAuthenticated(db, ninaId);
      const updateRes = await db.query<{ is_public: boolean }>(
        `update public.profiles set is_public = false where id = $1 returning is_public`,
        [ninaId],
      );
      expect(updateRes.rowCount).toBe(1);
      expect(updateRes.rows[0]!.is_public).toBe(false);

      // Also verify anti-probing: authenticated user cannot call review_visible_to(..., null)
      const authProbeNull = (
        await db.query<{ v: boolean }>(`select public.review_visible_to($1, $2, null) as v`, [
          rafaId,
          blondeId,
        ])
      ).rows[0]!.v;
      expect(authProbeNull).toBe(false);

      // Switch to anon: Nina disappears everywhere
      await resetRole(db);
      await impersonateAnon(db);

      expect(
        (await db.query(`select id from public.profiles where id = $1`, [ninaId])).rows,
      ).toHaveLength(0);
      expect(
        (await db.query(`select id from public.reviews where user_id = $1`, [ninaId])).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            `select rt.tag
             from public.review_tags rt
             where rt.review_id in (select id from public.reviews where user_id = $1)`,
            [ninaId],
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (await db.query(`select album_id from public.profile_top_albums where user_id = $1`, [ninaId]))
          .rows,
      ).toHaveLength(0);
      expect(
        (await db.query(`select user_id from public.profile_review_stats where user_id = $1`, [ninaId]))
          .rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            `select score from public.profile_score_distribution where user_id = $1`,
            [ninaId],
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            `select profile_id from public.profile_follow_counts where profile_id = $1`,
            [ninaId],
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(
            `select follower_id from public.follows where follower_id = $1 or followee_id = $1`,
            [ninaId],
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query<{ v: boolean }>(`select public.review_visible_to($1, $2, null) as v`, [
            ninaId,
            blondeId,
          ])
        ).rows[0]!.v,
      ).toBe(false);

      // Logged-in user (Rafa) still sees Nina's profile and reviews
      await resetRole(db);
      await impersonateAuthenticated(db, rafaId);

      const rafaSeesProfile = await db.query(
        `select id, is_public from public.profiles where id = $1`,
        [ninaId],
      );
      expect(rafaSeesProfile.rows).toHaveLength(1);

      const rafaSeesReviews = await db.query(
        `select id from public.reviews where user_id = $1`,
        [ninaId],
      );
      expect(rafaSeesReviews.rows.length).toBeGreaterThan(0);
    });
  });

  it('denies anon from reading private tables/views/functions and denies all writes', async () => {
    await withRollback(client, async (db) => {
      await impersonateAnon(db);

      const forbiddenReads = [
        `select * from public.groups`,
        `select * from public.group_members`,
        `select * from public.group_invites`,
        `select * from public.group_albums`,
        `select * from public.group_album_stats`,
        `select * from public.rounds`,
        `select * from public.round_progress('${openRoundId}'::uuid)`,
        `select * from public.comments`,
        `select * from public.reactions`,
        `select * from public.notifications`,
        `select * from public.listen_queue`,
        `select * from public.genres`,
        `select * from public.album_genres`,
        `select * from public.album_review_stats`,
        `select * from public.search_profiles('nina', 10)`,
        `select * from public.smoothed_mean('${ninaId}'::uuid)`,
        `select * from public.genre_profile('${ninaId}'::uuid)`,
        `select * from public.match_between('${ninaId}'::uuid, '${rafaId}'::uuid)`,
        `select * from public.match_details('${ninaId}'::uuid, '${rafaId}'::uuid)`,
        `select * from public.home_feed('tudo', 10, null, null)`,
        `select * from public.match_recommendations(10)`,
        `select * from public.personal_retrospective('mes')`,
        `select * from auth.users`,
      ];

      for (const sql of forbiddenReads) {
        await expectPermissionDenied(db, sql);
      }

      const forbiddenWrites = [
        `update public.profiles set bio = 'hack' where id = '${ninaId}'::uuid`,
        `insert into public.follows (follower_id, followee_id) values ('${ninaId}'::uuid, '${rafaId}'::uuid)`,
        `delete from public.follows where follower_id = '${ninaId}'::uuid`,
        `insert into public.reviews (user_id, album_id, score) values ('${ninaId}'::uuid, '${blondeId}'::uuid, 5.0)`,
        `delete from public.reviews where user_id = '${ninaId}'::uuid`,
        `delete from public.profile_top_albums where user_id = '${ninaId}'::uuid`,
      ];

      for (const sql of forbiddenWrites) {
        await expectPermissionDenied(db, sql);
      }
    });
  });
});
