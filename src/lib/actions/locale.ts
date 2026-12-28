'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import {
  isLocale,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  type Locale,
} from '@/lib/i18n/config';
import { getActionUser } from '@/lib/actions/session';
import { getTranslations } from '@/lib/i18n/server';

export type SetLocaleActionResult = { ok: true; locale: Locale } | { ok: false; error: string };

export async function setLocaleAction(nextLocale: string): Promise<SetLocaleActionResult> {
  if (!isLocale(nextLocale)) {
    const t = await getTranslations('common');
    return { ok: false, error: t('languageInvalid') };
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, nextLocale, {
    maxAge: LOCALE_COOKIE_MAX_AGE,
    path: '/',
    sameSite: 'lax',
  });

  // For signed-in users, also persist the locale on `profiles.locale` (used by Web Push).
  try {
    const auth = await getActionUser();
    if (auth.ok) {
      await auth.supabase.from('profiles').update({ locale: nextLocale }).eq('id', auth.user.id);
    }
  } catch {
    // Keep the cookie switch working even if the profile update fails transiently.
  }

  revalidatePath('/', 'layout');
  return { ok: true, locale: nextLocale };
}
