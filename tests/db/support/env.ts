import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_DB_URL === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

/**
 * Empty when SUPABASE_DB_URL is not configured: database suites use
 * `describe.skipIf(!DB_URL)` and are skipped (see docs/DESENVOLVIMENTO.md), never failed.
 */
export const DB_URL: string = process.env.SUPABASE_DB_URL?.trim() ?? '';

if (!DB_URL) {
  console.warn(
    'SUPABASE_DB_URL is not set (environment or .env.local): skipping database tests in tests/db.',
  );
}
