import type { Client } from 'pg';
import { describe, expect, it } from 'vitest';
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
    expect(log).toEqual(['begin', 'body', 'rollback']);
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

    expect(log).toEqual(['begin', 'body', 'rollback']);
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

    expect(log).toEqual(['begin', 'body', 'rollback']);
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
    expect(log).toEqual(['begin', 'body1']);

    releaseFirst();
    await Promise.all([first, second]);

    expect(log).toEqual(['begin', 'body1', 'rollback', 'begin', 'body2', 'rollback']);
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

    expect(logB).toEqual(['begin', 'bodyB', 'rollback']);
    expect(logA).toEqual(['begin', 'bodyA']);

    releaseA();
    await first;
    expect(logA).toEqual(['begin', 'bodyA', 'rollback']);
  });
});
