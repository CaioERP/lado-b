/**
 * Canonical list of development seed accounts (non-secret metadata only).
 * Shared between the client-safe dev-login helpers and the Admin API seed/unseed scripts.
 *
 * @typedef {{
 *   readonly email: string;
 *   readonly displayName: string;
 *   readonly username: string;
 *   readonly avatarColor: string;
 * }} DevSeedUser
 */

/** @type {readonly DevSeedUser[]} */
export const DEV_SEED_USERS = Object.freeze([
  { email: 'voce@ladob.dev', displayName: 'Você', username: 'voce', avatarColor: '#D7F75B' },
  { email: 'nina@ladob.dev', displayName: 'Nina', username: 'nina', avatarColor: '#B9A6FF' },
  { email: 'rafa@ladob.dev', displayName: 'Rafa', username: 'rafa', avatarColor: '#7FB8FF' },
  { email: 'bia@ladob.dev', displayName: 'Bia', username: 'bia', avatarColor: '#F4A6C6' },
  { email: 'leo@ladob.dev', displayName: 'Léo', username: 'leo', avatarColor: '#FFB86B' },
  { email: 'theo@ladob.dev', displayName: 'Theo', username: 'theo', avatarColor: '#FFE07A' },
]);
