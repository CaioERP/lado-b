import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { getSupabaseEnv } from './env';

export function createClient(): SupabaseClient<Database> {
  const env = getSupabaseEnv();

  if (!env) {
    throw new Error(
      'Supabase não configurado. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no .env.local.',
    );
  }

  return createBrowserClient<Database>(env.url, env.anonKey);
}
