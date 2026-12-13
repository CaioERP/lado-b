import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/database.types';
import { createResilientFetch } from '@/lib/supabase/env';

/**
 * Server-only Supabase admin client built with SUPABASE_SERVICE_ROLE_KEY.
 *
 * SECURITY BOUNDARY:
 * - Strictly server-only (`import 'server-only'`). Never import in client code.
 * - Used ONLY inside `deleteAccountAction` after verifying the signed-in user via `auth.getUser()`,
 *   confirming their `@username`, and running `delete_own_account()`, to remove the `auth.users`
 *   record (`auth.admin.deleteUser`) and best-effort clean up avatar objects.
 */
export function createAccountAdminClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: createResilientFetch(10_000),
    },
  });
}
