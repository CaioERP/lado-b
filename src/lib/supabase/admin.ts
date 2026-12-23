import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { createResilientFetch } from './env';

function createServiceRoleClient(): SupabaseClient<Database> | null {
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

/**
 * Server-only Supabase admin client built with SUPABASE_SERVICE_ROLE_KEY.
 *
 * SECURITY BOUNDARY:
 * - Strictly server-only (`import 'server-only'`). Never import in client code.
 * - Used ONLY for public catalog upserts (`albums`, `tracks`, `genres`, `album_genres`,
 *   `artist_catalogs`, and `reserve_artist_catalog_fetch`) where data comes directly from
 *   Deezer, MusicBrainz, or Last.fm, never from user input or user reviews.
 */
export function createCatalogAdminClient(): SupabaseClient<Database> | null {
  return createServiceRoleClient();
}

/**
 * Server-only Supabase service-role client dedicated to the `/admin` dashboard.
 *
 * SECURITY BOUNDARY:
 * - Strictly server-only (`import 'server-only'`). Never import in client code.
 * - Callers MUST verify `getSessionIdentity()` and `isAdminUser(session.user.id)` before calling.
 * - Used ONLY to invoke the service-role-only read RPCs `admin_usage_stats` and `admin_list_users`.
 */
export function createAdminStatsClient(): SupabaseClient<Database> | null {
  return createServiceRoleClient();
}
