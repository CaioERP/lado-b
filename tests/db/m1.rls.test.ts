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
    '[db tests] Skipping M1 RLS tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

describe.skipIf(!DB_URL)('M1 follows, profile constraints, search, and avatars storage RLS', () => {
  let client: Client;
  let ninaId: string;
  let rafaId: string;
  let leoId: string;

  beforeAll(async () => {
    client = new Client({ connectionString: DB_URL });
    await client.connect();

    const { rows } = await client.query<{ id: string; email: string }>(
      `select id, email from auth.users where email in ($1, $2, $3)`,
      ['nina@ladob.dev', 'rafa@ladob.dev', 'leo@ladob.dev'],
    );

    const byEmail = new Map(rows.map((row) => [row.email.toLowerCase(), row.id]));
    const foundNina = byEmail.get('nina@ladob.dev');
    const foundRafa = byEmail.get('rafa@ladob.dev');
    const foundLeo = byEmail.get('leo@ladob.dev');

    if (!foundNina || !foundRafa || !foundLeo) {
      throw new Error(
        'Seed users nina@ladob.dev, rafa@ladob.dev, and leo@ladob.dev must exist before running M1 RLS tests.',
      );
    }

    ninaId = foundNina;
    rafaId = foundRafa;
    leoId = foundLeo;
  });

  afterAll(async () => {
    if (client) {
      await client.end();
    }
  });

  it('allows an authenticated user to follow and unfollow another user and updates profile_follow_counts', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      // Ensure clean starting state inside the rolled-back transaction
      await db.query(`delete from public.follows where follower_id = $1 and followee_id = $2`, [
        ninaId,
        rafaId,
      ]);

      const beforeCounts = await db.query<{ followers_count: number; following_count: number }>(
        `select followers_count, following_count from public.profile_follow_counts where profile_id = $1`,
        [rafaId],
      );
      const initialFollowers = beforeCounts.rows[0]?.followers_count ?? 0;

      const insertRes = await db.query(
        `insert into public.follows (follower_id, followee_id) values ($1, $2) returning follower_id, followee_id`,
        [ninaId, rafaId],
      );
      expect(insertRes.rowCount).toBe(1);

      const afterFollowCounts = await db.query<{ followers_count: number }>(
        `select followers_count from public.profile_follow_counts where profile_id = $1`,
        [rafaId],
      );
      expect(afterFollowCounts.rows[0]?.followers_count).toBe(initialFollowers + 1);

      // Duplicate follow is rejected by primary key
      await db.query('savepoint sp_dup');
      await expect(
        db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
          ninaId,
          rafaId,
        ]),
      ).rejects.toThrow(/duplicate key|follows_pkey/i);
      await db.query('rollback to savepoint sp_dup');

      // Unfollow succeeds
      const deleteRes = await db.query(
        `delete from public.follows where follower_id = $1 and followee_id = $2`,
        [ninaId, rafaId],
      );
      expect(deleteRes.rowCount).toBe(1);

      const afterUnfollowCounts = await db.query<{ followers_count: number }>(
        `select followers_count from public.profile_follow_counts where profile_id = $1`,
        [rafaId],
      );
      expect(afterUnfollowCounts.rows[0]?.followers_count).toBe(initialFollowers);
    });
  });

  it('prevents inserting a follow as someone else, self-following, updating follows, or deleting others follows', async () => {
    await withRollback(client, async (db) => {
      // Seed a follow from Rafa -> Leo before switching role
      await db.query(
        `insert into public.follows (follower_id, followee_id) values ($1, $2) on conflict do nothing`,
        [rafaId, leoId],
      );

      await impersonateAuthenticated(db, ninaId);

      // Cannot insert as Rafa
      await db.query('savepoint sp_impersonate_insert');
      await expect(
        db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
          rafaId,
          ninaId,
        ]),
      ).rejects.toThrow(/row-level security/i);
      await db.query('rollback to savepoint sp_impersonate_insert');

      // Cannot self-follow
      await db.query('savepoint sp_self_follow');
      await expect(
        db.query(`insert into public.follows (follower_id, followee_id) values ($1, $1)`, [ninaId]),
      ).rejects.toThrow(/follows_no_self_follow_check/i);
      await db.query('rollback to savepoint sp_self_follow');

      // Cannot update follows
      await db.query('savepoint sp_update_follows');
      await expect(
        db.query(`update public.follows set followee_id = $1 where follower_id = $2`, [
          leoId,
          rafaId,
        ]),
      ).rejects.toThrow(/permission denied/i);
      await db.query('rollback to savepoint sp_update_follows');

      // Cannot delete another user's follow (0 rows affected by RLS)
      const deleteOther = await db.query(
        `delete from public.follows where follower_id = $1 and followee_id = $2`,
        [rafaId, leoId],
      );
      expect(deleteOther.rowCount).toBe(0);
    });
  });

  it('denies anon from search_profiles and mutating follows while allowing read-only public follows', async () => {
    await withRollback(client, async (db) => {
      await db.query('set local role anon');

      await db.query('savepoint sp_anon_follows_write');
      await expect(
        db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
          ninaId,
          rafaId,
        ]),
      ).rejects.toThrow(/permission denied/i);
      await db.query('rollback to savepoint sp_anon_follows_write');

      const countsRes = await db.query<{ followers_count: number }>(
        `select followers_count from public.profile_follow_counts where profile_id = $1`,
        [rafaId],
      );
      expect(countsRes.rows).toHaveLength(1);

      await db.query('savepoint sp_anon_search');
      await expect(db.query(`select * from public.search_profiles('rafa', 20)`)).rejects.toThrow(
        /permission denied/i,
      );
      await db.query('rollback to savepoint sp_anon_search');
    });
  });

  it('rejects reserved usernames and invalid display names in the database', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      for (const reserved of ['admin', 'login', 'privacidade', 'buscar', 'ladob', 'null']) {
        await db.query('savepoint sp_reserved');
        await expect(
          db.query(`update public.profiles set username = $1 where id = $2`, [reserved, ninaId]),
        ).rejects.toThrow(/profiles_username_not_reserved_check/i);
        await db.query('rollback to savepoint sp_reserved');
      }

      // Empty/whitespace display_name rejected
      for (const badName of ['', '   ', 'a'.repeat(51)]) {
        await db.query('savepoint sp_display_name');
        await expect(
          db.query(`update public.profiles set display_name = $1 where id = $2`, [badName, ninaId]),
        ).rejects.toThrow(/profiles_display_name_length_check/i);
        await db.query('rollback to savepoint sp_display_name');
      }

      // Valid 50-char display_name accepted
      const validName = 'N'.repeat(50);
      const validRes = await db.query<{ display_name: string }>(
        `update public.profiles set display_name = $1 where id = $2 returning display_name`,
        [validName, ninaId],
      );
      expect(validRes.rowCount).toBe(1);
      expect(validRes.rows[0]?.display_name).toBe(validName);
    });
  });

  it('searches profiles accent-insensitively, escapes % and _, and excludes caller', async () => {
    await withRollback(client, async (db) => {
      await impersonateAuthenticated(db, ninaId);

      // Searching "leo" matches "Léo"
      const leoRes = await db.query<{ username: string }>(
        `select username from public.search_profiles('leo', 20)`,
      );
      expect(leoRes.rows.map((r) => r.username)).toContain('leo');

      // Searching own username "nina" does not return self
      const selfRes = await db.query<{ id: string }>(
        `select id from public.search_profiles('nina', 20)`,
      );
      expect(selfRes.rows.map((r) => r.id)).not.toContain(ninaId);

      // Escaping % and _ prevents wildcard matches
      const wildcardPercent = await db.query<{ id: string }>(
        `select id from public.search_profiles('%', 20)`,
      );
      expect(wildcardPercent.rows).toHaveLength(0);

      const wildcardUnderscore = await db.query<{ id: string }>(
        `select id from public.search_profiles('____', 20)`,
      );
      expect(wildcardUnderscore.rows).toHaveLength(0);
    });
  });

  it('configures avatars storage bucket and enforces per-user prefix RLS on storage.objects', async () => {
    await withRollback(client, async (db) => {
      const bucketRes = await db.query<{
        id: string;
        public: boolean;
        file_size_limit: string | number;
        allowed_mime_types: string[];
      }>(
        `select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'`,
      );

      expect(bucketRes.rows).toHaveLength(1);
      expect(bucketRes.rows[0]?.public).toBe(true);
      // 2 MB desde o rework do Perfil (foto do banner); o avatar continua comprimido no navegador.
      expect(Number(bucketRes.rows[0]?.file_size_limit)).toBe(2097152);
      expect(bucketRes.rows[0]?.allowed_mime_types).toContain('image/webp');

      await impersonateAuthenticated(db, ninaId);

      const ownPath = `${ninaId}/test-${crypto.randomUUID()}.webp`;
      const insertOwn = await db.query<{ name: string }>(
        `insert into storage.objects (bucket_id, name, owner, metadata)
         values ('avatars', $1, $2, '{"mimetype":"image/webp"}'::jsonb)
         returning name`,
        [ownPath, ninaId],
      );
      expect(insertOwn.rowCount).toBe(1);
      expect(insertOwn.rows[0]?.name).toBe(ownPath);

      const updateOwn = await db.query<{ metadata: { mimetype?: string } }>(
        `update storage.objects
         set metadata = '{"mimetype":"image/webp","size":1234}'::jsonb
         where bucket_id = 'avatars' and name = $1
         returning metadata`,
        [ownPath],
      );
      expect(updateOwn.rowCount).toBe(1);

      // Inserting under another user's prefix fails RLS
      const otherPath = `${rafaId}/intrusion-${crypto.randomUUID()}.webp`;
      await db.query('savepoint sp_storage_other');
      await expect(
        db.query(
          `insert into storage.objects (bucket_id, name, owner, metadata)
           values ('avatars', $1, $2, '{"mimetype":"image/webp"}'::jsonb)`,
          [otherPath, ninaId],
        ),
      ).rejects.toThrow(/row-level security/i);
      await db.query('rollback to savepoint sp_storage_other');

      // Verify delete policy is registered for authenticated users on storage.objects
      const policyRes = await db.query<{ policyname: string }>(
        `select policyname from pg_policies
         where schemaname = 'storage' and tablename = 'objects' and cmd = 'DELETE'
           and policyname = 'Users can delete own avatars'`,
      );
      expect(policyRes.rows).toHaveLength(1);

      // Listing is limited to the owner: Nina sees her object, Rafa and anon don't.
      const countVisible = async () => {
        const res = await db.query<{ n: number }>(
          `select count(*)::int as n from storage.objects where bucket_id = 'avatars' and name = $1`,
          [ownPath],
        );
        return res.rows[0]?.n;
      };
      expect(await countVisible()).toBe(1);

      await impersonateAuthenticated(db, rafaId);
      expect(await countVisible()).toBe(0);

      await db.query(`select set_config('request.jwt.claims', '', true)`);
      await db.query('set local role anon');
      expect(await countVisible()).toBe(0);
    });
  });
});
