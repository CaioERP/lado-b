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

if (!DB_URL) {
  console.warn(
    '[db tests] Skipping M5 blind-rule & rounds tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function resetRole(client: Client): Promise<void> {
  await client.query('reset role');
}

async function expectQueryError(
  client: Client,
  sql: string,
  params: unknown[],
  pattern: RegExp,
): Promise<void> {
  await client.query('savepoint expect_err_sp');
  let caught: unknown = null;
  try {
    await client.query(sql, params);
  } catch (err) {
    caught = err;
  } finally {
    await client.query('rollback to savepoint expect_err_sp');
    await client.query('release savepoint expect_err_sp');
  }

  expect(caught).toBeInstanceOf(Error);
  expect((caught as Error).message).toMatch(pattern);
}

async function createThrowawayUser(db: Client, label: string): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const email = `m5-test-${label}-${suffix}@ladob.dev`;
  const username = `m5_${label}_${suffix}`.slice(0, 20);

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
      $3::jsonb,
      now(),
      now()
    )`,
    [id, email, JSON.stringify({ full_name: `Teste ${label}` })],
  );

  await db.query(`update public.profiles set username = $1 where id = $2`, [username, id]);
  return id;
}

async function createSyntheticAlbums(db: Client, count: number): Promise<string[]> {
  const base = Math.floor(1_500_000_000 + Math.random() * 400_000_000);
  const ids: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.albums (deezer_id, title, artist, year, track_count)
       values ($1, $2, $3, 2024, 1)
       returning id`,
      [base + i, `Disco Rodada ${i + 1}`, `Artista ${i + 1}`],
    );
    ids.push(rows[0]!.id);
  }

  return ids;
}

async function createSyntheticGenre(db: Client, name: string): Promise<string> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${suffix}`;
  const { rows } = await db.query<{ id: string }>(
    `insert into public.genres (slug, name, source) values ($1, $2, 'curated') returning id`,
    [slug, name],
  );
  return rows[0]!.id;
}

async function createGroupWithMembers(
  db: Client,
  name: string,
  ownerId: string,
  otherMemberIds: string[],
  options?: { roundDurationDays?: number; pickerTimeoutHours?: number },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.groups (name, owner_id, round_duration_days, picker_timeout_hours)
     values ($1, $2, $3, $4)
     returning id`,
    [name, ownerId, options?.roundDurationDays ?? 7, options?.pickerTimeoutHours ?? 48],
  );
  const groupId = rows[0]!.id;

  await db.query(
    `insert into public.group_members (group_id, user_id, role, rotation_order)
     values ($1, $2, 'owner', 1)`,
    [groupId, ownerId],
  );

  for (let i = 0; i < otherMemberIds.length; i += 1) {
    await db.query(
      `insert into public.group_members (group_id, user_id, role, rotation_order)
       values ($1, $2, 'member', $3)`,
      [groupId, otherMemberIds[i]!, i + 2],
    );
  }

  return groupId;
}

