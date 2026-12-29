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

describe.skipIf(!DB_URL)('M8g songs and tops schema, visibility function, and RLS', () => {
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

  it('anon sees a public author track rating on an album with no album review', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'pub',
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Sem Review',
        trackTitles: ['Faixa Solta'],
        trackDeezerIds: true,
      });
      const { albumId: unratedAlbumId } = await createAlbumWithTracks(db, {
        title: 'Disco Sem Nota',
        trackTitles: ['Faixa Sem Nota'],
        trackDeezerIds: true,
      });
      const track1 = trackIds[0]!;

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      await resetRole(db);
      await impersonateAnon(db);

      const { rows } = await db.query<{ track_id: string; score: string }>(
        `select track_id, score from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.track_id).toBe(track1);
      expect(Number(rows[0]!.score)).toBe(9.5);

      // Direct function checks + anti-probing:
      const visibleRated = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          albumId,
        ])
      ).rows[0]!.v;
      expect(visibleRated).toBe(true);

      // Unrated album returns false so anon cannot probe open rounds without existing ratings.
      const visibleUnrated = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          unratedAlbumId,
        ])
      ).rows[0]!.v;
      expect(visibleUnrated).toBe(false);

      // Spoofing reader_id as anon returns false.
      const spoofed = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, $3) as v`, [
          alice,
          albumId,
          alice,
        ])
      ).rows[0]!.v;
      expect(spoofed).toBe(false);
    });
  });

  it('anon does not see a track rating on an album in an open round of the author group', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'open_a',
      });
      const bob = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'open_b',
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Rodada Aberta',
        trackTitles: ['Faixa Secreta'],
        trackDeezerIds: true,
      });
      const track1 = trackIds[0]!;
      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Aberto',
        ownerId: alice,
        memberIds: [bob],
      });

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

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.0)`,
        [alice, track1, albumId],
      );

      await resetRole(db);
      await impersonateAnon(db);

      const { rows: hiddenRows } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(hiddenRows).toHaveLength(0);

      const fnHidden = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          albumId,
        ])
      ).rows[0]!.v;
      expect(fnHidden).toBe(false);

      // Once the round closes, anon sees the track rating.
      await resetRole(db);
      await db.query(
        `update public.rounds set closes_at = now() - interval '1 minute' where id = $1`,
        [roundId],
      );

      await impersonateAnon(db);
      const { rows: afterClose } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(afterClose).toHaveLength(1);
    });
  });

  it('anon does not see track ratings of a private profile', async () => {
    await withRollback(client, async (db) => {
      const privateUser = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'priv',
        isPublic: false,
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Privado',
        trackTitles: ['Faixa Privada'],
        trackDeezerIds: true,
      });
      const track1 = trackIds[0]!;

      await impersonateAuthenticated(db, privateUser);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 8.5)`,
        [privateUser, track1, albumId],
      );
      await db.query(
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [privateUser, track1, albumId],
      );

      await resetRole(db);
      await impersonateAnon(db);

      expect(
        (
          await db.query(`select track_id from public.track_ratings where user_id = $1`, [
            privateUser,
          ])
        ).rows,
      ).toHaveLength(0);
      expect(
        (
          await db.query(`select track_id from public.profile_top_tracks where user_id = $1`, [
            privateUser,
          ])
        ).rows,
      ).toHaveLength(0);
    });
  });

  it('group member who has not rated the open-round album does not see fellow track ratings, and sees them after rating the album', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'grp_a',
      });
      const bob = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'grp_b',
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Blind Track',
        trackTitles: ['Faixa Blind'],
        trackDeezerIds: true,
      });
      const track1 = trackIds[0]!;
      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Blind Track',
        ownerId: alice,
        memberIds: [bob],
      });

      await db.query(
        `insert into public.rounds (
          group_id, number, album_id, picker_id, picker_rotation_order,
          picker_deadline, opens_at, closes_at
        ) values (
          $1, 1, $2, $3, 1,
          now() - interval '1 hour',
          now() - interval '1 hour',
          now() + interval '5 days'
        )`,
        [groupId, albumId, alice],
      );

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [alice, track1, albumId],
      );

      // Bob has not reviewed the album -> hidden.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const { rows: beforeReview } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(beforeReview).toHaveLength(0);

      // Bob cannot probe with reader_id = null while authenticated.
      const authProbeNull = (
        await db.query<{ v: boolean }>(`select public.track_rating_visible_to($1, $2, null) as v`, [
          alice,
          albumId,
        ])
      ).rows[0]!.v;
      expect(authProbeNull).toBe(false);

      // Bob reviews the album -> now sees Alice's track rating.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.0)`, [
        bob,
        albumId,
      ]);
      const { rows: afterReview } = await db.query(
        `select track_id from public.track_ratings where user_id = $1 and album_id = $2`,
        [alice, albumId],
      );
      expect(afterReview).toHaveLength(1);
    });
  });

  it('profile_top_tracks row on an open-round album is hidden from a non-rated member and from anon', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'top_a',
      });
      const bob = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'top_b',
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Top Blind',
        trackTitles: ['Faixa Top Blind'],
        trackDeezerIds: true,
      });
      const track1 = trackIds[0]!;
      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Top Blind',
        ownerId: alice,
        memberIds: [bob],
      });

      await db.query(
        `insert into public.rounds (
          group_id, number, album_id, picker_id, picker_rotation_order,
          picker_deadline, opens_at, closes_at
        ) values (
          $1, 1, $2, $3, 1,
          now() - interval '1 hour',
          now() - interval '1 hour',
          now() + interval '5 days'
        )`,
        [groupId, albumId, alice],
      );

      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 10.0)`,
        [alice, track1, albumId],
      );
      await db.query(
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [alice, track1, albumId],
      );

      // Owner sees own pinned track.
      const { rows: ownRows } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(ownRows).toHaveLength(1);

      // Non-rated group member does NOT see it.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const { rows: bobRows } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(bobRows).toHaveLength(0);

      // Anon does NOT see it.
      await resetRole(db);
      await impersonateAnon(db);
      const { rows: anonRows } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(anonRows).toHaveLength(0);

      // Bob reviews the album -> now sees Alice's pinned track.
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.5)`, [
        bob,
        albumId,
      ]);
      const { rows: bobAfter } = await db.query(
        `select track_id from public.profile_top_tracks where user_id = $1`,
        [alice],
      );
      expect(bobAfter).toHaveLength(1);
    });
  });

  it('cannot pin a track the user has not rated and enforces position 1..5', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'pin',
      });
      const { albumId, trackIds } = await createAlbumWithTracks(db, {
        title: 'Disco Pin',
        trackTitles: ['Faixa Sem Nota', 'Faixa Com Nota'],
        trackDeezerIds: true,
      });
      const unratedTrack = trackIds[0]!;
      const ratedTrack = trackIds[1]!;

      await impersonateAuthenticated(db, alice);

      // Pinning an unrated track fails RLS with check.
      await expectQueryError(
        db,
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [alice, unratedTrack, albumId],
        /row-level security/i,
      );

      // Rate track 2, then invalid positions fail while position 1 succeeds.
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.0)`,
        [alice, ratedTrack, albumId],
      );

      for (const badPos of [0, 6]) {
        await expectQueryError(
          db,
          `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
           values ($1, $2, $3, $4)`,
          [alice, badPos, ratedTrack, albumId],
          /profile_top_tracks_position_check/i,
        );
      }

      await db.query(
        `insert into public.profile_top_tracks (user_id, position, track_id, album_id)
         values ($1, 1, $2, $3)`,
        [alice, ratedTrack, albumId],
      );

      // Anon cannot write to profile_top_tracks or track_ratings.
      await resetRole(db);
      await impersonateAnon(db);
      await expectQueryError(
        db,
        `delete from public.profile_top_tracks where user_id = $1`,
        [alice],
        /permission denied/i,
      );
    });
  });

  it('top_albums_size rejects 5 and profile_top_albums accepts position 10, rejects 11', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, {
        prefix: 'st',
        emailPrefix: 'm8g-st',
        label: 'size',
      });
      const { albumId: album1 } = await createAlbumWithTracks(db, {
        title: 'Disco 10',
        trackTitles: ['F1'],
        trackDeezerIds: true,
      });
      const { albumId: album2 } = await createAlbumWithTracks(db, {
        title: 'Disco 11',
        trackTitles: ['F1'],
        trackDeezerIds: true,
      });

      await impersonateAuthenticated(db, alice);

      // Default top_albums_size is 4 and top_tracks_mode is 'auto'.
      const { rows: defaults } = await db.query<{
        top_albums_size: number;
        top_tracks_mode: string;
      }>(`select top_albums_size, top_tracks_mode from public.profiles where id = $1`, [alice]);
      expect(defaults[0]).toEqual({ top_albums_size: 4, top_tracks_mode: 'auto' });

      // Invalid size 5 rejected.
      await expectQueryError(
        db,
        `update public.profiles set top_albums_size = 5 where id = $1`,
        [alice],
        /profiles_top_albums_size_check/i,
      );

      // Valid sizes 8 and 10 accepted.
      await db.query(`update public.profiles set top_albums_size = 8 where id = $1`, [alice]);
      await db.query(`update public.profiles set top_albums_size = 10 where id = $1`, [alice]);

      // Invalid top_tracks_mode rejected.
      await expectQueryError(
        db,
        `update public.profiles set top_tracks_mode = 'custom' where id = $1`,
        [alice],
        /profiles_top_tracks_mode_check/i,
      );

      // Position 10 accepted in profile_top_albums.
      await db.query(
        `insert into public.profile_top_albums (user_id, position, album_id)
         values ($1, 10, $2)`,
        [alice, album1],
      );

      // Position 11 rejected.
      await expectQueryError(
        db,
        `insert into public.profile_top_albums (user_id, position, album_id)
         values ($1, 11, $2)`,
        [alice, album2],
        /profile_top_albums_position_check/i,
      );
    });
  });
});
