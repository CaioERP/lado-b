import type { SupabaseClient } from '@supabase/supabase-js';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { FollowListPageContent } from '@/components/profile/follow-list-page';
import { getProfileByUsername } from '@/lib/data/profiles';
import { getTranslations } from '@/lib/i18n/server';
import type { Database } from '@/lib/supabase/database.types';
import { getReadContext } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface FollowingPageProps {
  params: Promise<{ username: string }>;
}

const getCachedProfileByUsername = cache((supabase: SupabaseClient<Database>, username: string) =>
  getProfileByUsername(supabase, username),
);

export async function generateMetadata({ params }: FollowingPageProps): Promise<Metadata> {
  const [{ username }, ctx, t] = await Promise.all([
    params,
    getReadContext(),
    getTranslations('profile'),
  ]);
  if (!ctx) {
    return {
      title: t('metadataFollowingTitleFallback', { username }),
      robots: { index: false, follow: false },
    };
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    return {
      title: t('metadataNotFoundTitle'),
      robots: { index: false, follow: false },
    };
  }

  if (!profile.is_public) {
    return {
      title: t('metadataFollowingTitleFallback', { username: profile.username }),
      robots: { index: false, follow: false },
    };
  }

  return {
    title: t('metadataFollowingTitle', {
      name: profile.display_name,
      username: profile.username,
    }),
    description: t('metadataFollowingDescription', {
      name: profile.display_name,
      username: profile.username,
    }),
    alternates: {
      canonical: `/u/${encodeURIComponent(profile.username)}/seguindo`,
    },
    robots: { index: false, follow: true },
  };
}

export default async function FollowingPage({ params }: FollowingPageProps) {
  const [ctx, { username }] = await Promise.all([getReadContext(), params]);
  if (!ctx) {
    notFound();
  }

  const profile = await getCachedProfileByUsername(ctx.supabase, username);
  if (!profile || !profile.username) {
    notFound();
  }

  return (
    <FollowListPageContent
      ctx={ctx}
      profile={{ ...profile, username: profile.username }}
      tab="following"
    />
  );
}
