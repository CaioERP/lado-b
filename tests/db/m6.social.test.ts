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
    '[db tests] Skipping M6 social tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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
  const email = `m6-test-${label}-${suffix}@ladob.dev`;
  const username = `m6_${label}_${suffix}`.slice(0, 20);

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
  const base = Math.floor(1_600_000_000 + Math.random() * 300_000_000);
  const ids: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.albums (deezer_id, title, artist, year, track_count)
       values ($1, $2, $3, 2024, 1)
       returning id`,
      [base + i, `Disco Social ${i + 1}`, `Artista ${i + 1}`],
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

describe.skipIf(!DB_URL)('M6 social: comments, reactions, notifications, and polêmica', () => {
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

  it('scopes comments and reactions strictly by group, hides them from non-members, and rejects reviews by non-group authors', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'author');
      const g1Only = await createThrowawayUser(db, 'g1only');
      const g2Member = await createThrowawayUser(db, 'g2mem');
      const outsider = await createThrowawayUser(db, 'out');
      const [albumId] = await createSyntheticAlbums(db, 1);

      const g1 = await createGroupWithMembers(db, 'Grupo Um', author, [{ userId: g1Only }]);
      const g2 = await createGroupWithMembers(db, 'Grupo Dois', author, [{ userId: g2Member }]);

      const authorReviewId = await insertReview(db, author, albumId!, 9.0, 'Review do autor');
      const outsiderReviewId = await insertReview(db, outsider, albumId!, 8.0, 'Review fora');

      // g1Only comments & reacts in G1
      await impersonateAuthenticated(db, g1Only);
      await db.query(
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, $4)`,
        [authorReviewId, g1, g1Only, 'Thread exclusiva do G1'],
      );
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [authorReviewId, g1, g1Only],
      );

      // Cannot comment or react on a review whose author is NOT in G1
      await expectQueryError(
        db,
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, 'inválido')`,
        [outsiderReviewId, g1, g1Only],
        /row-level security/i,
      );
      await expectQueryError(
        db,
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [outsiderReviewId, g1, g1Only],
        /row-level security/i,
      );

      // g2Member comments & reacts on the SAME review in G2
      await resetRole(db);
      await impersonateAuthenticated(db, g2Member);
      await db.query(
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, $4)`,
        [authorReviewId, g2, g2Member, 'Thread exclusiva do G2'],
      );
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'coracao')`,
        [authorReviewId, g2, g2Member],
      );

      // g1Only (not in G2) sees ONLY G1's thread and reaction, NEVER G2's
      await resetRole(db);
      await impersonateAuthenticated(db, g1Only);
      const g1Comments = await db.query<{ group_id: string; body: string }>(
        `select group_id, body from public.comments where review_id = $1`,
        [authorReviewId],
      );
      expect(g1Comments.rows).toEqual([{ group_id: g1, body: 'Thread exclusiva do G1' }]);

      const g1Reactions = await db.query<{ group_id: string; kind: string }>(
        `select group_id, kind from public.reactions where review_id = $1`,
        [authorReviewId],
      );
      expect(g1Reactions.rows).toEqual([{ group_id: g1, kind: 'fogo' }]);

      // Outsider sees ZERO comments and ZERO reactions and cannot write to G1
      await resetRole(db);
      await impersonateAuthenticated(db, outsider);
      const outsiderComments = await db.query(
        `select id from public.comments where review_id = $1`,
        [authorReviewId],
      );
      expect(outsiderComments.rows).toHaveLength(0);

      const outsiderReactions = await db.query(
        `select kind from public.reactions where review_id = $1`,
        [authorReviewId],
      );
      expect(outsiderReactions.rows).toHaveLength(0);

      await expectQueryError(
        db,
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, 'intruso')`,
        [authorReviewId, g1, outsider],
        /row-level security/i,
      );
      await expectQueryError(
        db,
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [authorReviewId, g1, outsider],
        /row-level security/i,
      );
    });
  });

  it('hides comments and reactions on a blind open-round review from unrated members and blocks writes until they rate', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'bauth');
      const ratedPeer = await createThrowawayUser(db, 'brated');
      const unratedReader = await createThrowawayUser(db, 'bunrat');
      const [albumId] = await createSyntheticAlbums(db, 1);

      const groupId = await createGroupWithMembers(db, 'Rodada Cega Social', author, [
        { userId: ratedPeer },
        { userId: unratedReader },
      ]);

      await db.query(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '2 days', now() - interval '1 day', now() + interval '4 days')`,
        [groupId, albumId, author],
      );

      const authorReviewId = await insertReview(
        db,
        author,
        albumId!,
        9.5,
        'TEXTO SECRETO DA RODADA',
        ['Clássico'],
      );
      await insertReview(db, ratedPeer, albumId!, 8.0, 'Já avaliei');

      // ratedPeer can see author's review, so ratedPeer CAN comment and react
      await impersonateAuthenticated(db, ratedPeer);
      await db.query(
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, 'Comentário sobre review oculto')`,
        [authorReviewId, groupId, ratedPeer],
      );
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [authorReviewId, groupId, ratedPeer],
      );

      // unratedReader MUST NOT see the comment or reaction, and MUST NOT be able to write either
      await resetRole(db);
      await impersonateAuthenticated(db, unratedReader);
      const hiddenComments = await db.query(
        `select id, body from public.comments where review_id = $1`,
        [authorReviewId],
      );
      expect(hiddenComments.rows).toHaveLength(0);

      const hiddenReactions = await db.query(
        `select kind from public.reactions where review_id = $1`,
        [authorReviewId],
      );
      expect(hiddenReactions.rows).toHaveLength(0);

      await expectQueryError(
        db,
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, 'chute')`,
        [authorReviewId, groupId, unratedReader],
        /row-level security/i,
      );
      await expectQueryError(
        db,
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [authorReviewId, groupId, unratedReader],
        /row-level security/i,
      );

      // Once unratedReader publishes their own review, comments and reactions unlock
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.5)`, [
        unratedReader,
        albumId,
      ]);
      const unlockedComments = await db.query<{ body: string }>(
        `select body from public.comments where review_id = $1`,
        [authorReviewId],
      );
      expect(unlockedComments.rows).toEqual([{ body: 'Comentário sobre review oculto' }]);

      const unlockedReactions = await db.query<{ kind: string }>(
        `select kind from public.reactions where review_id = $1`,
        [authorReviewId],
      );
      expect(unlockedReactions.rows).toEqual([{ kind: 'fogo' }]);
    });
  });

  it('enforces comment edit/delete permissions and the reaction kind check constraint', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, 'owner');
      const admin = await createThrowawayUser(db, 'admin');
      const memberA = await createThrowawayUser(db, 'mema');
      const memberB = await createThrowawayUser(db, 'memb');
      const [albumId] = await createSyntheticAlbums(db, 1);

      const groupId = await createGroupWithMembers(db, 'Permissões', owner, [
        { userId: admin, role: 'admin' },
        { userId: memberA, role: 'member' },
        { userId: memberB, role: 'member' },
      ]);
      const reviewId = await insertReview(db, owner, albumId!, 8.5, 'Bom disco');

      // Invalid reaction kind fails check constraint
      await impersonateAuthenticated(db, memberA);
      await expectQueryError(
        db,
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'invalido')`,
        [reviewId, groupId, memberA],
        /reactions_kind_check/i,
      );

      // All 12 valid kinds succeed and can be toggled off by owner
      for (const kind of [
        'fogo',
        'coracao',
        'risada',
        'concordo',
        'discordo',
        'aplauso',
        'pirei',
        'chorei',
        'duvida',
        'olhos',
        'sono',
        'joia',
      ]) {
        await db.query(
          `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, $4)`,
          [reviewId, groupId, memberA, kind],
        );
      }

      // memberA creates two comments
      const c1Res = await db.query<{ id: string }>(
        `insert into public.comments (review_id, group_id, user_id, body)
         values ($1, $2, $3, 'Primeiro texto') returning id`,
        [reviewId, groupId, memberA],
      );
      const c2Res = await db.query<{ id: string }>(
        `insert into public.comments (review_id, group_id, user_id, body)
         values ($1, $2, $3, 'Segundo texto') returning id`,
        [reviewId, groupId, memberA],
      );
      const c1Id = c1Res.rows[0]!.id;
      const c2Id = c2Res.rows[0]!.id;

      // Author can edit own comment and edited_at is set by trigger
      const editRes = await db.query<{ body: string; edited_at: string | null }>(
        `update public.comments set body = 'Texto editado' where id = $1 returning body, edited_at`,
        [c1Id],
      );
      expect(editRes.rows[0]?.body).toBe('Texto editado');
      expect(editRes.rows[0]?.edited_at).not.toBeNull();

      // Author cannot directly mutate group_id (column grant)
      await expectQueryError(
        db,
        `update public.comments set group_id = $1 where id = $2`,
        [groupId, c1Id],
        /permission denied/i,
      );

      // memberB cannot edit or delete memberA's comment, nor delete memberA's reaction
      await resetRole(db);
      await impersonateAuthenticated(db, memberB);
      const bEdit = await db.query(
        `update public.comments set body = 'Hack' where id = $1 returning id`,
        [c1Id],
      );
      expect(bEdit.rows).toHaveLength(0);
      const bDel = await db.query(`delete from public.comments where id = $1 returning id`, [c1Id]);
      expect(bDel.rows).toHaveLength(0);
      const bDelRx = await db.query(
        `delete from public.reactions where review_id = $1 and user_id = $2 returning kind`,
        [reviewId, memberA],
      );
      expect(bDelRx.rows).toHaveLength(0);

      // admin CANNOT edit memberA's comment, CAN delete it
      await resetRole(db);
      await impersonateAuthenticated(db, admin);
      const adminEdit = await db.query(
        `update public.comments set body = 'Admin edit' where id = $1 returning id`,
        [c1Id],
      );
      expect(adminEdit.rows).toHaveLength(0);
      const adminDel = await db.query(`delete from public.comments where id = $1 returning id`, [
        c1Id,
      ]);
      expect(adminDel.rows).toHaveLength(1);

      // memberA CAN delete own remaining comment and own reaction
      await resetRole(db);
      await impersonateAuthenticated(db, memberA);
      const ownDel = await db.query(`delete from public.comments where id = $1 returning id`, [
        c2Id,
      ]);
      expect(ownDel.rows).toHaveLength(1);
      const ownDelRx = await db.query(
        `delete from public.reactions where review_id = $1 and group_id = $2 and user_id = $3 and kind = 'fogo' returning kind`,
        [reviewId, groupId, memberA],
      );
      expect(ownDelRx.rows).toHaveLength(1);
    });
  });

  it('fires every notification kind accurately without self-notifications, keeps payloads blind-safe, enforces privacy/read_at-only updates, and dedupes reminders', async () => {
    await withRollback(client, async (db) => {
      const alice = await createThrowawayUser(db, 'alice');
      const bob = await createThrowawayUser(db, 'bob');
      const carol = await createThrowawayUser(db, 'carol');
      const [album1, album2] = await createSyntheticAlbums(db, 2);

      // 1. new_follower (bob follows alice -> alice notified once; unfollow + re-follow deduped)
      await impersonateAuthenticated(db, bob);
      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        bob,
        alice,
      ]);
      await db.query(`delete from public.follows where follower_id = $1 and followee_id = $2`, [
        bob,
        alice,
      ]);
      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        bob,
        alice,
      ]);

      await resetRole(db);
      const followNotifs = await db.query<{
        user_id: string;
        kind: string;
        payload: Record<string, unknown>;
      }>(
        `select user_id, kind, payload from public.notifications where user_id = $1 and kind = 'new_follower'`,
        [alice],
      );
      expect(followNotifs.rows).toHaveLength(1);
      expect(followNotifs.rows[0]?.payload.actor_id).toBe(bob);

      // Create group with alice (owner, rot 1), bob (member, rot 2), carol (member, rot 3)
      const groupId = await createGroupWithMembers(db, 'Notificações Clube', alice, [
        { userId: bob },
        { userId: carol },
      ]);

      // 2. start_rounds -> your_turn_to_pick for alice (rot 1)
      await impersonateAuthenticated(db, alice);
      const startRes = await db.query<{ round_id: string }>(
        `select public.start_rounds($1) as round_id`,
        [groupId],
      );
      const round1Id = startRes.rows[0]!.round_id;

      await resetRole(db);
      const turnAlice = await db.query(
        `select user_id from public.notifications where kind = 'your_turn_to_pick' and payload->>'round_id' = $1`,
        [round1Id],
      );
      expect(turnAlice.rows).toEqual([{ user_id: alice }]);

      // 3. pick_deadline_soon (~6h left) + dedupe on repeated calls
      await db.query(
        `update public.rounds set picker_deadline = now() + interval '6 hours' where id = $1`,
        [round1Id],
      );
      const r1 = await db.query<{ cnt: number }>(`select public.send_round_reminders() as cnt`);
      expect(r1.rows[0]?.cnt).toBeGreaterThanOrEqual(1);
      await db.query(`select public.send_round_reminders()`);

      const pickSoonRows = await db.query<{ user_id: string }>(
        `select user_id from public.notifications where kind = 'pick_deadline_soon' and payload->>'round_id' = $1`,
        [round1Id],
      );
      expect(pickSoonRows.rows).toEqual([{ user_id: alice }]);

      // 4. Picker timeout skip -> your_turn_to_pick fires for bob (rot 2)
      await db.query(
        `update public.rounds set picker_deadline = now() - interval '1 hour' where id = $1`,
        [round1Id],
      );
      await impersonateAuthenticated(db, bob);
      await db.query(`select public.advance_group_rounds($1)`, [groupId]);

      await resetRole(db);
      const turnAfterSkip = await db.query<{ user_id: string }>(
        `select user_id from public.notifications where kind = 'your_turn_to_pick' and payload->>'round_id' = $1 order by created_at asc`,
        [round1Id],
      );
      // now() is constant inside the test transaction, so both rows share created_at and
      // their order is undefined: compare as a set.
      expect(turnAfterSkip.rows.map((r) => r.user_id).sort()).toEqual([alice, bob].sort());

      // 5. Bob picks album1 -> round_opened goes to alice and carol, NEVER to bob (picker)
      await impersonateAuthenticated(db, bob);
      await db.query(`select * from public.pick_round_album($1, $2)`, [round1Id, album1]);

      await resetRole(db);
      const openedRows = await db.query<{ user_id: string; payload: Record<string, unknown> }>(
        `select user_id, payload from public.notifications where kind = 'round_opened' and payload->>'round_id' = $1`,
        [round1Id],
      );
      expect(new Set(openedRows.rows.map((r) => r.user_id))).toEqual(new Set([alice, carol]));

      // 6. round_closing_soon (~12h left): alice has rated, bob & carol have NOT -> only bob & carol notified, deduped
      const secretBody = 'TEXTO_SUPER_SECRETO_999';
      const aliceReviewId = await insertReview(db, alice, album1!, 9.5, secretBody, ['Clássico']);
      await db.query(
        `update public.rounds set closes_at = now() + interval '12 hours' where id = $1`,
        [round1Id],
      );
      await db.query(`select public.send_round_reminders()`);
      await db.query(`select public.send_round_reminders()`);

      const closingRows = await db.query<{ user_id: string; payload: Record<string, unknown> }>(
        `select user_id, payload from public.notifications where kind = 'round_closing_soon' and payload->>'round_id' = $1`,
        [round1Id],
      );
      expect(new Set(closingRows.rows.map((r) => r.user_id))).toEqual(new Set([bob, carol]));
      expect(closingRows.rows).toHaveLength(2);

      // 7. Round closes -> advance_group_rounds emits round_revealed to ALL 3 members (deduped), NO scores in payload
      await db.query(
        `update public.rounds set opens_at = now() - interval '2 days', closes_at = now() - interval '5 minutes' where id = $1`,
        [round1Id],
      );
      await impersonateAuthenticated(db, alice);
      await db.query(`select public.advance_group_rounds($1)`, [groupId]);
      await resetRole(db);
      await db.query(`select public.send_round_reminders()`);

      const revealedRows = await db.query<{ user_id: string; payload: Record<string, unknown> }>(
        `select user_id, payload from public.notifications where kind = 'round_revealed' and payload->>'round_id' = $1`,
        [round1Id],
      );
      expect(new Set(revealedRows.rows.map((r) => r.user_id))).toEqual(
        new Set([alice, bob, carol]),
      );
      expect(revealedRows.rows).toHaveLength(3);
      for (const row of revealedRows.rows) {
        const serialized = JSON.stringify(row.payload);
        expect(serialized).not.toContain('9.5');
        expect(serialized).not.toContain(secretBody);
        expect(serialized).not.toContain('Clássico');
      }

      // 8. Reactions: self-reaction generates NO notification; bob reacts -> alice gets 1; carol reacts -> aggregated
      await impersonateAuthenticated(db, alice);
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [aliceReviewId, groupId, alice],
      );
      await resetRole(db);
      const selfRxNotif = await db.query(
        `select id from public.notifications where user_id = $1 and kind = 'reaction'`,
        [alice],
      );
      expect(selfRxNotif.rows).toHaveLength(0);

      await impersonateAuthenticated(db, bob);
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'fogo')`,
        [aliceReviewId, groupId, bob],
      );
      await resetRole(db);
      const bobRxNotif = await db.query<{ payload: Record<string, unknown> }>(
        `select payload from public.notifications where user_id = $1 and kind = 'reaction'`,
        [alice],
      );
      expect(bobRxNotif.rows).toHaveLength(1);
      expect(bobRxNotif.rows[0]?.payload.other_actors_count).toBe(0);

      await impersonateAuthenticated(db, carol);
      await db.query(
        `insert into public.reactions (review_id, group_id, user_id, kind) values ($1, $2, $3, 'coracao')`,
        [aliceReviewId, groupId, carol],
      );
      await resetRole(db);
      const aggRxNotif = await db.query<{ payload: Record<string, unknown> }>(
        `select payload from public.notifications where user_id = $1 and kind = 'reaction'`,
        [alice],
      );
      expect(aggRxNotif.rows).toHaveLength(1);
      expect(aggRxNotif.rows[0]?.payload.other_actors_count).toBe(1);
      expect(JSON.stringify(aggRxNotif.rows[0]?.payload)).not.toContain('9.5');
      expect(JSON.stringify(aggRxNotif.rows[0]?.payload)).not.toContain(secretBody);
      expect(JSON.stringify(aggRxNotif.rows[0]?.payload)).not.toContain('Clássico');

      // 9. Comments: bob comments on alice's review -> alice notified (not bob);
      // carol then comments -> BOTH alice (author) and bob (earlier commenter) notified (not carol);
      // alice self-comment on own review -> bob and carol notified (not alice).
      await impersonateAuthenticated(db, bob);
      await db.query(
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, 'Baita nota!')`,
        [aliceReviewId, groupId, bob],
      );
      await resetRole(db);
      const cNotif1 = await db.query<{ user_id: string; payload: Record<string, unknown> }>(
        `select user_id, payload from public.notifications where kind = 'comment' and payload->>'review_id' = $1`,
        [aliceReviewId],
      );
      expect(cNotif1.rows.map((r) => r.user_id)).toEqual([alice]);
      expect(cNotif1.rows[0]?.payload.is_review_author).toBe(true);
      expect(JSON.stringify(cNotif1.rows[0]?.payload)).not.toContain('9.5');
      expect(JSON.stringify(cNotif1.rows[0]?.payload)).not.toContain(secretBody);
      expect(JSON.stringify(cNotif1.rows[0]?.payload)).not.toContain('Clássico');

      await impersonateAuthenticated(db, carol);
      const carolCommentRes = await db.query<{ id: string }>(
        `insert into public.comments (review_id, group_id, user_id, body) values ($1, $2, $3, 'Também curti') returning id`,
        [aliceReviewId, groupId, carol],
      );
      await resetRole(db);
      const cNotif2 = await db.query<{ user_id: string; payload: Record<string, unknown> }>(
        `select user_id, payload from public.notifications where kind = 'comment' and payload->>'comment_id' = $1`,
        [carolCommentRes.rows[0]!.id],
      );
      expect(new Set(cNotif2.rows.map((r) => r.user_id))).toEqual(new Set([alice, bob]));
      const bobRow = cNotif2.rows.find((r) => r.user_id === bob);
      expect(bobRow?.payload.is_review_author).toBe(false);

      // 10. Notifications RLS: private to owner, read_at-only update, no client inserts/deletes
      await impersonateAuthenticated(db, alice);
      const aliceNotifs = await db.query<{ id: string; user_id: string }>(
        `select id, user_id from public.notifications`,
      );
      expect(aliceNotifs.rows.length).toBeGreaterThan(0);
      expect(aliceNotifs.rows.every((r) => r.user_id === alice)).toBe(true);

      const sampleNotifId = aliceNotifs.rows[0]!.id;
      const marked = await db.query<{ read_at: string | null }>(
        `update public.notifications set read_at = now() where id = $1 returning read_at`,
        [sampleNotifId],
      );
      expect(marked.rows[0]?.read_at).not.toBeNull();

      // Cannot update payload, cannot insert, cannot delete
      await expectQueryError(
        db,
        `update public.notifications set payload = '{}'::jsonb where id = $1`,
        [sampleNotifId],
        /permission denied/i,
      );
      await expectQueryError(
        db,
        `insert into public.notifications (user_id, kind, payload, dedupe_key) values ($1, 'new_follower', '{}'::jsonb, 'fake')`,
        [alice],
        /permission denied/i,
      );
      await expectQueryError(
        db,
        `delete from public.notifications where id = $1`,
        [sampleNotifId],
        /permission denied/i,
      );

      // Bob cannot see or update Alice's notification
      await resetRole(db);
      await impersonateAuthenticated(db, bob);
      const bobSeesAlice = await db.query(`select id from public.notifications where id = $1`, [
        sampleNotifId,
      ]);
      expect(bobSeesAlice.rows).toHaveLength(0);
      const bobMarksAlice = await db.query(
        `update public.notifications set read_at = now() where id = $1 returning id`,
        [sampleNotifId],
      );
      expect(bobMarksAlice.rows).toHaveLength(0);

      // Suppress unused variable warning for album2
      expect(album2).toBeTruthy();
    });
  });

  it('group_polemica and round_polemica pick highest std dev, ignore < 3 ratings, enforce membership, and respect blind visibility', async () => {
    await withRollback(client, async (db) => {
      const u1 = await createThrowawayUser(db, 'p1');
      const u2 = await createThrowawayUser(db, 'p2');
      const u3 = await createThrowawayUser(db, 'p3');
      const u4 = await createThrowawayUser(db, 'p4');
      const outsider = await createThrowawayUser(db, 'pout');
      const [albTwoRatings, albMild, albWild, albBlindWild] = await createSyntheticAlbums(db, 4);

      const groupId = await createGroupWithMembers(db, 'Polêmica Clube', u1, [
        { userId: u2 },
        { userId: u3 },
        { userId: u4 },
      ]);

      for (const albumId of [albTwoRatings!, albMild!, albWild!, albBlindWild!]) {
        await db.query(
          `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
          [groupId, albumId, u1],
        );
      }

      // Album with only 2 ratings (huge spread 1.0 vs 10.0) -> MUST be ignored (< 3 ratings)
      await insertReview(db, u1, albTwoRatings!, 1.0);
      await insertReview(db, u2, albTwoRatings!, 10.0);

      // Album with 3 mild ratings (7.0, 7.5, 8.0) -> small std dev
      await insertReview(db, u1, albMild!, 7.0);
      await insertReview(db, u2, albMild!, 7.5);
      await insertReview(db, u3, albMild!, 8.0);

      // Album with 3 polarizing ratings (3.0, 6.5, 9.5) -> visible polêmica
      await insertReview(db, u1, albWild!, 3.0);
      await insertReview(db, u2, albWild!, 6.5);
      await insertReview(db, u3, albWild!, 9.5);

      // Open blind round with EVEN HIGHER spread (0.0, 5.0, 10.0) rated by u1, u2, u3 — u4 has NOT rated
      const openRoundRes = await db.query<{ id: string }>(
        `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
         values ($1, 1, $2, $3, 1, now() + interval '2 days', now() - interval '1 day', now() + interval '5 days')
         returning id`,
        [groupId, albBlindWild, u1],
      );
      const openRoundId = openRoundRes.rows[0]!.id;
      await insertReview(db, u1, albBlindWild!, 0.0);
      await insertReview(db, u2, albBlindWild!, 5.0);
      await insertReview(db, u3, albBlindWild!, 10.0);

      // Outsider sees NOTHING from group_polemica or round_polemica
      await impersonateAuthenticated(db, outsider);
      const outsiderPolemica = await db.query(`select * from public.group_polemica($1)`, [groupId]);
      expect(outsiderPolemica.rows).toHaveLength(0);
      const outsiderRoundPol = await db.query(`select * from public.round_polemica($1)`, [
        openRoundId,
      ]);
      expect(outsiderRoundPol.rows).toHaveLength(0);

      // u4 (unrated on albBlindWild) MUST NOT see albBlindWild in group_polemica or round_polemica!
      // Instead, group_polemica returns albWild (3.0 to 9.5).
      await resetRole(db);
      await impersonateAuthenticated(db, u4);
      const u4Polemica = await db.query<{
        album_id: string;
        min_score: string;
        max_score: string;
        spread: string;
        min_user_id: string;
        max_user_id: string;
      }>(`select * from public.group_polemica($1)`, [groupId]);
      expect(u4Polemica.rows).toHaveLength(1);
      expect(u4Polemica.rows[0]?.album_id).toBe(albWild);
      expect(Number(u4Polemica.rows[0]?.min_score)).toBe(3.0);
      expect(Number(u4Polemica.rows[0]?.max_score)).toBe(9.5);
      expect(Number(u4Polemica.rows[0]?.spread)).toBe(6.5);
      expect(u4Polemica.rows[0]?.min_user_id).toBe(u1);
      expect(u4Polemica.rows[0]?.max_user_id).toBe(u3);

      const u4BlindRoundPol = await db.query(`select * from public.round_polemica($1)`, [
        openRoundId,
      ]);
      expect(u4BlindRoundPol.rows).toHaveLength(0);

      // u1 (already rated albBlindWild) sees albBlindWild as highest spread in both group_polemica and round_polemica
      await resetRole(db);
      await impersonateAuthenticated(db, u1);
      const u1Polemica = await db.query<{
        album_id: string;
        min_score: string;
        max_score: string;
      }>(`select * from public.group_polemica($1)`, [groupId]);
      expect(u1Polemica.rows).toHaveLength(1);
      expect(u1Polemica.rows[0]?.album_id).toBe(albBlindWild);
      expect(Number(u1Polemica.rows[0]?.min_score)).toBe(0.0);
      expect(Number(u1Polemica.rows[0]?.max_score)).toBe(10.0);

      const u1RoundPol = await db.query<{
        album_id: string;
        rating_count: number;
        spread: string;
      }>(`select * from public.round_polemica($1)`, [openRoundId]);
      expect(u1RoundPol.rows).toHaveLength(1);
      expect(u1RoundPol.rows[0]?.album_id).toBe(albBlindWild);
      expect(u1RoundPol.rows[0]?.rating_count).toBe(3);
      expect(Number(u1RoundPol.rows[0]?.spread)).toBe(10.0);
    });
  });
});
