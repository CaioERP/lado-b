import { DEV_SEED_USERS as SEED_USERS } from './dev-seed-users.mjs';

export interface DevSeedUser {
  readonly email: string;
  readonly displayName: string;
  readonly username: string;
  readonly avatarColor: string;
}

/**
 * Seed accounts for multi-user testing without needing six Google accounts.
 * Only exposed when NODE_ENV === 'development' AND NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true'.
 */
export const DEV_SEED_USERS: readonly DevSeedUser[] = SEED_USERS;

export function isDevLoginEnabled(): boolean {
  return (
    process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true'
  );
}
