import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Database } from './database.types';
import { createResilientFetch, getSupabaseEnv } from './env';

export async function createClient(): Promise<SupabaseClient<Database> | null> {
  const env = getSupabaseEnv();
  if (!env) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(env.url, env.anonKey, {
    global: {
      fetch: createResilientFetch(),
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate cookies directly; proxy.ts handles session refresh.
        }
      },
    },
  });
}

/**
 * Builds a Supabase RLS client from a pre-read cookie snapshot so post-response `after()`
 * callbacks in Server Components never touch Next.js's `cookies()` API after render ends.
 */
export function createClientFromCookieSnapshot(
  cookieSnapshot: ReadonlyArray<{ name: string; value: string }>,
): SupabaseClient<Database> | null {
  const env = getSupabaseEnv();
  if (!env) {
    return null;
  }

  return createServerClient<Database>(env.url, env.anonKey, {
    global: {
      fetch: createResilientFetch(),
    },
    cookies: {
      getAll() {
        return [...cookieSnapshot];
      },
      setAll() {
        // Post-response background tasks cannot mutate response cookies.
      },
    },
  });
}

/** Identity of the signed-in user, taken from the verified access token's claims. */
export type SessionUser = Pick<User, 'id' | 'email' | 'user_metadata'>;

export interface SessionIdentity {
  supabase: SupabaseClient<Database>;
  user: SessionUser;
}

export interface ReadContext {
  supabase: SupabaseClient<Database>;
  user: SessionUser | null;
}

/**
 * Resolves a request-scoped Supabase client plus the verified session user (if signed in).
 * Uses `getClaims()` for local ES256 verification without an Auth round-trip, and memoizes per
 * request so layouts, metadata, and pages share one client and one verification — including for
 * logged-out visitors reading public profile pages via the `anon` role.
 */
export const getReadContext = cache(async (): Promise<ReadContext | null> => {
  const supabase = await createClient();
  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || !claims?.sub) {
      return { supabase, user: null };
    }

    return {
      supabase,
      user: {
        id: claims.sub,
        email: claims.email,
        user_metadata: claims.user_metadata ?? {},
      },
    };
  } catch {
    return { supabase, user: null };
  }
});

/**
 * Verifies the session JWT with `getClaims()` — local ES256 verification against the cached
 * JWKS, instead of a round-trip to Supabase Auth like `getUser()` — and memoizes the result per
 * request so the layout and page share one client and one verification.
 *
 * Server actions and API routes that mutate data keep using `getUser()`, which also catches
 * sessions revoked server-side before the access token expires.
 */
export const getSessionIdentity = cache(async (): Promise<SessionIdentity | null> => {
  const ctx = await getReadContext();
  if (!ctx || !ctx.user) {
    return null;
  }

  return {
    supabase: ctx.supabase,
    user: ctx.user,
  };
});

export async function getServerUser(): Promise<SessionUser | null> {
  const identity = await getSessionIdentity();
  return identity?.user ?? null;
}
