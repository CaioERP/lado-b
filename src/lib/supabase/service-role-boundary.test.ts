import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SRC_DIR = join(ROOT, 'src');

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) {
      continue;
    }
    if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')) {
      continue;
    }
    files.push(fullPath);
  }

  return files;
}

describe('service-role boundary', () => {
  it('reads SUPABASE_SERVICE_ROLE_KEY only in the service-role module and the proxy signer', () => {
    const matches = collectSourceFiles(SRC_DIR)
      .filter((filePath) => readFileSync(filePath, 'utf8').includes('SUPABASE_SERVICE_ROLE_KEY'))
      .map((filePath) => relative(ROOT, filePath).replace(/\\/g, '/'))
      .sort();

    expect(matches).toEqual([
      // proxy-headers.ts uses SUPABASE_SERVICE_ROLE_KEY as HMAC secret until it gets its own secret (pending in ROADMAP).
      'src/lib/auth/proxy-headers.ts',
      'src/lib/supabase/admin.ts',
    ]);
  });

  it('keeps the service-role module server-only', () => {
    const adminSource = readFileSync(join(SRC_DIR, 'lib', 'supabase', 'admin.ts'), 'utf8');
    expect(adminSource.trimStart().startsWith("import 'server-only'")).toBe(true);
  });
});
