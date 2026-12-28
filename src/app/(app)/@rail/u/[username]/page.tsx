import { ProfileRail } from '@/components/profile/profile-rail';
import { getProfilePageCore } from '@/lib/data/profile-page';
import { TranslationsProvider } from '@/lib/i18n/provider';
import { getLocale } from '@/lib/i18n/server';
import { getSessionIdentity } from '@/lib/supabase/server';
import { isPhoneRequest } from '@/lib/ui/device-server';

export const dynamic = 'force-dynamic';

interface ProfileRailPageProps {
  params: Promise<{ username: string }>;
}

export default async function ProfileRailPage({ params }: ProfileRailPageProps) {
  const [{ username }, session, isPhone, locale] = await Promise.all([
    params,
    getSessionIdentity(),
    isPhoneRequest(),
    getLocale(),
  ]);
  if (!session || isPhone) {
    return null;
  }

  // Same cached loader (and same client) as the main page, so this adds no extra queries.
  const core = await getProfilePageCore(session.supabase, username, session.user.id);
  if (!core) {
    return null;
  }

  return (
    <TranslationsProvider namespaces={['profile']}>
      <ProfileRail core={core} locale={locale} />
    </TranslationsProvider>
  );
}
