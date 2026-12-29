import type { Client } from 'pg';
import { expect } from 'vitest';

/** Sets the Postgres session role and JWT claims to act as an authenticated Supabase user inside the current transaction. */
export async function impersonateAuthenticated(db: Client, userId: string): Promise<void> {
  const claims = JSON.stringify({ sub: userId, role: 'authenticated' });
  await db.query('set local role authenticated');
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
}

/** Sets the Postgres session role and JWT claims to act as an anonymous Supabase visitor inside the current transaction. */
export async function impersonateAnon(db: Client): Promise<void> {
  await db.query('set local role anon');
  await db.query(`select set_config('request.jwt.claims', '{}', true)`);
}

/** Resets the Postgres role back to the connection default inside the current transaction. */
export async function resetRole(db: Client): Promise<void> {
  await db.query('reset role');
}

/**
 * Runs a query inside a savepoint so a failing statement does not abort the enclosing
 * `withRollback` transaction, asserts that it failed (and optionally matches `pattern`),
 * and returns the caught `Error`.
 */
export async function expectQueryError(
  db: Client,
  sql: string,
  params: unknown[] = [],
  pattern?: RegExp | string,
): Promise<Error> {
  await db.query('savepoint sp_expect_err');
  let caught: unknown = null;
  try {
    await db.query(sql, params);
  } catch (error) {
    caught = error;
  } finally {
    await db.query('rollback to savepoint sp_expect_err');
    await db.query('release savepoint sp_expect_err');
  }

  expect(caught, `Expected query to fail: ${sql}`).toBeInstanceOf(Error);
  const err = caught as Error;
  if (pattern !== undefined) {
    if (typeof pattern === 'string') {
      expect(err.message).toContain(pattern);
    } else {
      expect(err.message).toMatch(pattern);
    }
  }
  return err;
}
