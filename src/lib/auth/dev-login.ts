export interface DevSeedUser {
  email: string;
  displayName: string;
  username: string;
  avatarColor: string;
}

/**
 * Seed accounts for local multi-user testing without needing six Google accounts.
 * Only exposed when NODE_ENV === 'development' AND NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true'.
 */
export const DEV_SEED_USERS: readonly DevSeedUser[] = [
  { email: 'voce@ladob.dev', displayName: 'Você', username: 'voce', avatarColor: '#D7F75B' },
  { email: 'nina@ladob.dev', displayName: 'Nina', username: 'nina', avatarColor: '#B9A6FF' },
  { email: 'rafa@ladob.dev', displayName: 'Rafa', username: 'rafa', avatarColor: '#7FB8FF' },
  { email: 'bia@ladob.dev', displayName: 'Bia', username: 'bia', avatarColor: '#F4A6C6' },
  { email: 'leo@ladob.dev', displayName: 'Léo', username: 'leo', avatarColor: '#FFB86B' },
  { email: 'theo@ladob.dev', displayName: 'Theo', username: 'theo', avatarColor: '#7EE0B8' },
] as const;

export function isDevLoginEnabled(): boolean {
  return (
    process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === 'true'
  );
}
