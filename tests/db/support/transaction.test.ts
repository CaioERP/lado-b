import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DB_URL } from './env';
import { withRollback } from './transaction';

function createFakeClient(log: string[]): Client {
  return {
    async query(sql: string) {
      log.push(sql);
      return { rows: [] };
    },
  } as unknown as Client;
}

describe('withRollback', () => {
  it('runs begin, the body and rollback in order', async () => {
    const log: string[] = [];
    const fake = createFakeClient(log);

    const result = await withRollback(fake, async () => {
      log.push('body');
      return 42;
    });

    expect(result).toBe(42);
    expect(log).toEqual(['begin', "set local statement_timeout = '20s'", 'body', 'rollback']);
  });

  it('rolls back and rethrows the original error when the body throws', async () => {
    const log: string[] = [];
    const fake = createFakeClient(log);

    await expect(
      withRollback(fake, async () => {
        log.push('body');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(log).toEqual(['begin', "set local statement_timeout = '20s'", 'body', 'rollback']);
  });

  it('rethrows the original error even if rollback fails after the body throws', async () => {
    const log: string[] = [];
    const fake = {
      async query(sql: string) {
        log.push(sql);
        if (sql === 'rollback') {
          throw new Error('rollback failed');
        }
        return { rows: [] };
      },
    } as unknown as Client;

    await expect(
      withRollback(fake, async () => {
        log.push('body');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(log).toEqual(['begin', "set local statement_timeout = '20s'", 'body', 'rollback']);
  });

  it('starts the next transaction on the same client only after the previous one rolled back', async () => {
    const log: string[] = [];
    const fake = createFakeClient(log);

    let releaseFirst!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const first = withRollback(fake, async () => {
      log.push('body1');
      await gate;
    });

    const second = withRollback(fake, async () => {
      log.push('body2');
    });

    // Give the microtask queue a chance to run before releasing the first body.
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(log).toEqual(['begin', "set local statement_timeout = '20s'", 'body1']);

    releaseFirst();
    await Promise.all([first, second]);

    expect(log).toEqual([
      'begin',
      "set local statement_timeout = '20s'",
      'body1',
      'rollback',
      'begin',
      "set local statement_timeout = '20s'",
      'body2',
      'rollback',
    ]);
  });

  it('does not serialize different clients', async () => {
    const logA: string[] = [];
    const logB: string[] = [];
    const fakeA = createFakeClient(logA);
    const fakeB = createFakeClient(logB);

    let releaseA!: () => void;
    const gateA = new Promise<void>((resolve) => {
      releaseA = resolve;
    });

    const first = withRollback(fakeA, async () => {
      logA.push('bodyA');
      await gateA;
    });

    await withRollback(fakeB, async () => {
      logB.push('bodyB');
    });

    expect(logB).toEqual(['begin', "set local statement_timeout = '20s'", 'bodyB', 'rollback']);
    expect(logA).toEqual(['begin', "set local statement_timeout = '20s'", 'bodyA']);

    releaseA();
    await first;
    expect(logA).toEqual(['begin', "set local statement_timeout = '20s'", 'bodyA', 'rollback']);
  });

  it('rethrows the rollback error when the body succeeded', async () => {
    const fake = {
      async query(sql: string) {
        if (sql === 'rollback') {
          throw new Error('rollback failed');
        }
        return { rows: [] };
      },
    } as unknown as Client;

    await expect(withRollback(fake, async () => 'ok')).rejects.toThrow('rollback failed');
  });
});

describe.skipIf(!DB_URL)('withRollback against Postgres', () => {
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

  it('rolls back the body writes', async () => {
    await client.query('create temp table rollback_probe (id int)');

    await withRollback(client, async (db) => {
      await db.query('insert into rollback_probe (id) values (1), (2)');
    });

    const { rows } = await client.query<{ count: string }>(
      'select count(*)::text as count from rollback_probe',
    );
    expect(rows[0]?.count).toBe('0');
  });

  it('applies a statement timeout only inside the transaction', async () => {
    const before = await client.query<{ statement_timeout: string }>('show statement_timeout');
    const previousTimeout = before.rows[0]?.statement_timeout;

    let insideTimeout: string | undefined;
    await withRollback(client, async (db) => {
      const inside = await db.query<{ statement_timeout: string }>('show statement_timeout');
      insideTimeout = inside.rows[0]?.statement_timeout;
    });

    const after = await client.query<{ statement_timeout: string }>('show statement_timeout');
    expect(insideTimeout).toBe('20s');
    expect(after.rows[0]?.statement_timeout).toBe(previousTimeout);
  });
});
