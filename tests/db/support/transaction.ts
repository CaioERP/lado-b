import type { Client } from 'pg';

/**
 * Serializes `withRollback` transactions per `pg.Client` instance.
 *
 * When a Vitest test times out while queries are still in flight, its async body
 * keeps running on the shared `Client`. Without per-client serialization, the next
 * test's `begin` lands inside the timed-out test's open transaction and the
 * timed-out test's `rollback` ends it early, leaving the following test running
 * in autocommit and leaking test rows into the dev database.
 */
const clientQueues = new WeakMap<Client, Promise<void>>();

export async function withRollback<T>(client: Client, fn: (db: Client) => Promise<T>): Promise<T> {
  const previous = clientQueues.get(client) ?? Promise.resolve();

  const current = previous.then(async () => {
    await client.query('begin');
    let hasBodyError = false;
    try {
      await client.query("set local statement_timeout = '20s'");
      return await fn(client);
    } catch (error) {
      hasBodyError = true;
      throw error;
    } finally {
      try {
        await client.query('rollback');
      } catch (rollbackError) {
        if (!hasBodyError) {
          throw rollbackError;
        }
      }
    }
  });

  clientQueues.set(
    client,
    current.then(
      () => undefined,
      () => undefined,
    ),
  );

  return current;
}
