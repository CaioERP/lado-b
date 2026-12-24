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
    '[db tests] Skipping M7 retention tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function createThrowawayUser(
  db: Client,
  label: string,
  explicitUsername?: string,
): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const email = `m7-test-${label}-${suffix}@ladob.dev`;
  const username = (explicitUsername ?? `m7_${label}_${suffix}`).slice(0, 20);

  await db.query(
    `insert into auth.users (
      instance_id, id, aud, role, email,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      $1, 'authenticated', 'authenticated', $2,
      '{"provider":"email","providers":["email"]}'::jsonb,
      $3::jsonb, now(), now()
    )`,
    [id, email, JSON.stringify({ full_name: `Teste ${label}` })],
  );

  await db.query(`update public.profiles set username = $1 where id = $2`, [username, id]);
  return id;
}

async function createSyntheticAlbums(db: Client, count: number): Promise<string[]> {
  const base = Math.floor(1_700_000_000 + Math.random() * 200_000_000);
  const ids: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.albums (deezer_id, title, artist, year, track_count)
       values ($1, $2, $3, 2024, 1)
       returning id`,
      [base + i, `Disco M7 ${i + 1}`, `Artista ${i + 1}`],
    );
    ids.push(rows[0]!.id);
  }

  return ids;
}

async function createGroupWithMembers(
  db: Client,
  name: string,
  ownerId: string,
  members: Array<{ userId: string; role?: 'admin' | 'member' }>,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.groups (name, owner_id, round_duration_days, picker_timeout_hours)
     values ($1, $2, 7, 48)
     returning id`,
    [name, ownerId],
  );
  const groupId = rows[0]!.id;

  await db.query(
    `insert into public.group_members (group_id, user_id, role, rotation_order)
     values ($1, $2, 'owner', 1)`,
    [groupId, ownerId],
  );

  for (let i = 0; i < members.length; i += 1) {
    await db.query(
      `insert into public.group_members (group_id, user_id, role, rotation_order)
       values ($1, $2, $3, $4)`,
      [groupId, members[i]!.userId, members[i]!.role ?? 'member', i + 2],
    );
  }

  return groupId;
}

async function insertReview(
  db: Client,
  userId: string,
  albumId: string,
  score: number,
  createdAtIso?: string,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    createdAtIso
      ? `insert into public.reviews (user_id, album_id, score, created_at)
         values ($1, $2, $3, $4::timestamptz)
         returning id`
      : `insert into public.reviews (user_id, album_id, score)
         values ($1, $2, $3)
         returning id`,
    createdAtIso ? [userId, albumId, score, createdAtIso] : [userId, albumId, score],
  );
  return rows[0]!.id;
}

