import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import prettier from 'prettier';
import { getDbUrlSecrets, loadLocalEnv, REPO_ROOT, requireEnv, runSupabaseCli } from './env.mjs';

loadLocalEnv();

const dbUrl = requireEnv('SUPABASE_DB_URL');
const outputPath = path.join(REPO_ROOT, 'src', 'lib', 'supabase', 'database.types.ts');

const { code, stdout } = await runSupabaseCli(
  ['gen', 'types', '--lang=typescript', '--schema=public', `--remote=${dbUrl}`],
  {
    captureStdout: true,
    secrets: getDbUrlSecrets(dbUrl),
  },
);

if (code !== 0) {
  process.exit(code);
}

if (!stdout.trim()) {
  console.error('Supabase CLI returned empty type definitions.');
  process.exit(1);
}

const prettierConfig = (await prettier.resolveConfig(outputPath)) ?? {};
const formatted = await prettier.format(stdout, {
  ...prettierConfig,
  filepath: outputPath,
});

await fs.writeFile(outputPath, formatted, 'utf8');
console.log('Generated src/lib/supabase/database.types.ts');
