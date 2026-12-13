import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseEnv } from './env';

export function createClient(): SupabaseClient {
  const env = getSupabaseEnv();

  if (!env) {
    throw new Error(
      'Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no .env.local.',
    );
  }

  return createBrowserClient(env.url, env.anonKey);
}
