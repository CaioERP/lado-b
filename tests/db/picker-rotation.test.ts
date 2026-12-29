import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compareRotationOrder, findNextPickerInRotation } from '../../src/lib/domain/round';
import { DB_URL } from './support/env';
import {
  createGroupWithMembers,
  createSyntheticAlbums,
  createThrowawayUser,
} from './support/factories';
import { impersonateAuthenticated, resetRole } from './support/session';
import { withRollback } from './support/transaction';

describe.skipIf(!DB_URL)('Picker rotation contract (SQL vs TypeScript)', () => {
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

  it('advances the picker the same way as findNextPickerInRotation, including ties', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, { prefix: 'pr', label: 'owner' });
      const tiedEarlier = await createThrowawayUser(db, { prefix: 'pr', label: 'tied' });
      const second = await createThrowawayUser(db, { prefix: 'pr', label: 'second' });
      const third = await createThrowawayUser(db, { prefix: 'pr', label: 'third' });
      const albums = await createSyntheticAlbums(db, { count: 4, prefix: 'Disco Rotacao' });

      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Rotacao Empate',
        ownerId: owner,
        memberIds: [tiedEarlier, second, third],
      });

      // Give `tiedEarlier` the same rotation_order (1) as `owner`, with an earlier joined_at
      // so the canonical tie-breaker (rotation_order asc, joined_at asc, user_id asc) places
      // `tiedEarlier` ahead of `owner`.
      //
      // Known SQL behavior this contract pins (and the TS mirror reproduces): after a picker,
      // _advance_group_rounds_locked takes the first member with rotation_order > the last
      // picker's rotation_order. So the second member of a tied pair (`owner`) never gets a
      // turn: the sequence is tiedEarlier, second, third, tiedEarlier.
      await db.query(
        `update public.group_members
            set rotation_order = case user_id
              when $2 then 1
              when $3 then 1
              when $4 then 2
              when $5 then 3
            end,
            joined_at = case user_id
              when $2 then '2026-01-03T00:00:00Z'::timestamptz
              when $3 then '2026-01-01T00:00:00Z'::timestamptz
              when $4 then '2026-01-02T00:00:00Z'::timestamptz
              when $5 then '2026-01-04T00:00:00Z'::timestamptz
            end
          where group_id = $1`,
        [groupId, owner, tiedEarlier, second, third],
      );

      // Deliberately query out of canonical order, then sort with compareRotationOrder.
      const { rows: rawMembers } = await db.query<{
        user_id: string;
        display_name: string;
        rotation_order: number;
        joined_at: string;
      }>(
        `select gm.user_id, p.display_name, gm.rotation_order, gm.joined_at::text as joined_at
           from public.group_members gm
           join public.profiles p on p.id = gm.user_id
          where gm.group_id = $1
          order by gm.user_id desc`,
        [groupId],
      );

      const sortedMembers = rawMembers
        .map((m) => ({
          userId: m.user_id,
          displayName: m.display_name,
          rotationOrder: m.rotation_order,
          joinedAt: m.joined_at,
        }))
        .sort(compareRotationOrder);

      expect(sortedMembers.map((m) => m.userId)).toEqual([tiedEarlier, owner, second, third]);

      await impersonateAuthenticated(db, owner);
      const { rows: startRows } = await db.query<{ id: string }>(
        `select public.start_rounds($1) as id`,
        [groupId],
      );
      await resetRole(db);

      let currentRoundId = startRows[0]!.id;

      // Advance through 4 consecutive rounds (more than a full cycle).
      for (let i = 0; i < albums.length; i += 1) {
        const { rows: roundRows } = await db.query<{
          number: number;
          picker_id: string | null;
          picker_rotation_order: number | null;
        }>(
          `select number, picker_id, picker_rotation_order
             from public.rounds
            where id = $1`,
          [currentRoundId],
        );
        const currentRound = roundRows[0]!;
        expect(currentRound.picker_id).toBeTruthy();

        if (i === 0) {
          expect(currentRound.picker_id).toBe(sortedMembers[0]!.userId);
        }

        await impersonateAuthenticated(db, currentRound.picker_id!);
        await db.query(`select * from public.pick_round_album($1, $2)`, [
          currentRoundId,
          albums[i]!,
        ]);
        await resetRole(db);

        // `now()` is frozen inside the transaction, so shift `opens_at` into the past
        // before calling `close_round_early`, which checks `v_now > opens_at`.
        await db.query(
          `update public.rounds set opens_at = now() - interval '1 hour' where id = $1`,
          [currentRoundId],
        );

        await impersonateAuthenticated(db, currentRound.picker_id!);
        await db.query(`select public.close_round_early($1)`, [currentRoundId]);
        await resetRole(db);

        const { rows: nextRows } = await db.query<{
          id: string;
          picker_id: string | null;
        }>(
          `select id, picker_id
             from public.rounds
            where group_id = $1 and number = $2`,
          [groupId, currentRound.number + 1],
        );
        expect(nextRows).toHaveLength(1);
        const nextRound = nextRows[0]!;

        const predicted = findNextPickerInRotation(
          sortedMembers,
          currentRound.picker_id,
          currentRound.picker_rotation_order,
        );
        expect(nextRound.picker_id).toBe(predicted?.userId ?? null);

        currentRoundId = nextRound.id;
      }
    });
  });

  it('breaks a rotation_order and joined_at tie by user_id, like the TS comparator', async () => {
    await withRollback(client, async (db) => {
      const owner = await createThrowawayUser(db, { prefix: 'pr', label: 'uowner' });
      const member = await createThrowawayUser(db, { prefix: 'pr', label: 'umember' });

      const groupId = await createGroupWithMembers(db, {
        name: 'Grupo Rotacao Empate Id',
        ownerId: owner,
        memberIds: [member],
      });

      await db.query(
        `update public.group_members
            set rotation_order = 1, joined_at = '2026-01-01T00:00:00Z'::timestamptz
          where group_id = $1`,
        [groupId],
      );

      const { rows: rawMembers } = await db.query<{
        user_id: string;
        rotation_order: number;
        joined_at: string;
      }>(
        `select user_id, rotation_order, joined_at::text as joined_at
           from public.group_members
          where group_id = $1`,
        [groupId],
      );
      const sortedMembers = rawMembers
        .map((m) => ({
          userId: m.user_id,
          rotationOrder: m.rotation_order,
          joinedAt: m.joined_at,
        }))
        .sort(compareRotationOrder);
      const lowestUserId = [owner, member].sort()[0];
      expect(sortedMembers[0]!.userId).toBe(lowestUserId);

      await impersonateAuthenticated(db, owner);
      const { rows: startRows } = await db.query<{ id: string }>(
        `select public.start_rounds($1) as id`,
        [groupId],
      );
      await resetRole(db);

      const { rows: roundRows } = await db.query<{ picker_id: string | null }>(
        `select picker_id from public.rounds where id = $1`,
        [startRows[0]!.id],
      );
      expect(roundRows[0]!.picker_id).toBe(lowestUserId);
    });
  });
});
