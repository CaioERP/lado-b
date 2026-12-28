import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NOTIFICATION_KINDS } from '@/lib/domain/social';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_DB_URL === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const DB_URL = process.env.SUPABASE_DB_URL?.trim() ?? '';

function extractConstraintKinds(constraintDef: string): string[] {
  return Array.from(constraintDef.matchAll(/'([a-z0-9_]+)'/g), (match) => match[1]!);
}

async function readConstraintDef(
  client: Client,
  tableName: string,
  constraintName: string,
): Promise<string | null> {
  const result = await client.query<{ def: string }>(
    `select pg_get_constraintdef(oid) as def
     from pg_constraint
     where conname = $1 and conrelid = $2::regclass`,
    [constraintName, tableName],
  );
  return result.rows[0]?.def ?? null;
}

function assertConstraintMatchesNotificationKinds(
  constraintName: string,
  constraintDef: string | null,
): void {
  expect(constraintDef, `Constraint ${constraintName} not found`).toBeTruthy();

  const dbKinds = new Set(extractConstraintKinds(constraintDef!));
  const codeKinds = new Set<string>(NOTIFICATION_KINDS);

  const onlyInDb = [...dbKinds].filter((kind) => !codeKinds.has(kind)).sort();
  const onlyInCode = [...codeKinds].filter((kind) => !dbKinds.has(kind)).sort();

  if (onlyInDb.length > 0 || onlyInCode.length > 0) {
    expect.fail(
      `${constraintName} divergiu de NOTIFICATION_KINDS — só no banco: [${onlyInDb.join(', ')}]; só no código: [${onlyInCode.join(', ')}]`,
    );
  }
}

describe.skipIf(!DB_URL)('Notification kinds match DB CHECK constraints', () => {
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

  it('notifications_kind_check accepts exactly NOTIFICATION_KINDS', async () => {
    const def = await readConstraintDef(client, 'public.notifications', 'notifications_kind_check');
    assertConstraintMatchesNotificationKinds('notifications_kind_check', def);
  });

  it('push_preferences_disabled_kinds_check accepts exactly NOTIFICATION_KINDS', async () => {
    const def = await readConstraintDef(
      client,
      'public.push_preferences',
      'push_preferences_disabled_kinds_check',
    );
    assertConstraintMatchesNotificationKinds('push_preferences_disabled_kinds_check', def);
  });
});
