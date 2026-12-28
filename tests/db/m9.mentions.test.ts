import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withRollback } from './support/transaction';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_DB_URL === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const DB_URL = process.env.SUPABASE_DB_URL?.trim() ?? '';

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
  await client.query('savepoint sp_expect_err');
  let caught: unknown = null;
  try {
    await client.query(sql, params);
  } catch (error) {
    caught = error;
  } finally {
    await client.query('rollback to savepoint sp_expect_err');
    await client.query('release savepoint sp_expect_err');
  }

  expect(caught).toBeTruthy();
  const message = caught instanceof Error ? caught.message : String(caught);
  expect(message).toMatch(pattern);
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

describe.skipIf(!DB_URL)('M9 group_album_tags and review_mentions RLS and triggers', () => {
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

  it('allows the album recommender to tag another member, notifies once with dedupe_key, and deduplicates re-tagging', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_rec');
      const tagged = await createThrowawayUser(db, 'm9_tag');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Dedupe');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 1', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, recommender, tagged],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await impersonateAuthenticated(db, recommender);
      await db.query(
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, tagged, recommender],
      );
      await resetRole(db);

      const expectedDedupeKey = `group:${groupId}:album:${albumId}`;
      const notificationsAfterFirst = await db.query<{
        kind: string;
        dedupe_key: string;
        payload: { group_id: string; album_id: string };
      }>(
        `select kind, dedupe_key, payload
         from public.notifications
         where user_id = $1 and kind = 'group_album_tag'`,
        [tagged],
      );

      expect(notificationsAfterFirst.rows).toHaveLength(1);
      expect(notificationsAfterFirst.rows[0]?.dedupe_key).toBe(expectedDedupeKey);
      expect(notificationsAfterFirst.rows[0]?.payload.group_id).toBe(groupId);
      expect(notificationsAfterFirst.rows[0]?.payload.album_id).toBe(albumId);

      // Delete and re-insert the tag as recommender -> trigger fires again, dedupe constraint keeps 1 notification.
      await impersonateAuthenticated(db, recommender);
      await db.query(
        `delete from public.group_album_tags
         where group_id = $1 and album_id = $2 and user_id = $3`,
        [groupId, albumId, tagged],
      );
      await db.query(
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, tagged, recommender],
      );
      await resetRole(db);

      const notificationsAfterRetag = await db.query<{ id: string }>(
        `select id
         from public.notifications
         where user_id = $1 and kind = 'group_album_tag'`,
        [tagged],
      );
      expect(notificationsAfterRetag.rows).toHaveLength(1);
    });
  });

  it('rejects tagging by another group member who did not recommend the album', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_o1');
      const otherMember = await createThrowawayUser(db, 'm9_m1');
      const target = await createThrowawayUser(db, 'm9_t1');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag RLS');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 2', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
        [groupId, recommender, otherMember, target],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await impersonateAuthenticated(db, otherMember);
      await expectQueryError(
        db,
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, target, otherMember],
        /row-level security/,
      );
      await resetRole(db);
    });
  });

  it('rejects self-tagging by the album recommender', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_s1');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Self');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 3', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1)`,
        [groupId, recommender],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await impersonateAuthenticated(db, recommender);
      await expectQueryError(
        db,
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, recommender, recommender],
        /row-level security/,
      );
      await resetRole(db);
    });
  });

  it('rejects tagging a user who is not a member of the group via FK group_album_tags_member_fkey', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_f1');
      const nonMember = await createThrowawayUser(db, 'm9_nm1');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag NonMember');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 4', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1)`,
        [groupId, recommender],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await impersonateAuthenticated(db, recommender);
      await expectQueryError(
        db,
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, nonMember, recommender],
        /group_album_tags_member_fkey/,
      );
      await resetRole(db);
    });
  });

  it('allows group members to select group_album_tags and hides them from non-members', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_v1');
      const member = await createThrowawayUser(db, 'm9_v2');
      const outsider = await createThrowawayUser(db, 'm9_v3');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Visibility');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 5', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, recommender, member],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await db.query(
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, member, recommender],
      );

      await impersonateAuthenticated(db, outsider);
      const outsiderRows = await db.query(
        `select user_id from public.group_album_tags where group_id = $1 and album_id = $2`,
        [groupId, albumId],
      );
      expect(outsiderRows.rows).toHaveLength(0);
      await resetRole(db);

      await impersonateAuthenticated(db, member);
      const memberRows = await db.query<{ user_id: string }>(
        `select user_id from public.group_album_tags where group_id = $1 and album_id = $2`,
        [groupId, albumId],
      );
      expect(memberRows.rows).toHaveLength(1);
      expect(memberRows.rows[0]?.user_id).toBe(member);
      await resetRole(db);
    });
  });

  it('prevents regular members from deleting tags and allows group admins to delete them', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'm9_d1');
      const admin = await createThrowawayUser(db, 'm9_d2');
      const recommender = await createThrowawayUser(db, 'm9_d3');
      const regularMember = await createThrowawayUser(db, 'm9_d4');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Delete');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 6', $1) returning id`,
        [owner],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'admin', 2), ($1, $4, 'member', 3), ($1, $5, 'member', 4)`,
        [groupId, owner, admin, recommender, regularMember],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await db.query(
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, regularMember, recommender],
      );

      await impersonateAuthenticated(db, regularMember);
      const regularDelete = await db.query(
        `delete from public.group_album_tags
         where group_id = $1 and album_id = $2 and user_id = $3
         returning user_id`,
        [groupId, albumId, regularMember],
      );
      expect(regularDelete.rows).toHaveLength(0);
      await resetRole(db);

      await impersonateAuthenticated(db, admin);
      const adminDelete = await db.query(
        `delete from public.group_album_tags
         where group_id = $1 and album_id = $2 and user_id = $3
         returning user_id`,
        [groupId, albumId, regularMember],
      );
      expect(adminDelete.rows).toHaveLength(1);
      await resetRole(db);
    });
  });

  it('cascades tag deletion when the tagged member leaves the group', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_c1');
      const leavingMember = await createThrowawayUser(db, 'm9_c2');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Cascade');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag 7', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, recommender, leavingMember],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await db.query(
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, leavingMember, recommender],
      );

      await db.query(`delete from public.group_members where group_id = $1 and user_id = $2`, [
        groupId,
        leavingMember,
      ]);

      const remainingTags = await db.query(
        `select user_id from public.group_album_tags where group_id = $1 and album_id = $2`,
        [groupId, albumId],
      );
      expect(remainingTags.rows).toHaveLength(0);
    });
  });

  it('delivers immediate review_mention notification outside blind rounds and rejects self-mentions and foreign inserts', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'm9_ra');
      const mentioned = await createThrowawayUser(db, 'm9_rm');
      const outsider = await createThrowawayUser(db, 'm9_ro');
      const albumId = await createThrowawayAlbum(db, 'Disco Mention Normal');

      const reviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 8.5, 'Bom disco')
         returning id`,
        [author, albumId],
      );
      const reviewId = reviewRes.rows[0]!.id;

      await impersonateAuthenticated(db, author);
      await expectQueryError(
        db,
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, author],
        /row-level security/,
      );
      await resetRole(db);

      await impersonateAuthenticated(db, outsider);
      await expectQueryError(
        db,
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, mentioned],
        /row-level security/,
      );
      await resetRole(db);

      await impersonateAuthenticated(db, author);
      await db.query(
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, mentioned],
      );
      await resetRole(db);

      const mentionRow = await db.query<{ notified_at: string | null }>(
        `select notified_at
         from public.review_mentions
         where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, mentioned],
      );
      expect(mentionRow.rows).toHaveLength(1);
      expect(mentionRow.rows[0]?.notified_at).not.toBeNull();

      const notifications = await db.query<{
        kind: string;
        dedupe_key: string;
        payload: { review_id: string; album_id: string; actor_id: string };
      }>(
        `select kind, dedupe_key, payload
         from public.notifications
         where user_id = $1 and kind = 'review_mention'`,
        [mentioned],
      );
      expect(notifications.rows).toHaveLength(1);
      expect(notifications.rows[0]?.dedupe_key).toBe(`review:${reviewId}`);
      expect(notifications.rows[0]?.payload.review_id).toBe(reviewId);
      expect(notifications.rows[0]?.payload.album_id).toBe(albumId);
      expect(notifications.rows[0]?.payload.actor_id).toBe(author);
    });
  });

  it('hides review_mentions and defers notification in an open blind round until the mentioned member reviews the album', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'm9_ba');
      const memberB = await createThrowawayUser(db, 'm9_bb');
      const albumId = await createThrowawayAlbum(db, 'Disco Mention Blind Review');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Blind Mention 1', $1, true)
         returning id`,
        [author],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, author, memberB],
      );

      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '1 hour', now() + interval '5 days')`,
        [groupId, albumId, author],
      );

      const authorReviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 9.0, 'Menção às cegas')
         returning id`,
        [author, albumId],
      );
      const reviewId = authorReviewRes.rows[0]!.id;

      await impersonateAuthenticated(db, author);
      await db.query(
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, memberB],
      );
      await resetRole(db);

      // Before B reviews: no notification, notified_at is null, and B sees 0 rows in review_mentions.
      const notifsBefore = await db.query(
        `select id from public.notifications where user_id = $1 and kind = 'review_mention'`,
        [memberB],
      );
      expect(notifsBefore.rows).toHaveLength(0);

      const mentionBefore = await db.query<{ notified_at: string | null }>(
        `select notified_at from public.review_mentions where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, memberB],
      );
      expect(mentionBefore.rows[0]?.notified_at).toBeNull();

      await impersonateAuthenticated(db, memberB);
      const visibleToBBefore = await db.query(
        `select review_id from public.review_mentions where review_id = $1`,
        [reviewId],
      );
      expect(visibleToBBefore.rows).toHaveLength(0);

      // B publishes their own review -> trigger delivers exactly 1 review_mention notification.
      await db.query(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 7.5, 'Minha nota')`,
        [memberB, albumId],
      );
      await resetRole(db);

      const notifsAfter = await db.query<{ dedupe_key: string }>(
        `select dedupe_key from public.notifications where user_id = $1 and kind = 'review_mention'`,
        [memberB],
      );
      expect(notifsAfter.rows).toHaveLength(1);
      expect(notifsAfter.rows[0]?.dedupe_key).toBe(`review:${reviewId}`);

      const mentionAfter = await db.query<{ notified_at: string | null }>(
        `select notified_at from public.review_mentions where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, memberB],
      );
      expect(mentionAfter.rows[0]?.notified_at).not.toBeNull();

      await impersonateAuthenticated(db, memberB);
      const visibleToBAfter = await db.query(
        `select review_id from public.review_mentions where review_id = $1`,
        [reviewId],
      );
      expect(visibleToBAfter.rows).toHaveLength(1);
      await resetRole(db);
    });
  });

  it('delivers deferred review_mentions once when an open round reveals without duplicating on repeated reveal or send_round_reminders', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'm9_ca');
      const memberC = await createThrowawayUser(db, 'm9_cc');
      const albumId = await createThrowawayAlbum(db, 'Disco Mention Blind Reveal');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Blind Mention 2', $1, true)
         returning id`,
        [author],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2)`,
        [groupId, author, memberC],
      );

      const roundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '1 hour', now() + interval '5 days')
         returning id`,
        [groupId, albumId, author],
      );
      const roundId = roundRes.rows[0]!.id;

      const authorReviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 8.0, 'Menção para revelar')
         returning id`,
        [author, albumId],
      );
      const reviewId = authorReviewRes.rows[0]!.id;

      await impersonateAuthenticated(db, author);
      await db.query(
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, memberC],
      );
      await resetRole(db);

      const notifsBefore = await db.query(
        `select id from public.notifications where user_id = $1 and kind = 'review_mention'`,
        [memberC],
      );
      expect(notifsBefore.rows).toHaveLength(0);

      // Close the round as superuser and run _notify_round_revealed.
      await db.query(
        `update public.rounds set closes_at = now() - interval '1 minute' where id = $1`,
        [roundId],
      );
      await db.query(`select public._notify_round_revealed($1)`, [roundId]);

      const notifsAfterReveal = await db.query<{ dedupe_key: string }>(
        `select dedupe_key from public.notifications where user_id = $1 and kind = 'review_mention'`,
        [memberC],
      );
      expect(notifsAfterReveal.rows).toHaveLength(1);
      expect(notifsAfterReveal.rows[0]?.dedupe_key).toBe(`review:${reviewId}`);

      const mentionAfterReveal = await db.query<{ notified_at: string | null }>(
        `select notified_at from public.review_mentions where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, memberC],
      );
      expect(mentionAfterReveal.rows[0]?.notified_at).not.toBeNull();

      // Re-running _notify_round_revealed and send_round_reminders must not duplicate.
      await db.query(`select public._notify_round_revealed($1)`, [roundId]);
      await db.query(`select public.send_round_reminders()`);

      const notifsAfterRepeat = await db.query(
        `select id from public.notifications where user_id = $1 and kind = 'review_mention'`,
        [memberC],
      );
      expect(notifsAfterRepeat.rows).toHaveLength(1);
    });
  });

  it('rejects a recommender tagging on behalf of someone else (spoofed tagged_by)', async () => {
    await withRollback(client, async (db) => {
      const recommender = await createThrowawayUser(db, 'm9_sp1');
      const otherMember = await createThrowawayUser(db, 'm9_sp2');
      const target = await createThrowawayUser(db, 'm9_sp3');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Spoof');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag Spoof', $1) returning id`,
        [recommender],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
        [groupId, recommender, otherMember, target],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await impersonateAuthenticated(db, recommender);
      await expectQueryError(
        db,
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, target, otherMember],
        /row-level security/,
      );
      await resetRole(db);

      const rows = await db.query(
        `select user_id from public.group_album_tags where group_id = $1 and album_id = $2`,
        [groupId, albumId],
      );
      expect(rows.rows).toHaveLength(0);
    });
  });

  it('lets the recommender who tagged remove their own tag even without admin role', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'm9_rmo');
      const recommender = await createThrowawayUser(db, 'm9_rmr');
      const target = await createThrowawayUser(db, 'm9_rmt');
      const albumId = await createThrowawayAlbum(db, 'Disco Tag Own Delete');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id) values ('Grupo Tag Own Delete', $1) returning id`,
        [owner],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
        [groupId, owner, recommender, target],
      );

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, albumId, recommender],
      );

      await impersonateAuthenticated(db, recommender);
      await db.query(
        `insert into public.group_album_tags (group_id, album_id, user_id, tagged_by)
         values ($1, $2, $3, $4)`,
        [groupId, albumId, target, recommender],
      );

      const deleted = await db.query(
        `delete from public.group_album_tags
         where group_id = $1 and album_id = $2 and user_id = $3`,
        [groupId, albumId, target],
      );
      expect(deleted.rowCount).toBe(1);
      await resetRole(db);
    });
  });

  it('lets only the review author delete review mentions', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'm9_dma');
      const mentioned = await createThrowawayUser(db, 'm9_dmm');
      const otherMember = await createThrowawayUser(db, 'm9_dmo');
      const albumId = await createThrowawayAlbum(db, 'Disco Mention Delete');

      const reviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 8.0, 'Menção para testar delete')
         returning id`,
        [author, albumId],
      );
      const reviewId = reviewRes.rows[0]!.id;

      await impersonateAuthenticated(db, author);
      await db.query(
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, mentioned],
      );
      await resetRole(db);

      await impersonateAuthenticated(db, otherMember);
      const otherDelete = await db.query(
        `delete from public.review_mentions
         where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, mentioned],
      );
      expect(otherDelete.rowCount).toBe(0);
      await resetRole(db);

      const stillExists = await db.query(
        `select review_id from public.review_mentions where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, mentioned],
      );
      expect(stillExists.rows).toHaveLength(1);

      await impersonateAuthenticated(db, author);
      const authorDelete = await db.query(
        `delete from public.review_mentions
         where review_id = $1 and mentioned_user_id = $2`,
        [reviewId, mentioned],
      );
      expect(authorDelete.rowCount).toBe(1);
      await resetRole(db);
    });
  });

  it('hides review mentions of a review the viewer cannot see', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'm9_hva');
      const mentioned = await createThrowawayUser(db, 'm9_hvm');
      const unratedViewer = await createThrowawayUser(db, 'm9_hvu');
      const albumId = await createThrowawayAlbum(db, 'Disco Mention Hidden Viewer');

      const groupRes = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('Grupo Mention Hidden Viewer', $1, true)
         returning id`,
        [author],
      );
      const groupId = groupRes.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2), ($1, $4, 'member', 3)`,
        [groupId, author, mentioned, unratedViewer],
      );

      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '1 hour', now() + interval '5 days')`,
        [groupId, albumId, author],
      );

      const reviewRes = await db.query<{ id: string }>(
        `insert into public.reviews (user_id, album_id, score, body)
         values ($1, $2, 9.0, 'Menção oculta na rodada')
         returning id`,
        [author, albumId],
      );
      const reviewId = reviewRes.rows[0]!.id;

      await impersonateAuthenticated(db, author);
      await db.query(
        `insert into public.review_mentions (review_id, mentioned_user_id)
         values ($1, $2)`,
        [reviewId, mentioned],
      );
      await resetRole(db);

      await impersonateAuthenticated(db, unratedViewer);
      const viewerRows = await db.query(
        `select review_id from public.review_mentions where review_id = $1`,
        [reviewId],
      );
      expect(viewerRows.rows).toHaveLength(0);
      await resetRole(db);

      // Quem foi mencionado também ainda não avaliou: a menção fica oculta.
      await impersonateAuthenticated(db, mentioned);
      const mentionedRows = await db.query(
        `select review_id from public.review_mentions where review_id = $1`,
        [reviewId],
      );
      expect(mentionedRows.rows).toHaveLength(0);
      await resetRole(db);

      // Controle positivo: depois de avaliar, o mesmo leitor passa a ver a menção.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.0)`, [
        unratedViewer,
        albumId,
      ]);
      await impersonateAuthenticated(db, unratedViewer);
      const afterReviewRows = await db.query(
        `select review_id from public.review_mentions where review_id = $1`,
        [reviewId],
      );
      expect(afterReviewRows.rows).toHaveLength(1);
      await resetRole(db);
    });
  });
});
