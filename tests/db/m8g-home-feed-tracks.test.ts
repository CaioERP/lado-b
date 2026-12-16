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
    '[db tests] Skipping M8g home_feed tracks tests: SUPABASE_DB_URL is not set in the environment or .env.local.',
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

async function createThrowawayUser(db: Client, label: string): Promise<string> {
  const id = crypto.randomUUID();
  const suffix = id.slice(0, 8);
  const email = `m8g-hf-${label}-${suffix}@ladob.dev`;
  const username = `hf_${label}_${suffix}`.slice(0, 20);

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

async function createAlbumWithTracks(
  db: Client,
  title: string,
  trackCount: number,
): Promise<{ albumId: string; trackIds: string[] }> {
  const deezerId = Math.floor(1_900_000_000 + Math.random() * 90_000_000);
  const { rows: albumRows } = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, original_year, track_count)
     values ($1, $2, 'Artista Feed', 2020, 1972, $3)
     returning id`,
    [deezerId, title, trackCount],
  );
  const albumId = albumRows[0]!.id;

  const trackIds: string[] = [];
  for (let i = 0; i < trackCount; i += 1) {
    const { rows: trackRows } = await db.query<{ id: string }>(
      `insert into public.tracks (album_id, disc_number, position, title, duration_s)
       values ($1, 1, $2, $3, 200)
       returning id`,
      [albumId, i + 1, `${title} - Faixa ${i + 1}`],
    );
    trackIds.push(trackRows[0]!.id);
  }

  return { albumId, trackIds };
}

async function createGroupWithMembers(
  db: Client,
  name: string,
  ownerId: string,
  otherMemberIds: string[],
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

  for (let i = 0; i < otherMemberIds.length; i += 1) {
    await db.query(
      `insert into public.group_members (group_id, user_id, role, rotation_order)
       values ($1, $2, 'member', $3)`,
      [groupId, otherMemberIds[i]!, i + 2],
    );
  }

  return groupId;
}

describe.skipIf(!DB_URL)('M8g home_feed grouped track ratings, pagination, and blind rule', () => {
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

  it('12 ratings of one album the same day produce one tracks row with track_count 12 and highest-score top track', async () => {
    await withRollback(client, async (db) => {
      const viewer = await createThrowawayUser(db, 'viewer12');
      const author = await createThrowawayUser(db, 'author12');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco 12 Faixas', 12);

      // Viewer follows author so author's activity appears in 'tudo' and 'seguindo'.
      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        viewer,
        author,
      ]);

      const baseTime = '2026-12-15T15:00:00.000Z';
      for (let i = 0; i < 12; i += 1) {
        // Track 4 (index 3) and Track 8 (index 7) both get 9.5 -> earliest position (Track 4) wins tie.
        const score = i === 3 || i === 7 ? 9.5 : 7.0;
        await db.query(
          `insert into public.track_ratings (user_id, track_id, album_id, score, created_at)
           values ($1, $2, $3, $4, $5::timestamptz + ($6 || ' minutes')::interval)`,
          [author, trackIds[i]!, albumId, score, baseTime, i],
        );
      }

      await impersonateAuthenticated(db, viewer);
      const { rows } = await db.query<{
        kind: string;
        album_id: string;
        track_count: number;
        top_track_title: string;
        top_track_score: string;
      }>(
        `select kind, album_id, track_count, top_track_title, top_track_score
         from public.home_feed('tudo', 30, null, null)
         where album_id = $1`,
        [albumId],
      );

      expect(rows).toHaveLength(1);
      expect(rows[0]!.kind).toBe('tracks');
      expect(rows[0]!.track_count).toBe(12);
      expect(rows[0]!.top_track_title).toBe('Disco 12 Faixas - Faixa 4');
      expect(Number(rows[0]!.top_track_score)).toBe(9.5);
    });
  });

  it('paging with page_limit 2 over interleaved reviews and track groups at equal timestamps returns every id exactly once', async () => {
    await withRollback(client, async (db) => {
      const viewer = await createThrowawayUser(db, 'pager_v');
      const author = await createThrowawayUser(db, 'pager_a');
      const albums = [
        await createAlbumWithTracks(db, 'Disco P1', 2),
        await createAlbumWithTracks(db, 'Disco P2', 2),
        await createAlbumWithTracks(db, 'Disco P3', 2),
      ];

      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        viewer,
        author,
      ]);

      // Insert 3 reviews + 3 track groups all at the EXACT same created_at timestamp (6 items total).
      const sameTs = '2026-12-15T18:00:00.000Z';
      for (const alb of albums) {
        await db.query(
          `insert into public.reviews (user_id, album_id, score, created_at)
           values ($1, $2, 8.5, $3::timestamptz)`,
          [author, alb.albumId, sameTs],
        );
        await db.query(
          `insert into public.track_ratings (user_id, track_id, album_id, score, created_at)
           values ($1, $2, $3, 9.0, $4::timestamptz)`,
          [author, alb.trackIds[0]!, alb.albumId, sameTs],
        );
      }

      await impersonateAuthenticated(db, viewer);

      const seenIds: string[] = [];
      let cursorCreatedAt: string | null = null;
      let cursorId: string | null = null;

      type FeedPageRow = { review_id: string; created_at: Date; kind: string };
      for (let page = 0; page < 10; page += 1) {
        const res: { rows: FeedPageRow[] } = await db.query<FeedPageRow>(
          `select review_id, created_at, kind
           from public.home_feed('seguindo', 2, $1::timestamptz, $2::uuid)`,
          [cursorCreatedAt, cursorId],
        );
        const rows: FeedPageRow[] = res.rows;

        if (rows.length === 0) {
          break;
        }

        for (const row of rows) {
          seenIds.push(row.review_id);
        }

        const last: FeedPageRow = rows[rows.length - 1]!;
        cursorCreatedAt = last.created_at.toISOString();
        cursorId = last.review_id;

        if (rows.length < 2) {
          break;
        }
      }

      expect(seenIds).toHaveLength(6);
      expect(new Set(seenIds).size).toBe(6);
    });
  });

  it('hides track group on an open-round album from a non-rated group member across all tabs and reveals after rating', async () => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'blind_hf_a');
      const reader = await createThrowawayUser(db, 'blind_hf_r');
      const { albumId, trackIds } = await createAlbumWithTracks(db, 'Disco Rodada Feed', 2);
      const groupId = await createGroupWithMembers(db, 'Grupo Feed Cego', author, [reader]);

      // Reader follows author AND shares the group with album in group_albums + open round.
      await db.query(`insert into public.follows (follower_id, followee_id) values ($1, $2)`, [
        reader,
        author,
      ]);
      await db.query(
        `insert into public.group_albums (group_id, album_id, added_by) values ($1, $2, $3)`,
        [groupId, albumId, author],
      );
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
        [groupId, albumId, author],
      );

      // Author rates a track on the open-round album (no album review required).
      await impersonateAuthenticated(db, author);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.5)`,
        [author, trackIds[0]!, albumId],
      );

      // Reader has NOT reviewed the album -> hidden on ALL tabs (tudo, grupos, seguindo).
      await resetRole(db);
      await impersonateAuthenticated(db, reader);

      for (const tab of ['tudo', 'grupos', 'seguindo'] as const) {
        const { rows } = await db.query(
          `select review_id from public.home_feed($1, 30, null, null) where album_id = $2`,
          [tab, albumId],
        );
        expect(rows, `tab=${tab} should hide open-round tracks`).toHaveLength(0);
      }

      // Reader publishes an album review -> now sees author's track group on all tabs.
      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.0)`, [
        reader,
        albumId,
      ]);

      for (const tab of ['tudo', 'grupos', 'seguindo'] as const) {
        const { rows } = await db.query<{ kind: string; track_count: number }>(
          `select kind, track_count from public.home_feed($1, 30, null, null) where album_id = $2`,
          [tab, albumId],
        );
        expect(rows, `tab=${tab} should show tracks after review`).toHaveLength(1);
        expect(rows[0]!.kind).toBe('tracks');
        expect(rows[0]!.track_count).toBe(1);
      }
    });
  });
});