describe.skipIf(!DB_URL)('M7 retention SQL functions, policies, and blind safety', () => {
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

  it('match_recommendations excludes reviewed, queued, low-match, low-score, and hidden blind-round reviews, and picks best recommender per album', async () => {
    await withRollback(client, async (db) => {
      const viewer = await createThrowawayUser(db, 'viewer');
      const twin = await createThrowawayUser(db, 'twin');
      const closeFriend = await createThrowawayUser(db, 'close');
      const opposite = await createThrowawayUser(db, 'opposite');

      // 5 common albums + 4 candidate albums (alreadyQueued, validTop, validSecond, blindHidden)
      const albums = await createSyntheticAlbums(db, 9);
      const common = albums.slice(0, 5);
      const [queuedAlbum, recTop, recLowScore, blindAlbum] = albums.slice(5);

      const viewerScores = [9.5, 9.0, 8.5, 8.0, 7.5];
      const twinScores = [9.5, 9.0, 8.5, 8.0, 7.5]; // identical -> very high match (>= 80)
      const closeScores = [9.0, 8.5, 8.0, 7.5, 7.0]; // close -> also >= 70 match
      const oppositeScores = [2.0, 2.5, 1.5, 3.0, 2.0]; // low match (< 70)

      for (let i = 0; i < 5; i += 1) {
        await insertReview(db, viewer, common[i]!, viewerScores[i]!);
        await insertReview(db, twin, common[i]!, twinScores[i]!);
        await insertReview(db, closeFriend, common[i]!, closeScores[i]!);
        await insertReview(db, opposite, common[i]!, oppositeScores[i]!);
      }

      // Queue one album for viewer -> must be excluded.
      await insertReview(db, twin, queuedAlbum!, 9.5);
      await db.query(
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, queuedAlbum, twin],
      );

      // Both twin (higher match, 9.5) and closeFriend (lower match, 9.0) rate recTop -> twin must win.
      await insertReview(db, twin, recTop!, 9.5);
      await insertReview(db, closeFriend, recTop!, 9.0);

      // Below 8.5 score -> must be excluded.
      await insertReview(db, twin, recLowScore!, 8.0);
      // Opposite user rated 10 -> excluded because match < 70.
      await insertReview(db, opposite, recLowScore!, 10.0);

      // Open blind round shared by viewer and twin for blindAlbum -> twin's 10.0 is HIDDEN!
      const groupId = await createGroupWithMembers(db, 'Blind Rec Group', twin, [
        { userId: viewer },
      ]);
      await insertReview(db, twin, blindAlbum!, 10.0);
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '2 days', now() - interval '1 day', now() + interval '4 days')`,
        [groupId, blindAlbum, twin],
      );

      await impersonateAuthenticated(db, viewer);
      const { rows } = await db.query<{
        album_id: string;
        recommender_id: string;
        recommender_score: string;
        match_score: number;
      }>(
        `select album_id, recommender_id, recommender_score, match_score from public.match_recommendations(10)`,
      );

      const returnedAlbumIds = rows.map((r) => r.album_id);
      expect(returnedAlbumIds).toContain(recTop);
      expect(returnedAlbumIds).not.toContain(queuedAlbum);
      expect(returnedAlbumIds).not.toContain(recLowScore);
      expect(returnedAlbumIds).not.toContain(blindAlbum);
      for (const id of common) {
        expect(returnedAlbumIds).not.toContain(id);
      }

      const recTopRow = rows.find((r) => r.album_id === recTop);
      expect(recTopRow?.recommender_id).toBe(twin);
      expect(Number(recTopRow?.recommender_score)).toBe(9.5);
      expect(Number(recTopRow?.match_score)).toBeGreaterThanOrEqual(70);
    });
  });

  it('listen_queue.recommended_by RLS accepts visible >= 8.0 recommender and rejects spoofed, low-score, self, or hidden recommenders', async () => {
    await withRollback(client, async (db) => {
      const viewer = await createThrowawayUser(db, 'lq_viewer');
      const legit = await createThrowawayUser(db, 'lq_legit');
      const lowRater = await createThrowawayUser(db, 'lq_low');
      const nonRater = await createThrowawayUser(db, 'lq_none');
      const [albumVisible, albumBlind, albumNull] = await createSyntheticAlbums(db, 3);

      await insertReview(db, legit, albumVisible!, 8.0);
      await insertReview(db, lowRater, albumVisible!, 7.5);
      await insertReview(db, viewer, albumNull!, 9.0);

      // Blind round hides legit's 9.5 on albumBlind from viewer.
      const groupId = await createGroupWithMembers(db, 'LQ Blind', legit, [{ userId: viewer }]);
      await insertReview(db, legit, albumBlind!, 9.5);
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '1 day', now() - interval '1 day', now() + interval '3 days')`,
        [groupId, albumBlind, legit],
      );

      await impersonateAuthenticated(db, viewer);

      // Legit recommender (visible, score 8.0) -> succeeds.
      await db.query(
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, albumVisible, legit],
      );

      // Null recommender -> succeeds.
      await db.query(
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, null)`,
        [viewer, albumNull],
      );

      // Clean up albumVisible so we can test rejected inserts on it.
      await db.query(`delete from public.listen_queue where user_id = $1 and album_id = $2`, [
        viewer,
        albumVisible,
      ]);

      // Score < 8.0 -> rejected by RLS.
      await expectQueryError(
        db,
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, albumVisible, lowRater],
        /row-level security/i,
      );

      // User with no review of that album -> rejected by RLS.
      await expectQueryError(
        db,
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, albumVisible, nonRater],
        /row-level security/i,
      );

      // Self-recommendation -> rejected by RLS.
      await expectQueryError(
        db,
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, albumNull, viewer],
        /row-level security/i,
      );

      // Hidden blind-round review -> rejected by RLS!
      await expectQueryError(
        db,
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, albumBlind, legit],
        /row-level security/i,
      );
    });
  });

  it('group_season_awards computes all 6 awards accurately, enforces minimum data, breaks ties deterministically, excludes hidden reviews, and blocks non-members', async () => {
    await withRollback(client, async (db) => {
      const ana = await createThrowawayUser(db, 'ana', 'm7_a_ana');
      const bruno = await createThrowawayUser(db, 'bruno', 'm7_b_bruno');
      const carla = await createThrowawayUser(db, 'carla', 'm7_c_carla');
      const newcomer = await createThrowawayUser(db, 'new', 'm7_d_new');
      const outsider = await createThrowawayUser(db, 'out', 'm7_e_out');

      const groupId = await createGroupWithMembers(db, 'Season Test Group', ana, [
        { userId: bruno },
        { userId: carla },
        { userId: newcomer },
      ]);

      const [a1, a2, a3, a4, aBlind] = await createSyntheticAlbums(db, 5);
      for (const alb of [a1, a2, a3, a4, aBlind]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [groupId, alb, ana],
        );
      }

      // Season window: Q4 2026 in America/Sao_Paulo
      const sStart = '2026-10-01T03:00:00Z';
      const sEnd = '2027-01-01T03:00:00Z';

      // Closed rounds in Q4 2026:
      // Round 1 (a1, picked by ana): opens 2026-10-10T12:00:00Z
      // Round 2 (a2, picked by bruno): opens 2026-10-20T12:00:00Z
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values
           ($1, 1, $2, $3, 1, '2026-10-12T12:00:00Z', '2026-10-10T12:00:00Z', '2026-10-17T12:00:00Z'),
           ($1, 2, $4, $5, 2, '2026-10-22T12:00:00Z', '2026-10-20T12:00:00Z', '2026-10-27T12:00:00Z')`,
        [groupId, a1, ana, a2, bruno],
      );

      // Ana: 4 reviews (maratonista!), high scores [9.5, 9.5, 9.0, 9.0] -> avg 9.25 (mao_aberta!)
      // Rated Round 1 at +2h, Round 2 at +2h -> avg 2h (mais_pontual!)
      await insertReview(db, ana, a1!, 9.5, '2026-10-10T14:00:00Z');
      await insertReview(db, ana, a2!, 9.5, '2026-10-20T14:00:00Z');
      await insertReview(db, ana, a3!, 9.0, '2026-11-05T12:00:00Z');
      await insertReview(db, ana, a4!, 9.0, '2026-11-06T12:00:00Z');

      // Bruno: 3 reviews [9.0, 8.0, 8.5] -> avg 8.5; rated R1 at +10h, R2 at +10h
      await insertReview(db, bruno, a1!, 9.0, '2026-10-10T22:00:00Z');
      await insertReview(db, bruno, a2!, 8.0, '2026-10-20T22:00:00Z');
      await insertReview(db, bruno, a3!, 8.5, '2026-11-05T13:00:00Z');

      // Carla: 3 reviews [3.0, 2.0, 3.0] -> avg 2.67 (ouvido_exigente & do_contra!)
      // Rated R1 at +24h, R2 at +24h
      await insertReview(db, carla, a1!, 3.0, '2026-10-11T12:00:00Z');
      await insertReview(db, carla, a2!, 2.0, '2026-10-21T12:00:00Z');
      await insertReview(db, carla, a3!, 3.0, '2026-11-05T14:00:00Z');

      // Newcomer: only 2 reviews [10.0, 10.0] -> below minimum (3), must NOT win mao_aberta!
      await insertReview(db, newcomer, a3!, 10.0, '2026-11-05T15:00:00Z');
      await insertReview(db, newcomer, a4!, 10.0, '2026-11-06T15:00:00Z');

      // Open blind round (Round 3 on aBlind) rated by newcomer (10.0) & carla (10.0), NOT ana.
      // Because ana hasn't rated aBlind, those reviews are HIDDEN to ana!
      await insertReview(db, newcomer, aBlind!, 10.0, '2026-12-12T12:00:00Z');
      await insertReview(db, carla, aBlind!, 10.0, '2026-12-12T12:00:00Z');
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 3, $2, $3, 3, now() + interval '1 day', now() - interval '1 day', now() + interval '4 days')`,
        [groupId, aBlind, carla],
      );

      // Member (ana) checks awards
      await impersonateAuthenticated(db, ana);
      const { rows } = await db.query<{
        award_key: string;
        winner_user_id: string;
        metric_value: number;
        sample_count: number;
      }>(
        `select award_key, winner_user_id, metric_value, sample_count from public.group_season_awards($1, $2, $3)`,
        [groupId, sStart, sEnd],
      );

      const byKey = new Map(rows.map((r) => [r.award_key, r]));
      expect(byKey.size).toBe(6);

      // Newcomer has a hidden 3rd review (aBlind) which must NOT make newcomer qualify for mao_aberta!
      expect(byKey.get('mao_aberta')?.winner_user_id).toBe(ana);
      expect(byKey.get('ouvido_exigente')?.winner_user_id).toBe(carla);
      expect(byKey.get('do_contra')?.winner_user_id).toBe(carla);
      expect(byKey.get('mais_pontual')?.winner_user_id).toBe(ana);
      // Round 1 (ana): avg(9.5, 9.0, 3.0) = 7.167 > Round 2 (bruno): avg(9.5, 8.0, 2.0) = 6.5 -> ana wins profeta!
      expect(byKey.get('profeta')?.winner_user_id).toBe(ana);
      expect(byKey.get('maratonista')?.winner_user_id).toBe(ana);

      // Non-member gets NOTHING!
      await resetRole(db);
      await impersonateAuthenticated(db, outsider);
      const outsiderRes = await db.query(`select * from public.group_season_awards($1, $2, $3)`, [
        groupId,
        sStart,
        sEnd,
      ]);
      expect(outsiderRes.rows).toHaveLength(0);
    });
  });

  it('group_season_awards breaks exact ties deterministically by username asc', async () => {
    await withRollback(client, async (db) => {
      const zelda = await createThrowawayUser(db, 'zelda', 'm7_z_zelda');
      const alice = await createThrowawayUser(db, 'alice', 'm7_a_alice');
      const groupId = await createGroupWithMembers(db, 'Tie Group', zelda, [{ userId: alice }]);
      const [a1, a2, a3] = await createSyntheticAlbums(db, 3);

      for (const alb of [a1, a2, a3]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [groupId, alb, zelda],
        );
        await insertReview(db, zelda, alb!, 8.5, '2026-11-10T12:00:00Z');
        await insertReview(db, alice, alb!, 8.5, '2026-11-10T12:00:00Z');
      }

      await impersonateAuthenticated(db, zelda);
      const { rows } = await db.query<{ award_key: string; winner_user_id: string }>(
        `select award_key, winner_user_id from public.group_season_awards($1, '2026-10-01T03:00:00Z', '2027-01-01T03:00:00Z')`,
        [groupId],
      );

      const byKey = new Map(rows.map((r) => [r.award_key, r.winner_user_id]));
      // m7_a_alice < m7_z_zelda deterministically
      expect(byKey.get('mao_aberta')).toBe(alice);
      expect(byKey.get('ouvido_exigente')).toBe(alice);
      expect(byKey.get('maratonista')).toBe(alice);
    });
  });

  it('retrospective bounds respect America/Sao_Paulo timezone edges and exclude hidden reviews & non-members', async () => {
    await withRollback(client, async (db) => {
      const memberA = await createThrowawayUser(db, 'ra');
      const memberB = await createThrowawayUser(db, 'rb');
      const memberC = await createThrowawayUser(db, 'rc');
      const outsider = await createThrowawayUser(db, 'rout');

      const groupId = await createGroupWithMembers(db, 'Retro TZ Group', memberA, [
        { userId: memberB },
        { userId: memberC },
      ]);
      const [albNovLate, albDecEarly, albBlind] = await createSyntheticAlbums(db, 3);
      for (const alb of [albNovLate, albDecEarly, albBlind]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [groupId, alb, memberA],
        );
      }

      // 2026-12-01T02:30:00Z = 2026-11-30 23:30 SP (November in São Paulo, December in UTC!)
      await insertReview(db, memberA, albNovLate!, 6.0, '2026-12-01T02:30:00Z');
      // 2026-12-01T03:30:00Z = 2026-12-01 00:30 SP (December in São Paulo!)
      await insertReview(db, memberA, albDecEarly!, 9.5, '2026-12-01T03:30:00Z');

      // Open blind round for albBlind rated by memberB and memberC (hidden from memberA!)
      await insertReview(db, memberB, albBlind!, 10.0, '2026-12-10T15:00:00Z');
      await insertReview(db, memberC, albBlind!, 2.0, '2026-12-10T16:00:00Z');
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '1 day', now() - interval '1 day', now() + interval '3 days')`,
        [groupId, albBlind, memberB],
      );

      await impersonateAuthenticated(db, memberA);

      // Ref time = 2026-12-01T02:45:00Z (Nov 30 23:45 SP -> still November!)
      const novRetro = await db.query<{ review_count: number; average_score: number }>(
        `select review_count, average_score from public.personal_retrospective('mes', '2026-12-01T02:45:00Z')`,
      );
      expect(novRetro.rows[0]?.review_count).toBe(1);
      expect(Number(novRetro.rows[0]?.average_score)).toBeCloseTo(6.0, 5);

      // Ref time = 2026-12-12T15:00:00Z (December SP -> only albDecEarly counts!)
      const decRetro = await db.query<{ review_count: number; average_score: number }>(
        `select review_count, average_score from public.personal_retrospective('mes', '2026-12-12T15:00:00Z')`,
      );
      expect(decRetro.rows[0]?.review_count).toBe(1);
      expect(Number(decRetro.rows[0]?.average_score)).toBeCloseTo(9.5, 5);

      // Group retrospective in December SP: memberB & memberC's blind reviews MUST NOT count for memberA!
      const groupDec = await db.query<{
        review_count: number;
        average_score: number;
        polemica: unknown;
        most_active_member: { user_id: string } | null;
      }>(
        `select review_count, average_score, polemica, most_active_member from public.group_retrospective($1, 'mes', '2026-12-12T15:00:00Z')`,
        [groupId],
      );
      expect(groupDec.rows[0]?.review_count).toBe(1);
      expect(Number(groupDec.rows[0]?.average_score)).toBeCloseTo(9.5, 5);
      expect(groupDec.rows[0]?.polemica).toBeNull();
      expect(groupDec.rows[0]?.most_active_member?.user_id).toBe(memberA);

      // Past ref_time (2026-12-01 02:59:59.999Z = 2026-11-30 23:59:59.999 SP):
      // resolves November SP and still excludes hidden open blind-round reviews from November.
      await resetRole(db);
      const novGroupId = await createGroupWithMembers(db, 'Retro Nov Blind Group', memberA, [
        { userId: memberB },
        { userId: memberC },
      ]);
      const novBlindAlbum = (await createSyntheticAlbums(db, 1))[0]!;
      for (const alb of [albNovLate!, novBlindAlbum]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [novGroupId, alb, memberA],
        );
      }
      await insertReview(db, memberB, novBlindAlbum, 10.0, '2026-11-28T15:00:00Z');
      await insertReview(db, memberC, novBlindAlbum, 1.0, '2026-11-28T16:00:00Z');
      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '1 day', '2026-11-27T15:00:00Z', now() + interval '3 days')`,
        [novGroupId, novBlindAlbum, memberB],
      );

      await impersonateAuthenticated(db, memberA);
      const groupNov = await db.query<{
        review_count: number;
        average_score: number;
        polemica: unknown;
        best_album: { album_id: string } | null;
      }>(
        `select review_count, average_score, polemica, best_album from public.group_retrospective($1, 'mes', '2026-12-01T02:59:59.999Z')`,
        [novGroupId],
      );
      expect(groupNov.rows[0]?.review_count).toBe(1);
      expect(Number(groupNov.rows[0]?.average_score)).toBeCloseTo(6.0, 5);
      expect(groupNov.rows[0]?.polemica).toBeNull();
      expect(groupNov.rows[0]?.best_album?.album_id).toBe(albNovLate);

      // Non-member gets 0 rows from group_retrospective!
      await resetRole(db);
      await impersonateAuthenticated(db, outsider);
      const outsiderRetro = await db.query(
        `select * from public.group_retrospective($1, 'tudo', '2026-12-12T15:00:00Z')`,
        [groupId],
      );
      expect(outsiderRetro.rows).toHaveLength(0);
    });
  });

  it('send_weekly_retro_notifications creates deduped weekly_retro per ISO week with own counts only and is revoked from authenticated', async () => {
    await withRollback(client, async (db) => {
      const activeUser = await createThrowawayUser(db, 'wk_active');
      const quietUser = await createThrowawayUser(db, 'wk_quiet');
      const [alb1, alb2, albOutside] = await createSyntheticAlbums(db, 3);

      // Ref Monday: 2026-12-14 09:00 SP = 2026-12-14T12:00:00Z
      // Previous ISO week: 2026-W50 = Mon 2026-12-07 00:00 SP (03:00Z) to Mon 2026-12-14 00:00 SP (03:00Z)
      const refMonday = '2026-12-14T12:00:00Z';

      // Two reviews by activeUser inside 2026-W50
      await insertReview(db, activeUser, alb1!, 9.0, '2026-12-07T03:05:00Z'); // Mon 00:05 SP
      await insertReview(db, activeUser, alb2!, 8.0, '2026-12-14T02:55:00Z'); // Sun 23:55 SP!
      // Review by quietUser just BEFORE W50 (Sun Dec 6 23:55 SP = Dec 7 02:55Z) -> excluded!
      await insertReview(db, quietUser, albOutside!, 10.0, '2026-12-07T02:55:00Z');

      // Authenticated user CANNOT call scheduler function directly.
      await impersonateAuthenticated(db, activeUser);
      await expectQueryError(
        db,
        `select public.send_weekly_retro_notifications($1::timestamptz)`,
        [refMonday],
        /permission denied/i,
      );
      await resetRole(db);

      // Run scheduler job twice -> first inserts, second is deduped (0 new for activeUser).
      await db.query(`select public.send_weekly_retro_notifications($1::timestamptz)`, [refMonday]);
      await db.query(`select public.send_weekly_retro_notifications($1::timestamptz)`, [refMonday]);

      const activeNotifs = await db.query<{
        kind: string;
        dedupe_key: string;
        payload: { iso_week: string; review_count: number; average_score: number };
      }>(
        `select kind, dedupe_key, payload
         from public.notifications
         where user_id = $1 and kind = 'weekly_retro'`,
        [activeUser],
      );

      expect(activeNotifs.rows).toHaveLength(1);
      expect(activeNotifs.rows[0]?.dedupe_key).toBe('weekly_retro:2026-W50');
      expect(activeNotifs.rows[0]?.payload).toEqual({
        iso_week: '2026-W50',
        review_count: 2,
        average_score: 8.5,
      });

      const quietNotifs = await db.query(
        `select id from public.notifications where user_id = $1 and kind = 'weekly_retro'`,
        [quietUser],
      );
      expect(quietNotifs.rows).toHaveLength(0);
    });
  });
});
