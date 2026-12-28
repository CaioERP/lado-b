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
  await client.query(`select set_config('request.jwt.claims', '{}', true)`);
}

async function resetRole(client: Client): Promise<void> {
  await client.query('reset role');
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

async function createThrowawayAlbumWithTrack(
  db: Client,
  title: string,
): Promise<{ albumId: string; trackId: string }> {
  const deezerId = 8_000_000_000 + Math.floor(Math.random() * 900_000_000);
  const albumRes = await db.query<{ id: string }>(
    `insert into public.albums (deezer_id, title, artist, year, track_count)
     values ($1, $2, 'Artista Teste', 2024, 1)
     returning id`,
    [deezerId, title],
  );
  const albumId = albumRes.rows[0]!.id;

  const trackRes = await db.query<{ id: string }>(
    `insert into public.tracks (album_id, disc_number, position, title, duration_s)
     values ($1, 1, 1, 'Faixa 1', 180)
     returning id`,
    [albumId],
  );

  return { albumId, trackId: trackRes.rows[0]!.id };
}

type RoundSetup = 'none' | 'open_g1' | 'open_g2' | 'past_g1' | 'closed_early_g1';
type ImpersonationMode = 'R' | 'A' | 'O' | 'anon' | 'none';
type PassedReader = 'self' | 'O' | 'null';

interface TruthTableCase {
  id: number;
  label: string;
  round: RoundSetup;
  readerRatedX?: boolean;
  authorPublic?: boolean;
  targetAlbum?: 'X' | 'Y';
  authorReviewedY?: boolean;
  impersonate: ImpersonationMode;
  passedReader: PassedReader;
  expectedRv: boolean | null;
  expectedInt: boolean | null;
  expectedTrv: boolean | null;
}

const TRUTH_TABLE: TruthTableCase[] = [
  {
    id: 1,
    label: 'sem rodada -> R (não avaliou)',
    round: 'none',
    impersonate: 'R',
    passedReader: 'self',
    expectedRv: true,
    expectedInt: true,
    expectedTrv: true,
  },
  {
    id: 2,
    label: 'rodada aberta de X em G1 -> R (não avaliou)',
    round: 'open_g1',
    impersonate: 'R',
    passedReader: 'self',
    expectedRv: false,
    expectedInt: false,
    expectedTrv: false,
  },
  {
    id: 3,
    label: 'rodada aberta de X em G1, R avaliou X -> R',
    round: 'open_g1',
    readerRatedX: true,
    impersonate: 'R',
    passedReader: 'self',
    expectedRv: true,
    expectedInt: true,
    expectedTrv: true,
  },
  {
    id: 4,
    label: 'rodada aberta de X em G1 -> A (o autor)',
    round: 'open_g1',
    impersonate: 'A',
    passedReader: 'self',
    expectedRv: true,
    expectedInt: true,
    expectedTrv: true,
  },
  {
    id: 5,
    label: 'rodada aberta de X só em G2 -> R (não avaliou)',
    round: 'open_g2',
    impersonate: 'R',
    passedReader: 'self',
    expectedRv: true,
    expectedInt: true,
    expectedTrv: true,
  },
  {
    id: 6,
    label: 'rodada aberta de X só em G2 -> O (não avaliou)',
    round: 'open_g2',
    impersonate: 'O',
    passedReader: 'self',
    expectedRv: false,
    expectedInt: false,
    expectedTrv: false,
  },
  {
    id: 7,
    label: 'rodada de X em G1 com closes_at no passado -> R',
    round: 'past_g1',
    impersonate: 'R',
    passedReader: 'self',
    expectedRv: true,
    expectedInt: true,
    expectedTrv: true,
  },
  {
    id: 8,
    label: 'rodada encerrada antes (closed_early_by + closes_at no passado) -> R',
    round: 'closed_early_g1',
    impersonate: 'R',
    passedReader: 'self',
    expectedRv: true,
    expectedInt: true,
    expectedTrv: true,
  },
  {
    id: 9,
    label: 'rodada aberta em G1, perfil público -> anônimo',
    round: 'open_g1',
    impersonate: 'anon',
    passedReader: 'null',
    expectedRv: false,
    expectedInt: null,
    expectedTrv: false,
  },
  {
    id: 10,
    label: 'sem rodada, perfil público -> anônimo',
    round: 'none',
    impersonate: 'anon',
    passedReader: 'null',
    expectedRv: true,
    expectedInt: null,
    expectedTrv: true,
  },
  {
    id: 11,
    label: 'sem rodada, perfil privado (is_public = false) -> anônimo',
    round: 'none',
    authorPublic: false,
    impersonate: 'anon',
    passedReader: 'null',
    expectedRv: false,
    expectedInt: null,
    expectedTrv: false,
  },
  {
    id: 12,
    label: 'sem rodada, perfil público, disco Y não avaliado por A -> anônimo',
    round: 'none',
    targetAlbum: 'Y',
    impersonate: 'anon',
    passedReader: 'null',
    expectedRv: false,
    expectedInt: null,
    expectedTrv: false,
  },
  {
    id: 13,
    label: 'sem rodada, perfil público, A tem resenha de Y sem nota de faixa -> anônimo',
    round: 'none',
    targetAlbum: 'Y',
    authorReviewedY: true,
    impersonate: 'anon',
    passedReader: 'null',
    expectedRv: true,
    expectedInt: null,
    expectedTrv: false,
  },
  {
    id: 14,
    label: 'sem rodada; R chama rv/trv passando o id de O -> false (anti-probing)',
    round: 'none',
    impersonate: 'R',
    passedReader: 'O',
    expectedRv: false,
    expectedInt: null,
    expectedTrv: false,
  },
  {
    id: 15,
    label: '_is_review_visible_to_internal com leitor nulo -> false',
    round: 'none',
    impersonate: 'none',
    passedReader: 'null',
    expectedRv: null,
    expectedInt: false,
    expectedTrv: null,
  },
];

describe.skipIf(!DB_URL)('Blind visibility truth table', () => {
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

  it.each(TRUTH_TABLE)('#$id: $label', async (tc) => {
    await withRollback(client, async (db) => {
      const author = await createThrowawayUser(db, 'bv_a');
      const reader = await createThrowawayUser(db, 'bv_r');
      const outsider = await createThrowawayUser(db, 'bv_o');

      if (tc.authorPublic === false) {
        await db.query(`update public.profiles set is_public = false where id = $1`, [author]);
      }

      const g1Res = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('G1 Blind Truth', $1, true) returning id`,
        [author],
      );
      const g1 = g1Res.rows[0]!.id;

      const g2Res = await db.query<{ id: string }>(
        `insert into public.groups (name, owner_id, rounds_enabled)
         values ('G2 Blind Truth', $1, true) returning id`,
        [author],
      );
      const g2 = g2Res.rows[0]!.id;

      await db.query(
        `insert into public.group_members (group_id, user_id, role, rotation_order)
         values ($1, $2, 'owner', 1), ($1, $3, 'member', 2),
                ($4, $2, 'owner', 1), ($4, $5, 'member', 2)`,
        [g1, author, reader, g2, outsider],
      );

      const albumX = await createThrowawayAlbumWithTrack(db, 'Disco X');
      const albumY =
        tc.targetAlbum === 'Y' ? await createThrowawayAlbumWithTrack(db, 'Disco Y') : null;

      await db.query(`insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.5)`, [
        author,
        albumX.albumId,
      ]);
      await db.query(
        `insert into public.track_ratings (user_id, track_id, album_id, score)
         values ($1, $2, $3, 9.0)`,
        [author, albumX.trackId, albumX.albumId],
      );

      if (tc.readerRatedX) {
        await db.query(
          `insert into public.reviews (user_id, album_id, score) values ($1, $2, 7.5)`,
          [reader, albumX.albumId],
        );
      }

      if (tc.authorReviewedY && albumY) {
        await db.query(
          `insert into public.reviews (user_id, album_id, score) values ($1, $2, 8.0)`,
          [author, albumY.albumId],
        );
      }

      if (tc.round === 'open_g1') {
        await db.query(
          `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
           values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '1 hour', now() + interval '5 days')`,
          [g1, albumX.albumId, author],
        );
      } else if (tc.round === 'open_g2') {
        await db.query(
          `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
           values ($1, 1, $2, $3, 1, now() - interval '1 day', now() - interval '1 hour', now() + interval '5 days')`,
          [g2, albumX.albumId, author],
        );
      } else if (tc.round === 'past_g1') {
        await db.query(
          `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at)
           values ($1, 1, $2, $3, 1, now() - interval '8 days', now() - interval '7 days', now() - interval '1 hour')`,
          [g1, albumX.albumId, author],
        );
      } else if (tc.round === 'closed_early_g1') {
        await db.query(
          `insert into public.rounds (group_id, number, album_id, picker_id, picker_rotation_order, picker_deadline, opens_at, closes_at, closed_early_by)
           values ($1, 1, $2, $3, 1, now() - interval '3 days', now() - interval '2 days', now() - interval '1 minute', $3)`,
          [g1, albumX.albumId, author],
        );
      }

      const targetAlbumId = tc.targetAlbum === 'Y' ? albumY!.albumId : albumX.albumId;
      const actorId =
        tc.impersonate === 'R'
          ? reader
          : tc.impersonate === 'A'
            ? author
            : tc.impersonate === 'O'
              ? outsider
              : null;
      const passedReaderId =
        tc.passedReader === 'self' ? actorId : tc.passedReader === 'O' ? outsider : null;

      if (tc.expectedInt !== null) {
        const intRes = await db.query<{ visible: boolean }>(
          `select public._is_review_visible_to_internal($1, $2, $3) as visible`,
          [author, targetAlbumId, passedReaderId],
        );
        expect(intRes.rows[0]?.visible).toBe(tc.expectedInt);
      }

      if (tc.expectedRv !== null || tc.expectedTrv !== null) {
        if (tc.impersonate === 'anon') {
          await impersonateAnon(db);
        } else if (actorId !== null) {
          await impersonateAuthenticated(db, actorId);
        }

        const visRes = await db.query<{ rv: boolean; trv: boolean }>(
          `select
             public.review_visible_to($1, $2, $3) as rv,
             public.track_rating_visible_to($1, $2, $3) as trv`,
          [author, targetAlbumId, passedReaderId],
        );
        await resetRole(db);

        if (tc.expectedRv !== null) {
          expect(visRes.rows[0]?.rv).toBe(tc.expectedRv);
        }
        if (tc.expectedTrv !== null) {
          expect(visRes.rows[0]?.trv).toBe(tc.expectedTrv);
        }
      }
    });
  });
});
