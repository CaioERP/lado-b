import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const scriptsDbDir = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(scriptsDbDir, '../..');

/**
 * Loads `.env.local` into `process.env` using Node's native loader without
 * printing any values. Existing environment variables take precedence.
 */
export function loadLocalEnv() {
  const envPath = path.join(REPO_ROOT, '.env.local');
  if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

/**
 * Reads a required environment variable or exits with a message naming only the key.
 * @param {string} name
 * @returns {string}
 */
export function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Missing required environment variable: ${name}. Check your .env.local file.`);
    process.exit(1);
  }
  return value;
}

/**
 * Resolves the locally installed Supabase CLI JS entrypoint.
 * @returns {string}
 */
export function resolveSupabaseCliScript() {
  const cliScript = path.join(REPO_ROOT, 'node_modules', 'supabase', 'dist', 'supabase.js');
  if (!fs.existsSync(cliScript)) {
    console.error('Supabase CLI not found in node_modules. Run `pnpm install` first.');
    process.exit(1);
  }
  return cliScript;
}

/**
 * Redacts sensitive values (such as database URLs or passwords) from output streams.
 * @param {string} text
 * @param {string[]} secrets
 * @returns {string}
 */
export function redactSecrets(text, secrets) {
  let sanitized = text;
  for (const secret of secrets) {
    if (secret && secret.length >= 4) {
      sanitized = sanitized.split(secret).join('[REDACTED]');
    }
  }
  return sanitized;
}

/**
 * Collects substrings of a Postgres URL that must never appear in logs.
 * @param {string} dbUrl
 * @returns {string[]}
 */
export function getDbUrlSecrets(dbUrl) {
  const secrets = [dbUrl];
  try {
    const parsed = new URL(dbUrl);
    if (parsed.password) {
      secrets.push(parsed.password);
      secrets.push(decodeURIComponent(parsed.password));
    }
  } catch {
    // Keep the full URL in the redaction list even if URL parsing fails.
  }
  return secrets;
}

/**
 * Runs the pinned Supabase CLI via Node with `shell: false` so credentials are
 * never exposed to shell quoting/logging and are redacted if echoed.
 *
 * @param {string[]} args
 * @param {{ captureStdout?: boolean; secrets?: string[] }} [options]
 * @returns {Promise<{ code: number; stdout: string }>}
 */
export function runSupabaseCli(args, options = {}) {
  const { captureStdout = false, secrets = [] } = options;
  const cliScript = resolveSupabaseCliScript();

  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliScript, ...args], {
      cwd: REPO_ROOT,
      env: process.env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (captureStdout) {
        stdout += text;
      } else {
        process.stdout.write(redactSecrets(text, secrets));
      }
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      process.stderr.write(redactSecrets(text, secrets));
    });

    child.on('error', reject);
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout });
    });
  });
}
