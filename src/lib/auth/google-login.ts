/**
 * Google OAuth is optional: the provider must be configured in Supabase (client id/secret)
 * before the button is shown. Server-only flag so it can be flipped per environment.
 */
export function isGoogleLoginEnabled(): boolean {
  return process.env.ENABLE_GOOGLE_LOGIN === 'true';
}
