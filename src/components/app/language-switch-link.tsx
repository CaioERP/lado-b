'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { setLocaleAction } from '@/lib/actions/locale';
import { otherLocale } from '@/lib/i18n/config';
import { useLocale, useTranslations } from '@/lib/i18n/client';

export interface LanguageSwitchLinkProps {
  className?: string;
}

/**
 * Footer button showing the *other* language ("English" when in pt-BR, "Português" when in en).
 * Sets the `NEXT_LOCALE` cookie (and `profiles.locale` for signed-in users) via a server action
 * and refreshes the current route.
 */
export function LanguageSwitchLink({ className = '' }: LanguageSwitchLinkProps) {
  const locale = useLocale();
  const t = useTranslations('common');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const targetLocale = otherLocale(locale);

  function handleSwitch() {
    if (isPending) {
      return;
    }

    startTransition(async () => {
      const result = await setLocaleAction(targetLocale);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  return (
    <button
      type="button"
      lang={targetLocale}
      onClick={handleSwitch}
      disabled={isPending}
      aria-busy={isPending || undefined}
      aria-label={t('languageSwitchAria')}
      data-testid="language-switch-link"
      data-target-locale={targetLocale}
      className={['cursor-pointer disabled:cursor-wait disabled:opacity-60', className]
        .filter(Boolean)
        .join(' ')}
    >
      {t('languageSwitchToOther')}
    </button>
  );
}
