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
    '[db tests] Skipping M3 RLS tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function impersonateAnon(client: Client): Promise<void> {
  await client.query('set local role anon');
  await client.query(`select set_config('request.jwt.claims', '', true)`);
}

async function createThrowawayUser(db: Client, label: string): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const email = `m3-test-${label}-${suffix}@ladob.dev`;
  const username = `t_${label}_${suffix}`.slice(0, 20);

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

async function insertSyntheticAlbum(db: Client): Promise<string> {
  const deezerId = Math.floor(1_100_000_000 + Math.random() * 800_000_000);
  const { rows } = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, track_count)
     values ($1, 'Disco Grupo Teste', 'Artista Grupo', 2022, 1)
     returning id`,
    [deezerId],
  );
  return rows[0]!.id;
}

describe.skipIf(!DB_URL)('M3 groups, invites, roles, limits, and stats RLS', () => {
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

  it('creates a group atomically with owner membership and blocks direct client inserts', async () => {
    await withRollback(client, async (db) => {
      const aliceId = await createThrowawayUser(db, 'alice');
      await impersonateAuthenticated(db, aliceId);

      // Direct inserts into groups and group_members must fail
      await db.query('savepoint sp_direct_group');
      await expect(
        db.query(`insert into public.groups (name, owner_id) values ('Direto', $1)`, [aliceId]),
      ).rejects.toThrow(/permission denied|row-level security/i);
      await db.query('rollback to savepoint sp_direct_group');

      // create_group creates the group + owner row
      const { rows } = await db.query<{ group_id: string }>(
        `select public.create_group('Clube de Teste') as group_id`,
      );
      const groupId = rows[0]!.group_id;
      expect(groupId).toMatch(/^[0-9a-f-]{36}$/);

      const groupRow = await db.query<{ name: string; owner_id: string }>(
        `select name, owner_id from public.groups where id = $1`,
        [groupId],
      );
      expect(groupRow.rows).toEqual([{ name: 'Clube de Teste', owner_id: aliceId }]);

      const memberRow = await db.query<{ role: string; rotation_order: number }>(
        `select role, rotation_order from public.group_members where group_id = $1 and user_id = $2`,
        [groupId, aliceId],
      );
      expect(memberRow.rows).toEqual([{ role: 'owner', rotation_order: 1 }]);

      await db.query('savepoint sp_direct_member');
      await expect(
        db.query(
          `insert into public.group_members (group_id, user_id, role, rotation_order)
           values ($1, $2, 'member', 2)`,
          [groupId, aliceId],
        ),
      ).rejects.toThrow(/permission denied|row-level security/i);
      await db.query('rollback to savepoint sp_direct_member');
    });
  });

  it('hides groups, members, albums, invites, and stats from non-members and hides invites from regular members', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'own');
      const memberId = await createThrowawayUser(db, 'mem');
      const outsiderId = await createThrowawayUser(db, 'out');
      const albumId = await insertSyntheticAlbum(db);

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Privado') as id`)
      ).rows[0]!.id;

      const inviteToken = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by)
           values ($1, $2)
           returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by, note)
         values ($1, $2, $3, 'Ouvir hoje')`,
        [groupId, albumId, ownerId],
      );

      // Member joins via accept_invite
      await impersonateAuthenticated(db, memberId);
      const acceptRes = await db.query<{
        group_id: string;
        already_member: boolean;
        error_code: string | null;
      }>(`select * from public.accept_invite($1)`, [inviteToken]);
      expect(acceptRes.rows[0]).toEqual({
        group_id: groupId,
        already_member: false,
        error_code: null,
      });

      // Regular member sees group, members, albums, and stats — but NOT invites
      expect((await db.query(`select id from public.groups where id = $1`, [groupId])).rowCount).toBe(
        1,
      );
      expect(
        (await db.query(`select user_id from public.group_members where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(2);
      expect(
        (await db.query(`select album_id from public.group_albums where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(1);
      expect(
        (await db.query(`select album_id from public.group_album_stats where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(1);
      expect(
        (await db.query(`select id from public.group_invites where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(0);

      await db.query('savepoint sp_member_create_invite');
      await expect(
        db.query(`insert into public.group_invites (group_id, created_by) values ($1, $2)`, [
          groupId,
          memberId,
        ]),
      ).rejects.toThrow(/row-level security/i);
      await db.query('rollback to savepoint sp_member_create_invite');

      // Outsider sees nothing at all
      await impersonateAuthenticated(db, outsiderId);
      expect((await db.query(`select id from public.groups where id = $1`, [groupId])).rowCount).toBe(
        0,
      );
      expect(
        (await db.query(`select user_id from public.group_members where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(0);
      expect(
        (await db.query(`select album_id from public.group_albums where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(0);
      expect(
        (await db.query(`select id from public.group_invites where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(0);
      expect(
        (await db.query(`select album_id from public.group_album_stats where group_id = $1`, [groupId]))
          .rowCount,
      ).toBe(0);
    });
  });

  it('allows anon only to call preview_invite returning strictly allowed fields', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'prev');

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Clube Preview') as id`)
      ).rows[0]!.id;

      const token = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      await impersonateAnon(db);

      const preview = await db.query(`select * from public.preview_invite($1)`, [token]);
      expect(preview.rowCount).toBe(1);
      expect(Object.keys(preview.rows[0] as Record<string, unknown>).sort()).toEqual([
        'already_member',
        'group_name',
        'invalid_reason',
        'inviter_avatar_color',
        'inviter_avatar_url',
        'inviter_display_name',
        'is_valid',
        'member_count',
      ]);
      expect(preview.rows[0]).toMatchObject({
        group_name: 'Clube Preview',
        member_count: 1,
        inviter_display_name: 'Teste prev',
        is_valid: true,
        invalid_reason: null,
        already_member: false,
      });

      // Anon cannot access any table, view, or mutation RPC
      const forbidden = [
        `select * from public.groups`,
        `select * from public.group_members`,
        `select * from public.group_invites`,
        `select * from public.group_albums`,
        `select * from public.group_album_stats`,
        `select public.create_group('Hack')`,
        `select * from public.accept_invite('${token}')`,
      ];

      for (const [idx, sql] of forbidden.entries()) {
        await db.query(`savepoint sp_anon_${idx}`);
        await expect(db.query(sql)).rejects.toThrow(/permission denied/i);
        await db.query(`rollback to savepoint sp_anon_${idx}`);
      }
    });
  });

  it('enforces accept_invite happy path, idempotency, expired, revoked, and max uses', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'inv_o');
      const u1 = await createThrowawayUser(db, 'inv_1');
      const u2 = await createThrowawayUser(db, 'inv_2');

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Convites') as id`)
      ).rows[0]!.id;

      // 1) max_uses = 1 -> exact counter & idempotency
      const oneUseToken = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by, max_uses)
           values ($1, $2, 1)
           returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      await impersonateAuthenticated(db, u1);
      const firstJoin = await db.query(`select * from public.accept_invite($1)`, [oneUseToken]);
      expect(firstJoin.rows[0]).toEqual({
        group_id: groupId,
        already_member: false,
        error_code: null,
      });

      // Calling accept_invite again as an existing member is idempotent and does not consume a use
      const repeatJoin = await db.query(`select * from public.accept_invite($1)`, [oneUseToken]);
      expect(repeatJoin.rows[0]).toEqual({
        group_id: groupId,
        already_member: true,
        error_code: null,
      });

      // Second user gets max_uses_reached
      await impersonateAuthenticated(db, u2);
      const secondJoin = await db.query(`select * from public.accept_invite($1)`, [oneUseToken]);
      expect(secondJoin.rows[0]).toEqual({
        group_id: null,
        already_member: false,
        error_code: 'max_uses_reached',
      });

      // Verify exact counter = 1 and rotation_order assigned
      await db.query('reset role');
      const usesCount = await db.query<{ uses: number }>(
        `select uses from public.group_invites where token = $1`,
        [oneUseToken],
      );
      expect(usesCount.rows[0]?.uses).toBe(1);

      const u1Rotation = await db.query<{ rotation_order: number }>(
        `select rotation_order from public.group_members where group_id = $1 and user_id = $2`,
        [groupId, u1],
      );
      expect(u1Rotation.rows[0]?.rotation_order).toBe(2);

      // 2) Revoked invite
      await impersonateAuthenticated(db, ownerId);
      const revokedRow = (
        await db.query<{ id: string; token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning id, token`,
          [groupId, ownerId],
        )
      ).rows[0]!;
      await db.query(`update public.group_invites set revoked_at = now() where id = $1`, [
        revokedRow.id,
      ]);

      await impersonateAuthenticated(db, u2);
      expect(
        (await db.query(`select * from public.accept_invite($1)`, [revokedRow.token])).rows[0],
      ).toEqual({
        group_id: null,
        already_member: false,
        error_code: 'revoked',
      });

      // 3) Expired invite
      await db.query('reset role');
      const expiredToken = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by, created_at, expires_at)
           values ($1, $2, now() - interval '2 days', now() - interval '1 hour')
           returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      await impersonateAuthenticated(db, u2);
      expect(
        (await db.query(`select * from public.accept_invite($1)`, [expiredToken])).rows[0],
      ).toEqual({
        group_id: null,
        already_member: false,
        error_code: 'expired',
      });
    });
  });

  it('enforces 20-member per group limit and 10-group per user limit', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'lim_o');
      const extraUser = await createThrowawayUser(db, 'lim_x');

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Limite 20') as id`)
      ).rows[0]!.id;

      const fullInviteToken = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by, max_uses)
           values ($1, $2, 50)
           returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      // Batch-create 19 throwaway auth users + memberships in two fast SQL statements (owner + 19 = 20)
      await db.query('reset role');
      const { rows: fillerRows } = await db.query<{ id: string }>(
        `insert into auth.users (
           instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
         )
         select
           '00000000-0000-0000-0000-000000000000',
           gen_random_uuid(),
           'authenticated',
           'authenticated',
           'm3-fill-' || gs || '-' || substr(gen_random_uuid()::text, 1, 8) || '@ladob.dev',
           '{"provider":"email","providers":["email"]}'::jsonb,
           jsonb_build_object('full_name', 'Filler ' || gs),
           now(),
           now()
         from generate_series(1, 19) as gs
         returning id`,
      );
      expect(fillerRows).toHaveLength(19);

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         select $1, uid, 'member', ord + 1
         from unnest($2::uuid[]) with ordinality as t(uid, ord)`,
        [groupId, fillerRows.map((r) => r.id)],
      );

      // 21st member via accept_invite must fail with group_full and NOT consume a use
      await impersonateAuthenticated(db, extraUser);
      expect(
        (await db.query(`select * from public.accept_invite($1)`, [fullInviteToken])).rows[0],
      ).toEqual({
        group_id: null,
        already_member: false,
        error_code: 'group_full',
      });

      await db.query('reset role');
      const fullInviteUses = await db.query<{ uses: number }>(
        `select uses from public.group_invites where token = $1`,
        [fullInviteToken],
      );
      expect(fullInviteUses.rows[0]?.uses).toBe(0);

      // User at 10 groups cannot create an 11th or accept an invite to an 11th
      const busyUser = await createThrowawayUser(db, 'busy');
      const otherOwner = await createThrowawayUser(db, 'other');

      await impersonateAuthenticated(db, otherOwner);
      const eleventhGroupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo 11') as id`)
      ).rows[0]!.id;
      const eleventhToken = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [eleventhGroupId, otherOwner],
        )
      ).rows[0]!.token;

      await impersonateAuthenticated(db, busyUser);
      await db.query(
        `select public.create_group('Meu Grupo ' || gs) from generate_series(1, 10) as gs`,
      );

      await db.query('savepoint sp_11th_create');
      await expect(db.query(`select public.create_group('Grupo 11')`)).rejects.toThrow(
        /user_group_limit_reached/i,
      );
      await db.query('rollback to savepoint sp_11th_create');

      expect(
        (await db.query(`select * from public.accept_invite($1)`, [eleventhToken])).rows[0],
      ).toEqual({
        group_id: null,
        already_member: false,
        error_code: 'user_group_limit_reached',
      });
    });
  });

  it('handles leave_group ownership succession and deletes group when last member leaves', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'lv_o');
      const olderMemberId = await createThrowawayUser(db, 'lv_old');
      const newerMemberId = await createThrowawayUser(db, 'lv_new');

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Sucessao') as id`)
      ).rows[0]!.id;

      await db.query('reset role');
      await db.query(
        `insert into public.group_members (group_id, user_id, role, joined_at, rotation_order)
         values
           ($1, $2, 'member', now() + interval '1 minute', 2),
           ($1, $3, 'admin', now() + interval '5 minutes', 3)`,
        [groupId, olderMemberId, newerMemberId],
      );

      // Owner leaves -> oldest remaining member (olderMemberId) becomes owner
      await impersonateAuthenticated(db, ownerId);
      const deletedAfterOwnerLeft = await db.query<{ deleted: boolean }>(
        `select public.leave_group($1) as deleted`,
        [groupId],
      );
      expect(deletedAfterOwnerLeft.rows[0]?.deleted).toBe(false);

      await db.query('reset role');
      const groupAfter = await db.query<{ owner_id: string }>(
        `select owner_id from public.groups where id = $1`,
        [groupId],
      );
      expect(groupAfter.rows[0]?.owner_id).toBe(olderMemberId);

      const newOwnerRole = await db.query<{ role: string }>(
        `select role from public.group_members where group_id = $1 and user_id = $2`,
        [groupId, olderMemberId],
      );
      expect(newOwnerRole.rows[0]?.role).toBe('owner');

      // Newer member leaves, then last member (olderMemberId) leaves -> group deleted
      await impersonateAuthenticated(db, newerMemberId);
      await db.query(`select public.leave_group($1)`, [groupId]);

      await impersonateAuthenticated(db, olderMemberId);
      const deletedAfterLastLeft = await db.query<{ deleted: boolean }>(
        `select public.leave_group($1) as deleted`,
        [groupId],
      );
      expect(deletedAfterLastLeft.rows[0]?.deleted).toBe(true);

      await db.query('reset role');
      const remainingGroup = await db.query(`select id from public.groups where id = $1`, [groupId]);
      expect(remainingGroup.rowCount).toBe(0);
    });
  });

  it('enforces remove_member, set_member_role, and transfer_ownership rules', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'rl_o');
      const admin1Id = await createThrowawayUser(db, 'rl_a1');
      const admin2Id = await createThrowawayUser(db, 'rl_a2');
      const memberId = await createThrowawayUser(db, 'rl_m');

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Papeis') as id`)
      ).rows[0]!.id;
      const token = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      for (const uid of [admin1Id, admin2Id, memberId]) {
        await impersonateAuthenticated(db, uid);
        await db.query(`select * from public.accept_invite($1)`, [token]);
      }

      // Owner promotes admin1 and admin2
      await impersonateAuthenticated(db, ownerId);
      await db.query(`select public.set_member_role($1, $2, 'admin')`, [groupId, admin1Id]);
      await db.query(`select public.set_member_role($1, $2, 'admin')`, [groupId, admin2Id]);

      // Admin1 cannot change roles, cannot transfer ownership, cannot remove owner or admin2
      await impersonateAuthenticated(db, admin1Id);
      await db.query('savepoint sp_admin_role');
      await expect(
        db.query(`select public.set_member_role($1, $2, 'admin')`, [groupId, memberId]),
      ).rejects.toThrow(/not_authorized/i);
      await db.query('rollback to savepoint sp_admin_role');

      await db.query('savepoint sp_admin_rm_owner');
      await expect(
        db.query(`select public.remove_member($1, $2)`, [groupId, ownerId]),
      ).rejects.toThrow(/cannot_remove_owner/i);
      await db.query('rollback to savepoint sp_admin_rm_owner');

      await db.query('savepoint sp_admin_rm_admin');
      await expect(
        db.query(`select public.remove_member($1, $2)`, [groupId, admin2Id]),
      ).rejects.toThrow(/not_authorized/i);
      await db.query('rollback to savepoint sp_admin_rm_admin');

      // Admin1 CAN remove regular member
      await db.query(`select public.remove_member($1, $2)`, [groupId, memberId]);
      const memberCheck = await db.query(
        `select user_id from public.group_members where group_id = $1 and user_id = $2`,
        [groupId, memberId],
      );
      expect(memberCheck.rowCount).toBe(0);

      // Owner transfers ownership to admin1; old owner becomes admin
      await impersonateAuthenticated(db, ownerId);
      await db.query(`select public.transfer_ownership($1, $2)`, [groupId, admin1Id]);

      const rolesAfter = await db.query<{ user_id: string; role: string }>(
        `select user_id, role from public.group_members where group_id = $1`,
        [groupId],
      );
      const roleMap = new Map(rolesAfter.rows.map((r) => [r.user_id, r.role]));
      expect(roleMap.get(admin1Id)).toBe('owner');
      expect(roleMap.get(ownerId)).toBe('admin');

      const ownerCheck = await db.query<{ owner_id: string }>(
        `select owner_id from public.groups where id = $1`,
        [groupId],
      );
      expect(ownerCheck.rows[0]?.owner_id).toBe(admin1Id);
    });
  });

  it('enforces group_albums add/remove permissions and review_visible_to in group_album_stats', async () => {
    await withRollback(client, async (db) => {
      const ownerId = await createThrowawayUser(db, 'ga_o');
      const memberA = await createThrowawayUser(db, 'ga_a');
      const memberB = await createThrowawayUser(db, 'ga_b');
      const album1 = await insertSyntheticAlbum(db);
      const album2 = await insertSyntheticAlbum(db);

      await impersonateAuthenticated(db, ownerId);
      const groupId = (
        await db.query<{ id: string }>(`select public.create_group('Grupo Discos') as id`)
      ).rows[0]!.id;
      const token = (
        await db.query<{ token: string }>(
          `insert into public.group_invites (group_id, created_by) values ($1, $2) returning token`,
          [groupId, ownerId],
        )
      ).rows[0]!.token;

      for (const uid of [memberA, memberB]) {
        await impersonateAuthenticated(db, uid);
        await db.query(`select * from public.accept_invite($1)`, [token]);
      }

      // Member A adds album1; Member B adds album2
      await impersonateAuthenticated(db, memberA);
      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by, note)
         values ($1, $2, $3, 'Nota A')`,
        [groupId, album1, memberA],
      );

      await impersonateAuthenticated(db, memberB);
      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by)
         values ($1, $2, $3)`,
        [groupId, album2, memberB],
      );

      // Member B cannot delete Member A's album (0 rows deleted)
      const unauthorizedDelete = await db.query(
        `delete from public.group_albums where group_id = $1 and album_id = $2`,
        [groupId, album1],
      );
      expect(unauthorizedDelete.rowCount).toBe(0);

      // Member B CAN delete their own album2
      const ownDelete = await db.query(
        `delete from public.group_albums where group_id = $1 and album_id = $2`,
        [groupId, album2],
      );
      expect(ownDelete.rowCount).toBe(1);

      // Add reviews by memberA (9.0) and memberB (5.0) on album1
      await db.query('reset role');
      await db.query(
        `insert into public.reviews (user_id, album_id, score)
         values ($1, $3, 9.0), ($2, $3, 5.0)`,
        [memberA, memberB, album1],
      );

      // Before blind-round hide: owner sees 2 of 3 rated, average = 7.00
      await impersonateAuthenticated(db, ownerId);
      const statsBefore = await db.query<{
        member_count: number;
        rated_count: number;
        average_score: string | null;
        viewer_score: string | null;
      }>(
        `select member_count, rated_count, average_score, viewer_score
         from public.group_album_stats
         where group_id = $1 and album_id = $2`,
        [groupId, album1],
      );
      expect(statsBefore.rows[0]?.member_count).toBe(3);
      expect(statsBefore.rows[0]?.rated_count).toBe(2);
      expect(Number(statsBefore.rows[0]?.average_score)).toBe(7);
      expect(statsBefore.rows[0]?.viewer_score).toBeNull();

      // Redefine review_visible_to inside the rolled-back transaction to hide memberB's reviews
      await db.query('reset role');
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
        as $$
          select author_id <> '${memberB}'::uuid;
        $$;
      `);

      // Now owner sees only 1 visible rating -> rated_count = 1 and average_score becomes null (< 2 ratings)
      await impersonateAuthenticated(db, ownerId);
      const statsAfter = await db.query<{
        rated_count: number;
        average_score: string | null;
      }>(
        `select rated_count, average_score
         from public.group_album_stats
         where group_id = $1 and album_id = $2`,
        [groupId, album1],
      );
      expect(statsAfter.rows[0]?.rated_count).toBe(1);
      expect(statsAfter.rows[0]?.average_score).toBeNull();

      // Owner can delete memberA's album1
      const ownerDelete = await db.query(
        `delete from public.group_albums where group_id = $1 and album_id = $2`,
        [groupId, album1],
      );
      expect(ownerDelete.rowCount).toBe(1);
    });
  });
});
