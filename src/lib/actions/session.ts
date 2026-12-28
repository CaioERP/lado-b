import 'server-only';

import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import type { Database } from '@/lib/supabase/database.types';
import { createClient } from '@/lib/supabase/server';

export type ActionUserResult =
  | { ok: true; supabase: SupabaseClient<Database>; user: User }
  | { ok: false; reason: 'unavailable' | 'unauthenticated' };

/**
 * Resolves a Supabase client and server-verified user for a Server Action (`auth.getUser()`).
 */
export async function getActionUser(): Promise<ActionUserResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, reason: 'unavailable' };
  }

  const { data, error } = await supabase.auth.getUser();
  const user = data?.user ?? null;
  if (error || !user) {
    return { ok: false, reason: 'unauthenticated' };
  }

  return { ok: true, supabase, user };
}

/**
 * Like `getActionUser()`, mapping failure reasons to localized error responses while keeping each
 * action's specific expired-session message.
 */
export async function requireActionUser(
  locale: Locale,
  sessionExpiredMessage: string,
): Promise<
  { ok: true; supabase: SupabaseClient<Database>; user: User } | { ok: false; error: string }
> {
  const result = await getActionUser();
  if (result.ok) {
    return result;
  }

  if (result.reason === 'unavailable') {
    return { ok: false, error: getTranslator(locale, 'common')('serviceUnavailable') };
  }

  return { ok: false, error: sessionExpiredMessage };
}
