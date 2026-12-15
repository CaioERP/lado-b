'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import {
  isLocale,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_COOKIE_NAME,
  type Locale,
} from '@/lib/i18n/config';
import { getTranslations } from '@/lib/i18n/server';
import { createClient } from '@/lib/supabase/server';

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
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        await supabase.from('profiles').update({ locale: nextLocale }).eq('id', user.id);
      }
    }
  } catch {
    // Keep the cookie switch working even if the profile update fails transiently.
  }

  revalidatePath('/', 'layout');
  return { ok: true, locale: nextLocale };
}
