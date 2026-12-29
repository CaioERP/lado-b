import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL } from './support/env';
import {
  createGroupWithMembers,
  createSyntheticAlbums,
  createThrowawayUser,
  insertReview,
} from './support/factories';
import { expectQueryError, impersonateAuthenticated, resetRole } from './support/session';
import { withRollback } from './support/transaction';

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
      const viewer = await createThrowawayUser(db, { prefix: 'm7', label: 'viewer' });
      const twin = await createThrowawayUser(db, { prefix: 'm7', label: 'twin' });
      const closeFriend = await createThrowawayUser(db, { prefix: 'm7', label: 'close' });
      const opposite = await createThrowawayUser(db, { prefix: 'm7', label: 'opposite' });

      // 5 common albums + 4 candidate albums (alreadyQueued, validTop, validSecond, blindHidden)
      const albums = await createSyntheticAlbums(db, { count: 9, prefix: 'Disco M7' });
      const common = albums.slice(0, 5);
      const [queuedAlbum, recTop, recLowScore, blindAlbum] = albums.slice(5);

      const viewerScores = [9.5, 9.0, 8.5, 8.0, 7.5];
      const twinScores = [9.5, 9.0, 8.5, 8.0, 7.5]; // identical -> very high match (>= 80)
      const closeScores = [9.0, 8.5, 8.0, 7.5, 7.0]; // close -> also >= 70 match
      const oppositeScores = [2.0, 2.5, 1.5, 3.0, 2.0]; // low match (< 70)

      for (let i = 0; i < 5; i += 1) {
        await insertReview(db, { userId: viewer, albumId: common[i]!, score: viewerScores[i]! });
        await insertReview(db, { userId: twin, albumId: common[i]!, score: twinScores[i]! });
        await insertReview(db, {
          userId: closeFriend,
          albumId: common[i]!,
          score: closeScores[i]!,
        });
        await insertReview(db, {
          userId: opposite,
          albumId: common[i]!,
          score: oppositeScores[i]!,
        });
      }

      // Queue one album for viewer -> must be excluded.
      await insertReview(db, { userId: twin, albumId: queuedAlbum!, score: 9.5 });
      await db.query(
        `insert into public.listen_queue (user_id, album_id, recommended_by) values ($1, $2, $3)`,
        [viewer, queuedAlbum, twin],
      );

      // Both twin (higher match, 9.5) and closeFriend (lower match, 9.0) rate recTop -> twin must win.
      await insertReview(db, { userId: twin, albumId: recTop!, score: 9.5 });
      await insertReview(db, { userId: closeFriend, albumId: recTop!, score: 9.0 });

      // Below 8.5 score -> must be excluded.
      await insertReview(db, { userId: twin, albumId: recLowScore!, score: 8.0 });
      // Opposite user rated 10 -> excluded because match < 70.
      await insertReview(db, { userId: opposite, albumId: recLowScore!, score: 10.0 });

      // Open blind round shared by viewer and twin for blindAlbum -> twin's 10.0 is HIDDEN!
      const groupId = await createGroupWithMembers(db, {
        name: 'Blind Rec Group',
        ownerId: twin,
        members: [{ userId: viewer }],
      });
      await insertReview(db, { userId: twin, albumId: blindAlbum!, score: 10.0 });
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
      const viewer = await createThrowawayUser(db, { prefix: 'm7', label: 'lq_viewer' });
      const legit = await createThrowawayUser(db, { prefix: 'm7', label: 'lq_legit' });
      const lowRater = await createThrowawayUser(db, { prefix: 'm7', label: 'lq_low' });
      const nonRater = await createThrowawayUser(db, { prefix: 'm7', label: 'lq_none' });
      const [albumVisible, albumBlind, albumNull] = await createSyntheticAlbums(db, {
        count: 3,
        prefix: 'Disco M7',
      });

      await insertReview(db, { userId: legit, albumId: albumVisible!, score: 8.0 });
      await insertReview(db, { userId: lowRater, albumId: albumVisible!, score: 7.5 });
      await insertReview(db, { userId: viewer, albumId: albumNull!, score: 9.0 });

      // Blind round hides legit's 9.5 on albumBlind from viewer.
      const groupId = await createGroupWithMembers(db, {
        name: 'LQ Blind',
        ownerId: legit,
        members: [{ userId: viewer }],
      });
      await insertReview(db, { userId: legit, albumId: albumBlind!, score: 9.5 });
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
      const ana = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'ana',
        username: 'm7_a_ana',
      });
      const bruno = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'bruno',
        username: 'm7_b_bruno',
      });
      const carla = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'carla',
        username: 'm7_c_carla',
      });
      const newcomer = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'new',
        username: 'm7_d_new',
      });
      const outsider = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'out',
        username: 'm7_e_out',
      });

      const groupId = await createGroupWithMembers(db, {
        name: 'Season Test Group',
        ownerId: ana,
        members: [{ userId: bruno }, { userId: carla }, { userId: newcomer }],
      });

      const [a1, a2, a3, a4, aBlind] = await createSyntheticAlbums(db, {
        count: 5,
        prefix: 'Disco M7',
      });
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
      await insertReview(db, {
        userId: ana,
        albumId: a1!,
        score: 9.5,
        createdAtIso: '2026-10-10T14:00:00Z',
      });
      await insertReview(db, {
        userId: ana,
        albumId: a2!,
        score: 9.5,
        createdAtIso: '2026-10-20T14:00:00Z',
      });
      await insertReview(db, {
        userId: ana,
        albumId: a3!,
        score: 9.0,
        createdAtIso: '2026-11-05T12:00:00Z',
      });
      await insertReview(db, {
        userId: ana,
        albumId: a4!,
        score: 9.0,
        createdAtIso: '2026-11-06T12:00:00Z',
      });

      // Bruno: 3 reviews [9.0, 8.0, 8.5] -> avg 8.5; rated R1 at +10h, R2 at +10h
      await insertReview(db, {
        userId: bruno,
        albumId: a1!,
        score: 9.0,
        createdAtIso: '2026-10-10T22:00:00Z',
      });
      await insertReview(db, {
        userId: bruno,
        albumId: a2!,
        score: 8.0,
        createdAtIso: '2026-10-20T22:00:00Z',
      });
      await insertReview(db, {
        userId: bruno,
        albumId: a3!,
        score: 8.5,
        createdAtIso: '2026-11-05T13:00:00Z',
      });

      // Carla: 3 reviews [3.0, 2.0, 3.0] -> avg 2.67 (ouvido_exigente & do_contra!)
      // Rated R1 at +24h, R2 at +24h
      await insertReview(db, {
        userId: carla,
        albumId: a1!,
        score: 3.0,
        createdAtIso: '2026-10-11T12:00:00Z',
      });
      await insertReview(db, {
        userId: carla,
        albumId: a2!,
        score: 2.0,
        createdAtIso: '2026-10-21T12:00:00Z',
      });
      await insertReview(db, {
        userId: carla,
        albumId: a3!,
        score: 3.0,
        createdAtIso: '2026-11-05T14:00:00Z',
      });

      // Newcomer: only 2 reviews [10.0, 10.0] -> below minimum (3), must NOT win mao_aberta!
      await insertReview(db, {
        userId: newcomer,
        albumId: a3!,
        score: 10.0,
        createdAtIso: '2026-11-05T15:00:00Z',
      });
      await insertReview(db, {
        userId: newcomer,
        albumId: a4!,
        score: 10.0,
        createdAtIso: '2026-11-06T15:00:00Z',
      });

      // Open blind round (Round 3 on aBlind) rated by newcomer (10.0) & carla (10.0), NOT ana.
      // Because ana hasn't rated aBlind, those reviews are HIDDEN to ana!
      await insertReview(db, {
        userId: newcomer,
        albumId: aBlind!,
        score: 10.0,
        createdAtIso: '2026-12-12T12:00:00Z',
      });
      await insertReview(db, {
        userId: carla,
        albumId: aBlind!,
        score: 10.0,
        createdAtIso: '2026-12-12T12:00:00Z',
      });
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
      const zelda = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'zelda',
        username: 'm7_z_zelda',
      });
      const alice = await createThrowawayUser(db, {
        prefix: 'm7',
        label: 'alice',
        username: 'm7_a_alice',
      });
      const groupId = await createGroupWithMembers(db, {
        name: 'Tie Group',
        ownerId: zelda,
        members: [{ userId: alice }],
      });
      const [a1, a2, a3] = await createSyntheticAlbums(db, { count: 3, prefix: 'Disco M7' });

      for (const alb of [a1, a2, a3]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [groupId, alb, zelda],
        );
        await insertReview(db, {
          userId: zelda,
          albumId: alb!,
          score: 8.5,
          createdAtIso: '2026-11-10T12:00:00Z',
        });
        await insertReview(db, {
          userId: alice,
          albumId: alb!,
          score: 8.5,
          createdAtIso: '2026-11-10T12:00:00Z',
        });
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
      const memberA = await createThrowawayUser(db, { prefix: 'm7', label: 'ra' });
      const memberB = await createThrowawayUser(db, { prefix: 'm7', label: 'rb' });
      const memberC = await createThrowawayUser(db, { prefix: 'm7', label: 'rc' });
      const outsider = await createThrowawayUser(db, { prefix: 'm7', label: 'rout' });

      const groupId = await createGroupWithMembers(db, {
        name: 'Retro TZ Group',
        ownerId: memberA,
        members: [{ userId: memberB }, { userId: memberC }],
      });
      const [albNovLate, albDecEarly, albBlind] = await createSyntheticAlbums(db, {
        count: 3,
        prefix: 'Disco M7',
      });
      for (const alb of [albNovLate, albDecEarly, albBlind]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [groupId, alb, memberA],
        );
      }

      // 2026-12-01T02:30:00Z = 2026-11-30 23:30 SP (November in São Paulo, December in UTC!)
      await insertReview(db, {
        userId: memberA,
        albumId: albNovLate!,
        score: 6.0,
        createdAtIso: '2026-12-01T02:30:00Z',
      });
      // 2026-12-01T03:30:00Z = 2026-12-01 00:30 SP (December in São Paulo!)
      await insertReview(db, {
        userId: memberA,
        albumId: albDecEarly!,
        score: 9.5,
        createdAtIso: '2026-12-01T03:30:00Z',
      });

      // Open blind round for albBlind rated by memberB and memberC (hidden from memberA!)
      await insertReview(db, {
        userId: memberB,
        albumId: albBlind!,
        score: 10.0,
        createdAtIso: '2026-12-10T15:00:00Z',
      });
      await insertReview(db, {
        userId: memberC,
        albumId: albBlind!,
        score: 2.0,
        createdAtIso: '2026-12-10T16:00:00Z',
      });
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
      const novGroupId = await createGroupWithMembers(db, {
        name: 'Retro Nov Blind Group',
        ownerId: memberA,
        members: [{ userId: memberB }, { userId: memberC }],
      });
      const novBlindAlbum = (await createSyntheticAlbums(db, { count: 1, prefix: 'Disco M7' }))[0]!;
      for (const alb of [albNovLate!, novBlindAlbum]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [novGroupId, alb, memberA],
        );
      }
      await insertReview(db, {
        userId: memberB,
        albumId: novBlindAlbum,
        score: 10.0,
        createdAtIso: '2026-11-28T15:00:00Z',
      });
      await insertReview(db, {
        userId: memberC,
        albumId: novBlindAlbum,
        score: 1.0,
        createdAtIso: '2026-11-28T16:00:00Z',
      });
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
      const activeUser = await createThrowawayUser(db, { prefix: 'm7', label: 'wk_active' });
      const quietUser = await createThrowawayUser(db, { prefix: 'm7', label: 'wk_quiet' });
      const [alb1, alb2, albOutside] = await createSyntheticAlbums(db, {
        count: 3,
        prefix: 'Disco M7',
      });

      // Ref Monday: 2026-12-14 09:00 SP = 2026-12-14T12:00:00Z
      // Previous ISO week: 2026-W50 = Mon 2026-12-07 00:00 SP (03:00Z) to Mon 2026-12-14 00:00 SP (03:00Z)
      const refMonday = '2026-12-14T12:00:00Z';

      // Two reviews by activeUser inside 2026-W50
      await insertReview(db, {
        userId: activeUser,
        albumId: alb1!,
        score: 9.0,
        createdAtIso: '2026-12-07T03:05:00Z',
      }); // Mon 00:05 SP
      await insertReview(db, {
        userId: activeUser,
        albumId: alb2!,
        score: 8.0,
        createdAtIso: '2026-12-14T02:55:00Z',
      }); // Sun 23:55 SP!
      // Review by quietUser just BEFORE W50 (Sun Dec 6 23:55 SP = Dec 7 02:55Z) -> excluded!
      await insertReview(db, {
        userId: quietUser,
        albumId: albOutside!,
        score: 10.0,
        createdAtIso: '2026-12-07T02:55:00Z',
      });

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
