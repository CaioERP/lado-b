const DEFAULT_DEV_SEED_PASSWORD = 'ladob-dev-123';

/**
 * Server-only dev seed password shared between `scripts/db/seed.mjs` and
 * `src/app/api/auth/dev-login/route.ts`.
 *
 * Reads `DEV_SEED_PASSWORD` from the server environment and falls back to the
 * throwaway dev default. Never import this module from client components.
 *
 * @returns {string}
 */
export function getDevSeedPassword() {
  const fromEnv = process.env.DEV_SEED_PASSWORD?.trim();
  return fromEnv && fromEnv.length > 0 ? fromEnv : DEFAULT_DEV_SEED_PASSWORD;
}
