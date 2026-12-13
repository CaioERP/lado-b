import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { createResilientFetch } from './env';

/**
 * Server-only Supabase admin client built with SUPABASE_SERVICE_ROLE_KEY.
 *
 * SECURITY BOUNDARY:
 * - Strictly server-only (`import 'server-only'`). Never import in client code.
 * - Used ONLY for catalog upserts (`albums`, `tracks`, `genres`, `album_genres`)
 *   where data comes directly from Deezer (and optionally Last.fm), never from user input.
 */
export function createCatalogAdminClient(): SupabaseClient<Database> | null {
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