async function insertReview(
  db: Client,
  userId: string,
  albumId: string,
  score: number,
  body?: string,
  tags?: string[],
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.reviews (user_id, album_id, score, body)
     values ($1, $2, $3, $4)
     returning id`,
    [userId, albumId, score, body ?? null],
  );
  const reviewId = rows[0]!.id;

  for (const tag of tags ?? []) {
    await db.query(`insert into public.review_tags (review_id, tag) values ($1, $2)`, [
      reviewId,
      tag,
    ]);
  }

  return reviewId;
}

describe.skipIf(!DB_URL)('M5 blind rule (review_visible_to) and rounds lifecycle', () => {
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

  it('prevents ANY leak of a hidden score across every table, view, and function (including another shared group)', async () => {
    await withRollback(client, async (db) => {
      // author (Nina), reader (Você — unrated on secret album), thirdMember (Rafa — rated), stranger (not in any group)
      const author = await createThrowawayUser(db, 'author');
      const reader = await createThrowawayUser(db, 'reader');
      const peer = await createThrowawayUser(db, 'peer');
      const stranger = await createThrowawayUser(db, 'stranger');

      // 4 albums: albums[0..2] are normal baseline albums; albums[3] is the OPEN blind round album.
      const albums = await createSyntheticAlbums(db, 4);
      const [a0, a1, a2, secretAlbum] = albums as [string, string, string, string];

      const genreCommon = await createSyntheticGenre(db, 'mpb-blind');
      const genreSecret = await createSyntheticGenre(db, 'secret-jazz');

      for (const a of [a0, a1, a2]) {
        await db.query(`insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`, [
          a,
          genreCommon,
        ]);
      }
      await db.query(`insert into public.album_genres (album_id, genre_id, weight) values ($1, $2, 1.0)`, [
        secretAlbum,
        genreSecret,
      ]);

      // Group A: has an OPEN round on secretAlbum.
      const groupA = await createGroupWithMembers(db, 'Grupo Rodada A', author, [reader, peer]);
      // Group B: ANOTHER shared group between author, reader, and peer WITHOUT any round.
      const groupB = await createGroupWithMembers(db, 'Grupo Sem Rodada B', author, [reader, peer]);

      // Put secretAlbum in BOTH Group A and Group B!
      for (const grp of [groupA, groupB]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [grp, secretAlbum, author],
        );
      }

      // reader follows author so home_feed('seguindo') and home_feed('tudo') would include author's reviews.
      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        reader,
        author,
      ]);

      // Baseline visible reviews on a0, a1, a2 (so author, reader, and peer have valid matches & stats).
      // author baseline: 8.0, 8.0, 8.0 -> count 3, avg 8.00, smoothed_mean = (24 + 21) / 6 = 7.5
      await insertReview(db, author, a0, 8.0);
      await insertReview(db, author, a1, 8.0);
      await insertReview(db, author, a2, 8.0);

      await insertReview(db, reader, a0, 8.0);
      await insertReview(db, reader, a1, 8.0);
      await insertReview(db, reader, a2, 8.0);

      await insertReview(db, peer, a0, 8.0);
      await insertReview(db, peer, a1, 8.0);
      await insertReview(db, peer, a2, 8.0);

      // Snapshot author's baseline stats and match from reader's POV BEFORE secret review exists.
      await impersonateAuthenticated(db, reader);
      const baselineMatchReaderAuthor = (
        await db.query<{ common_count: number; final_match: number; s_genero: number | null }>(
          `select common_count, final_match, s_genero from public.match_between($1, $2)`,
          [reader, author],
        )
      ).rows[0]!;
      const baselineMatchAuthorPeer = (
        await db.query<{ common_count: number; final_match: number }>(
          `select common_count, final_match from public.match_between($1, $2)`,
          [author, peer],
        )
      ).rows[0]!;
      const baselineGroupBRanking = (
        await db.query<{ user_a_id: string; user_b_id: string; common_count: number; final_match: number }>(
          `select user_a_id, user_b_id, common_count, final_match from public.group_match_ranking($1)`,
          [groupB],
        )
      ).rows;
      await resetRole(db);

      // Start an OPEN round on secretAlbum in Group A (opens_at = now - 1h, closes_at = now + 5d).
      const { rows: roundRows } = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '48 hours', now() - interval '1 hour', now() + interval '5 days')
         returning id`,
        [groupA, secretAlbum, author],
      );
      const roundId = roundRows[0]!.id;

      // Author and peer publish EXTREME scores on secretAlbum (2.0 and 10.0) with tags & body!
      // If leaked, these would drastically change averages, distributions, matches, genre profiles, etc.
      const authorSecretReviewId = await insertReview(
        db,
        author,
        secretAlbum,
        2.0,
        'SEGREDO_DA_RODADA_AUTHOR',
        ['Superestimado'],
      );
      await insertReview(db, peer, secretAlbum, 10.0, 'SEGREDO_DA_RODADA_PEER', ['Clássico']);

      // === READER (has NOT rated secretAlbum) ===
      await impersonateAuthenticated(db, reader);

      // 1. Direct SELECT on public.reviews
      const directReviews = await db.query(
        `select id, score, body from public.reviews where album_id = $1`,
        [secretAlbum],
      );
      expect(directReviews.rows).toHaveLength(0);

      // 2. Direct SELECT on public.review_tags
      const directTags = await db.query(
        `select review_id, tag from public.review_tags where review_id = $1`,
        [authorSecretReviewId],
      );
      expect(directTags.rows).toHaveLength(0);

      // 3. profile_review_stats & profile_score_distribution for author
      const authorStats = (
        await db.query<{ review_count: number; average_score: string }>(
          `select review_count, average_score from public.profile_review_stats where user_id = $1`,
          [author],
        )
      ).rows[0]!;
      expect(authorStats.review_count).toBe(3); // NOT 4!
      expect(Number(authorStats.average_score)).toBeCloseTo(8.0, 2); // NOT 6.5!

      const authorDist = (
        await db.query<{ score: string; review_count: number }>(
          `select score, review_count from public.profile_score_distribution where user_id = $1`,
          [author],
        )
      ).rows;
      expect(authorDist.some((row) => Number(row.score) === 2.0)).toBe(false);

      // 4. album_review_stats for secretAlbum
      const albumStats = (
        await db.query<{ review_count: number; average_score: string | null }>(
          `select review_count, average_score from public.album_review_stats where album_id = $1`,
          [secretAlbum],
        )
      ).rows[0]!;
      expect(albumStats.review_count).toBe(0);
      expect(albumStats.average_score).toBeNull();

      // 5. group_album_stats in Group A (same group) AND Group B (another shared group without a round!)
      const statsGroupA = (
        await db.query<{ rated_count: number; average_score: string | null }>(
          `select rated_count, average_score from public.group_album_stats where group_id = $1 and album_id = $2`,
          [groupA, secretAlbum],
        )
      ).rows[0]!;
      expect(statsGroupA.rated_count).toBe(0);
      expect(statsGroupA.average_score).toBeNull();

      const statsGroupB = (
        await db.query<{ rated_count: number; average_score: string | null }>(
          `select rated_count, average_score from public.group_album_stats where group_id = $1 and album_id = $2`,
          [groupB, secretAlbum],
        )
      ).rows[0]!;
      expect(statsGroupB.rated_count).toBe(0);
      expect(statsGroupB.average_score).toBeNull();

      // 6. home_feed across ALL tabs (tudo, grupos, seguindo)
      for (const tab of ['tudo', 'grupos', 'seguindo'] as const) {
        const feedRows = (
          await db.query<{ album_id: string }>(
            `select album_id from public.home_feed($1, 50, null, null)`,
            [tab],
          )
        ).rows;
        expect(feedRows.some((row) => row.album_id === secretAlbum)).toBe(false);
      }

      // 7. smoothed_mean, genre_profile, match_between, match_details
      const smoothedAuthor = (
        await db.query<{ mu: number }>(`select public.smoothed_mean($1) as mu`, [author])
      ).rows[0]!.mu;
      // Only 3 visible reviews of 8.0 => (24 + 21) / 6 = 7.5 (would be (26 + 21)/7 = 6.71 if leaked)
      expect(smoothedAuthor).toBeCloseTo(7.5, 6);

      const authorGenres = (
        await db.query<{ genre_id: string }>(`select genre_id from public.genre_profile($1)`, [
          author,
        ])
      ).rows;
      expect(authorGenres.some((row) => row.genre_id === genreSecret)).toBe(false);

      const currentMatchReaderAuthor = (
        await db.query<{ common_count: number; final_match: number; s_genero: number | null }>(
          `select common_count, final_match, s_genero from public.match_between($1, $2)`,
          [reader, author],
        )
      ).rows[0]!;
      expect(currentMatchReaderAuthor).toEqual(baselineMatchReaderAuthor);

      // Even author <-> peer match must NOT include secretAlbum when queried by reader!
      const currentMatchAuthorPeer = (
        await db.query<{ common_count: number; final_match: number }>(
          `select common_count, final_match from public.match_between($1, $2)`,
          [author, peer],
        )
      ).rows[0]!;
      expect(currentMatchAuthorPeer).toEqual(baselineMatchAuthorPeer);

      const details = (
        await db.query<{
          agreements: Array<{ album_id: string }>;
          clashes: Array<{ album_id: string }>;
          common_genres: Array<{ genre_id: string }>;
          divergent_genres: Array<{ genre_id: string }>;
        }>(`select * from public.match_details($1, $2)`, [author, peer])
      ).rows[0]!;
      expect(details.agreements.some((x) => x.album_id === secretAlbum)).toBe(false);
      expect(details.clashes.some((x) => x.album_id === secretAlbum)).toBe(false);
      expect(details.common_genres.some((x) => x.genre_id === genreSecret)).toBe(false);
      expect(details.divergent_genres.some((x) => x.genre_id === genreSecret)).toBe(false);

      // 8. album_group_comparison in Group A AND Group B
      const compA = await db.query(
        `select * from public.album_group_comparison($1, $2)`,
        [secretAlbum, groupA],
      );
      expect(compA.rows).toHaveLength(0);

      const compB = await db.query(
        `select * from public.album_group_comparison($1, $2)`,
        [secretAlbum, groupB],
      );
      expect(compB.rows).toHaveLength(0);

      // 9. group_match_ranking in Group A AND Group B (unchanged from baseline!)
      const rankingA = (
        await db.query<{ user_a_id: string; user_b_id: string; common_count: number; final_match: number }>(
          `select user_a_id, user_b_id, common_count, final_match from public.group_match_ranking($1)`,
          [groupA],
        )
      ).rows;
      const rankingB = (
        await db.query<{ user_a_id: string; user_b_id: string; common_count: number; final_match: number }>(
          `select user_a_id, user_b_id, common_count, final_match from public.group_match_ranking($1)`,
          [groupB],
        )
      ).rows;
      expect(rankingA).toEqual(baselineGroupBRanking);
      expect(rankingB).toEqual(baselineGroupBRanking);

      // 10. Anti-probing: review_visible_to(author, secretAlbum, otherUser) returns false when reader_id <> auth.uid()
      const probe = (
        await db.query<{ vis: boolean }>(
          `select public.review_visible_to($1, $2, $3) as vis`,
          [author, secretAlbum, peer],
        )
      ).rows[0]!;
      expect(probe.vis).toBe(false);

      // 11. round_progress returns booleans only (never score) for members
      const progressRows = (
        await db.query<{ user_id: string; has_reviewed: boolean }>(
          `select user_id, has_reviewed from public.round_progress($1)`,
          [roundId],
        )
      ).rows;
      expect(progressRows).toHaveLength(3);
      expect(progressRows.find((r) => r.user_id === author)?.has_reviewed).toBe(true);
      expect(progressRows.find((r) => r.user_id === peer)?.has_reviewed).toBe(true);
      expect(progressRows.find((r) => r.user_id === reader)?.has_reviewed).toBe(false);

      // === AUTHOR ALWAYS SEES OWN REVIEW ===
      await resetRole(db);
      await impersonateAuthenticated(db, author);
      const authorOwn = await db.query<{ id: string; score: string }>(
        `select id, score from public.reviews where album_id = $1 and user_id = $2`,
        [secretAlbum, author],
      );
      expect(authorOwn.rows).toHaveLength(1);
      expect(Number(authorOwn.rows[0]!.score)).toBe(2.0);
      // Author has reviewed secretAlbum, so author ALSO sees peer's review!
      const authorAll = await db.query(
        `select user_id from public.reviews where album_id = $1`,
        [secretAlbum],
      );
      expect(authorAll.rows).toHaveLength(2);

      // === STRANGER (shares NO group with author) SEES THE REVIEW (documented roadmap rule) ===
      await resetRole(db);
      await impersonateAuthenticated(db, stranger);
      const strangerReviews = await db.query(
        `select user_id, score from public.reviews where album_id = $1`,
        [secretAlbum],
      );
      expect(strangerReviews.rows).toHaveLength(2);

      // Stranger CANNOT call round_progress
      await expectQueryError(
        db,
        `select * from public.round_progress($1)`,
        [roundId],
        /not_a_member/,
      );

      // === READER PUBLISHES OWN REVIEW -> UNLOCKS VISIBILITY; DELETES IT -> LOSES VISIBILITY AGAIN ===
      await resetRole(db);
      await impersonateAuthenticated(db, reader);

      await db.query(
        `insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.5)`,
        [reader, secretAlbum],
      );

      const unlockedReviews = await db.query(
        `select user_id, score from public.reviews where album_id = $1`,
        [secretAlbum],
      );
      expect(unlockedReviews.rows).toHaveLength(3);

      const unlockedTags = await db.query(
        `select tag from public.review_tags where review_id = $1`,
        [authorSecretReviewId],
      );
      expect(unlockedTags.rows).toHaveLength(1);

      // Reader deletes own review -> hidden again!
      await db.query(
        `delete from public.reviews where user_id = $1 and album_id = $2`,
        [reader, secretAlbum],
      );

      const relockedReviews = await db.query(
        `select user_id from public.reviews where album_id = $1`,
        [secretAlbum],
      );
      expect(relockedReviews.rows).toHaveLength(0);

      // === AFTER closes_at -> EVERYONE SEES IT EVEN WITHOUT REVIEWING ===
      await resetRole(db);
      await db.query(
        `update public.rounds set closes_at = now() - interval '1 minute' where id = $1`,
        [roundId],
      );

      await impersonateAuthenticated(db, reader);
      const afterCloseReviews = await db.query(
        `select user_id, score from public.reviews where album_id = $1`,
        [secretAlbum],
      );
      expect(afterCloseReviews.rows).toHaveLength(2);
    });
  });

  it('enforces single non-closed round per group, picker ownership, rotation, timeout looping, departures, stop_rounds, and member-only access', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'owner');
      const m2 = await createThrowawayUser(db, 'm2');
      const m3 = await createThrowawayUser(db, 'm3');
      const m4 = await createThrowawayUser(db, 'm4');
      const outsider = await createThrowawayUser(db, 'outsider');
      const [album1, album2] = (await createSyntheticAlbums(db, 2)) as [string, string];

      const groupId = await createGroupWithMembers(db, 'Grupo Rodizio', owner, [m2, m3, m4], {
        roundDurationDays: 7,
        pickerTimeoutHours: 24,
      });

      // Outsider cannot start_rounds, stop_rounds, or advance_group_rounds
      await impersonateAuthenticated(db, outsider);
      await expectQueryError(db, `select public.start_rounds($1)`, [groupId], /not_authorized/);
      await expectQueryError(db, `select public.stop_rounds($1)`, [groupId], /not_authorized/);
      await expectQueryError(
        db,
        `select public.advance_group_rounds($1)`,
        [groupId],
        /not_a_member/,
      );
      // advance_all_rounds is revoked from authenticated
      await expectQueryError(db, `select public.advance_all_rounds()`, [], /permission/);

      // Regular member cannot start_rounds or stop_rounds
      await resetRole(db);
      await impersonateAuthenticated(db, m2);
      await expectQueryError(db, `select public.start_rounds($1)`, [groupId], /not_authorized/);
      await expectQueryError(db, `select public.stop_rounds($1)`, [groupId], /not_authorized/);

      // Owner calls start_rounds -> enables rounds and creates Round 1 with picker = owner (order 1)
      await resetRole(db);
      await impersonateAuthenticated(db, owner);
      const r1Id = (
        await db.query<{ id: string }>(`select public.start_rounds($1) as id`, [groupId])
      ).rows[0]!.id;
      expect(r1Id).toBeTruthy();

      // Idempotent start_rounds returns the exact same round
      const r1IdAgain = (
        await db.query<{ id: string }>(`select public.start_rounds($1) as id`, [groupId])
      ).rows[0]!.id;
      expect(r1IdAgain).toBe(r1Id);

      // Non-picker (m2) cannot pick_round_album
      await resetRole(db);
      await impersonateAuthenticated(db, m2);
      await expectQueryError(
        db,
        `select * from public.pick_round_album($1, $2)`,
        [r1Id, album1],
        /not_current_picker/,
      );

      // Outsider cannot pick_round_album
      await resetRole(db);
      await impersonateAuthenticated(db, outsider);
      await expectQueryError(
        db,
        `select * from public.pick_round_album($1, $2)`,
        [r1Id, album1],
        /not_a_member/,
      );

      // Owner (current picker) picks album1 -> opens round and adds album1 to group_albums
      await resetRole(db);
      await impersonateAuthenticated(db, owner);
      const picked = (
        await db.query<{ picked_round_id: string; round_number: number; picked_album_id: string }>(
          `select picked_round_id, round_number, picked_album_id from public.pick_round_album($1, $2)`,
          [r1Id, album1],
        )
      ).rows[0]!;
      expect(picked.round_number).toBe(1);
      expect(picked.picked_album_id).toBe(album1);

      // Verify album1 was added to group_albums automatically
      const ga = await db.query(
        `select album_id from public.group_albums where group_id = $1 and album_id = $2`,
        [groupId, album1],
      );
      expect(ga.rows).toHaveLength(1);

      // Enforce at most one non-closed round per group at DB level!
      await resetRole(db);
      await expectQueryError(
        db,
        `insert into public.rounds (group_id, number, picker_id, picker_rotation_order, picker_deadline)
         values ($1, 2, $2, 2, now() + interval '24 hours')`,
        [groupId, m2],
        /active_round_already_exists/,
      );

      // Close Round 1 and test rotation skipping a member who left (m2 leaves!)
      await db.query(
        `update public.rounds set opens_at = now() - interval '8 days', closes_at = now() - interval '1 minute' where id = $1`,
        [r1Id],
      );
      await db.query(`delete from public.group_members where group_id = $1 and user_id = $2`, [
        groupId,
        m2,
      ]);

      await impersonateAuthenticated(db, owner);
      const r2Id = (
        await db.query<{ id: string }>(`select public.advance_group_rounds($1) as id`, [groupId])
      ).rows[0]!.id;
      // Idempotent call returns same r2Id
      const r2IdAgain = (
        await db.query<{ id: string }>(`select public.advance_group_rounds($1) as id`, [groupId])
      ).rows[0]!.id;
      expect(r2IdAgain).toBe(r2Id);

      // Picker for Round 2 skipped m2 (departed) and landed on m3 (order 3)!
      const r2Row = (
        await db.query<{ number: number; picker_id: string; album_id: string | null }>(
          `select number, picker_id, album_id from public.rounds where id = $1`,
          [r2Id],
        )
      ).rows[0]!;
      expect(r2Row.number).toBe(2);
      expect(r2Row.picker_id).toBe(m3);
      expect(r2Row.album_id).toBeNull();

      // Simulate MULTIPLE picker timeouts while nobody looked (2 timeouts = 48h + 1h past deadline; timeout = 24h)
      // Current active rotation: [owner (0), m3 (1), m4 (2)] -> length 3.
      // m3 timed out at -25h (step 1 -> m4 at -1h), m4 timed out at -1h (step 2 -> owner at +23h)!
      await resetRole(db);
      await db.query(
        `update public.rounds set picker_deadline = now() - interval '25 hours' where id = $1`,
        [r2Id],
      );

      await impersonateAuthenticated(db, m3);
      await db.query(`select public.advance_group_rounds($1)`, [groupId]);

      const r2AfterMultiTimeout = (
        await db.query<{ picker_id: string; deadline_future: boolean }>(
          `select picker_id, (picker_deadline > now()) as deadline_future from public.rounds where id = $1`,
          [r2Id],
        )
      ).rows[0]!;
      expect(r2AfterMultiTimeout.picker_id).toBe(owner);
      expect(r2AfterMultiTimeout.deadline_future).toBe(true);

      // Calling advance_group_rounds again is a no-op (idempotent)
      await db.query(`select public.advance_group_rounds($1)`, [groupId]);
      const r2IdempotentCheck = (
        await db.query<{ picker_id: string }>(`select picker_id from public.rounds where id = $1`, [
          r2Id,
        ])
      ).rows[0]!;
      expect(r2IdempotentCheck.picker_id).toBe(owner);

      // Test stop_rounds: while awaiting pick, stop_rounds removes the unpicked round and sets rounds_enabled = false
      await resetRole(db);
      await impersonateAuthenticated(db, owner);
      await db.query(`select public.stop_rounds($1)`, [groupId]);

      const stoppedState = (
        await db.query<{ rounds_enabled: boolean }>(
          `select rounds_enabled from public.groups where id = $1`,
          [groupId],
        )
      ).rows[0]!;
      expect(stoppedState.rounds_enabled).toBe(false);

      const unpickedRemaining = await db.query(
        `select id from public.rounds where group_id = $1 and album_id is null`,
        [groupId],
      );
      expect(unpickedRemaining.rows).toHaveLength(0);

      // Re-start rounds, pick album2, then stop_rounds -> open round stays open to finish naturally,
      // and once it closes, advance_group_rounds does NOT create a new round!
      const r2RestartId = (
        await db.query<{ id: string }>(`select public.start_rounds($1) as id`, [groupId])
      ).rows[0]!.id;
      const r2RestartPicker = (
        await db.query<{ picker_id: string }>(`select picker_id from public.rounds where id = $1`, [
          r2RestartId,
        ])
      ).rows[0]!.picker_id;

      await resetRole(db);
      await impersonateAuthenticated(db, r2RestartPicker);
      await db.query(`select * from public.pick_round_album($1, $2)`, [r2RestartId, album2]);

      await resetRole(db);
      await impersonateAuthenticated(db, owner);
      await db.query(`select public.stop_rounds($1)`, [groupId]);

      // Open round still exists!
      const openStillExists = await db.query(
        `select id from public.rounds where id = $1 and closes_at > now()`,
        [r2RestartId],
      );
      expect(openStillExists.rows).toHaveLength(1);

      // Once that open round closes, advance_group_rounds creates NO new round because rounds_enabled = false
      await resetRole(db);
      await db.query(
        `update public.rounds set opens_at = now() - interval '8 days', closes_at = now() - interval '1 minute' where id = $1`,
        [r2RestartId],
      );

      await impersonateAuthenticated(db, owner);
      const afterCloseAdvance = (
        await db.query<{ id: string | null }>(
          `select public.advance_group_rounds($1) as id`,
          [groupId],
        )
      ).rows[0]!.id;
      expect(afterCloseAdvance).toBeNull();

      const totalRounds = await db.query(
        `select count(*)::int as c from public.rounds where group_id = $1`,
        [groupId],
      );
      expect(totalRounds.rows[0]!.c).toBe(2);
    });
  });
});
