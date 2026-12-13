import process from 'node:process';
import { getDbUrlSecrets, loadLocalEnv, requireEnv, runSupabaseCli } from './env.mjs';

loadLocalEnv();

const dbUrl = requireEnv('SUPABASE_DB_URL');
const extraArgs = process.argv.slice(2);

const args = ['db', 'push', `--remote=${dbUrl}`, '--yes', ...extraArgs];
const { code } = await runSupabaseCli(args, {
  secrets: getDbUrlSecrets(dbUrl),
});

process.exit(code);
