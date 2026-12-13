/**
 * Server-only password of the `@ladob.dev` seed accounts, shared between
 * `scripts/db/seed.mjs` and `src/app/api/auth/dev-login/route.ts`.
 *
 * There is deliberately NO default: the seed accounts live in the real
 * (internet-reachable) Supabase project, so a password committed to the repo
 * would let anyone sign in as them. Set a random `DEV_SEED_PASSWORD` in
 * `.env.local` (e.g. `node -e "console.log(crypto.randomBytes(18).toString('base64url'))"`).
 * Never import this module from client components.
 *
 * @returns {string}
 */
export function getDevSeedPassword() {
  const fromEnv = process.env.DEV_SEED_PASSWORD?.trim();
  if (!fromEnv || fromEnv.length < 12) {
    throw new Error(
      'DEV_SEED_PASSWORD ausente ou curta (mínimo 12 caracteres). Gere uma senha aleatória e coloque no .env.local.',
    );
  }
  return fromEnv;
}
