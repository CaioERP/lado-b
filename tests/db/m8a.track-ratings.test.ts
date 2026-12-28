import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL } from './support/env';
import {
  createAlbumWithTracks,
  createGroupWithMembers,
  createThrowawayUser,
} from './support/factories';
import {
  expectQueryError,
  impersonateAnon,
  impersonateAuthenticated,
  resetRole,
} from './support/session';
import { withRollback } from './support/transaction';

describe.skipIf(!DB_URL)('M8a track_ratings RLS, constraints, and blind-round protection', () => {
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

  it('supports own CRUD without requiring an album review and blocks cross-user mutations', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'alice',
      });
      const bob = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'bob',
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Faixas',
        year: 2010,
        trackTitles: ['Faixa 1', 'Faixa 2'],
      });
      const track1 = trackIds[0]!;
      const track2 = trackIds[1]!;

      // Alice rates track 1 WITHOUT having written any album review.
      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      const { rows: afterInsert } = await db.query<{ score: string }>(
        `select score from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(afterInsert).toHaveLength(1);
      expect(Number(afterInsert[0]!.score)).toBe(9.5);

      // Alice updates own track rating.
      await db.query(
        `update public.track_ratings set score = 8.0 where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      const { rows: afterUpdate } = await db.query<{ score: string }>(
        `select score from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(Number(afterUpdate[0]!.score)).toBe(8.0);

      // Bob cannot insert a track rating impersonating Alice.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      await expectQueryError(
        db,
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 5.0)`,
        [alice, track2, albumId],
        /row-level security/i,
      );

      // Bob's update/delete against Alice's row affects 0 rows.
      const updRes = await db.query(
        `update public.track_ratings set score = 1.0 where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(updRes.rowCount).toBe(0);

      const delRes = await db.query(
        `delete from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(delRes.rowCount).toBe(0);

      // Alice deletes own track rating cleanly.
      await resetRole(db);
      await impersonateAuthenticated(db, alice);
      const ownDel = await db.query(
        `delete from public.track_ratings where user_id = $1 and track_id = $2`,
        [alice, track1],
      );
      expect(ownDel.rowCount).toBe(1);
    });
  });

  it('rejects invalid scores, mismatched (track_id, album_id) pairs, and anon access', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'val',
      });
      const albumA = await createAlbumWithTracks(db, {
        title: 'Disco A',
        year: 2010,
        trackTitles: ['Faixa A1'],
      });
      const albumB = await createAlbumWithTracks(db, {
        title: 'Disco B',
        year: 2010,
        trackTitles: ['Faixa B1'],
      });

      await impersonateAuthenticated(db, alice);

      for (const badScore of [-0.5, 10.5, 7.3, 8.2]) {
        await expectQueryError(
          db,
          `insert into public.track_ratings (user_id, track_id, album_id, score)
           values ($1, $2, $3, $4)`,
          [alice, albumA.trackIds[0]!, albumA.albumId, badScore],
          /track_ratings_score_step_check/i,
        );
      }

      // Valid boundary scores succeed.
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 0.0), ($1, $4, $5, 10.0)`,
        [alice, albumA.trackIds[0]!, albumA.albumId, albumB.trackIds[0]!, albumB.albumId],
      );

      // Cross-album FK rejects track from albumA paired with albumB.
      await expectQueryError(
        db,
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 7.5)
         on conflict (user_id, track_id) do update set album_id = excluded.album_id`,
        [alice, albumA.trackIds[0]!, albumB.albumId],
        /track_ratings_track_same_album_fkey/i,
      );

      // Anon has read-only access (gated by track_rating_visible_to in M8g) and no write permission.
      await resetRole(db);
      await impersonateAnon(db);
      await expectQueryError(
        db,
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 5.0)`,
        [alice, albumA.trackIds[0]!, albumA.albumId],
        /permission denied/i,
      );
    });
  });

  it('enforces blind-round hiding until reader reviews the album or the round closes', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'blind_a',
      });
      const bob = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'blind_b',
      });
      const carol = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'blind_c',
      });
      const stranger = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'stranger',
      });

      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Rodada Cega',
        year: 2010,
        trackTitles: ['Abertura', 'Faixa Dois'],
      });
      const track1 = trackIds[0]!;

      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Cego',
        ownerId: alice,
        memberIds: [bob, carol],
      });

      // Create an OPEN blind round for this album.
      const { rows: roundRows } = await db.query<{ id: string }>(
        `insert into public.rounds (
          group_id, number, album_id, picker_id, picker_rotation_order,
          picker_deadline, opens_at, closes_at
        ) values (
          $1, 1, $2, $3, 1,
          now() - interval '1 hour',
          now() - interval '1 hour',
          now() + interval '5 days'
        ) returning id`,
        [groupId, albumId, alice],
      );
      const roundId = roundRows[0]!.id;

      // Alice writes an album review AND rates track 1.
      await impersonateAuthenticated(db, alice);
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 9.0)`, [
        alice,
        albumId,
      ]);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      // Bob has NOT reviewed the album -> Bob CANNOT see Alice's track rating.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const { rows: bobBefore } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(bobBefore).toHaveLength(0);

      // Even if Bob rates track 1 himself (without reviewing the album), he sees ONLY his own
      // track rating — Alice's stays hidden because blind rounds key on album reviews!
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 8.0)`,
        [bob, track1, albumId],
      );
      const { rows: bobAfterTrackOnly } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(bobAfterTrackOnly.map((r) => r.user_id)).toEqual([bob]);

      // Stranger (not in the group) CAN still see Alice's and Bob's track ratings.
      await resetRole(db);
      await impersonateAuthenticated(db, stranger);
      const { rows: strangerRows } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1 order by score desc`,
        [albumId],
      );
      expect(strangerRows).toHaveLength(2);

      // Once Bob publishes his album review, Alice's track rating becomes visible to Bob!
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.5)`, [
        bob,
        albumId,
      ]);
      const { rows: bobAfterReview } = await db.query<{ user_id: string; score: string }>(
        `select user_id, score from public.track_ratings where album_id = $1 order by score desc`,
        [albumId],
      );
      expect(bobAfterReview).toHaveLength(2);
      expect(bobAfterReview.map((r) => r.user_id)).toEqual([alice, bob]);

      // Carol still hasn't reviewed -> still sees 0 track ratings while round is open.
      await resetRole(db);
      await impersonateAuthenticated(db, carol);
      const { rows: carolBeforeClose } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(carolBeforeClose).toHaveLength(0);

      // Close the round -> Carol now sees both Alice's and Bob's track ratings without reviewing.
      await resetRole(db);
      await db.query(
        `update public.rounds set closes_at = now() - interval '1 minute' where id = $1`,
        [roundId],
      );
      await impersonateAuthenticated(db, carol);
      const { rows: carolAfterClose } = await db.query<{ user_id: string }>(
        `select user_id from public.track_ratings where album_id = $1`,
        [albumId],
      );
      expect(carolAfterClose).toHaveLength(2);
    });
  });

  it('returns original_year over year from SQL views/functions when populated', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'tr',
        emailPrefix: 'm8a-tr',
        label: 'yr_a',
      });
      const { albumId } = await createAlbumWithTracks(db, {
        title: 'Disco Ano Original',
        year: 2010,
        trackTitles: ['Faixa 1'],
      });
      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Ano',
        ownerId: alice,
        memberIds: [],
      });

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
        [groupId, albumId, alice],
      );

      await impersonateAuthenticated(db, alice);
      const { rows } = await db.query<{ year: number }>(
        `select year from public.group_album_stats where group_id = $1 and album_id = $2`,
        [groupId, albumId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.year).toBe(1972);
    });
  });
});
