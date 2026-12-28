import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const envFilePath = path.resolve(process.cwd(), '.env.local');
if (process.env.SUPABASE_DB_URL === undefined && fs.existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const dbUrl = process.env.SUPABASE_DB_URL?.trim() ?? '';
if (!dbUrl) {
  throw new Error(
    'SUPABASE_DB_URL is required to run database tests. Set it in the environment or .env.local.',
  );
}

export const DB_URL: string = dbUrl;
