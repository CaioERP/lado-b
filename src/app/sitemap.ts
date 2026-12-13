import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo/site-url';
import type { Database } from '@/lib/supabase/database.types';
import { createResilientFetch, getSupabaseEnv } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const env = getSupabaseEnv();
  if (!env) {
    return [];
  }

  const siteUrl = getSiteUrl();
  const supabase = createSupabaseClient<Database>(env.url, env.anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      fetch: createResilientFetch(5000),
    },
  });

  const { data, error } = await supabase
    .from('profiles')
    .select('username, updated_at')
    .eq('is_public', true)
    .not('username', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(1000);

  if (error || !data) {
    return [];
  }

  return data
    .filter((row): row is { username: string; updated_at: string } => Boolean(row.username))
    .map((row) => ({
      url: new URL(`/u/${encodeURIComponent(row.username)}`, siteUrl).toString(),
      lastModified: row.updated_at,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));
}
