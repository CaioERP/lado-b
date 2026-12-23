'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from '@/lib/i18n/client';
import { useSearchPending } from './search-pending-context';

export function SearchRetryButton() {
  const router = useRouter();
  const t = useTranslations('search');
  const { startSearchTransition } = useSearchPending();

  return (
    <button
      type="button"
      onClick={() => startSearchTransition(() => router.refresh())}
      className="inline-flex min-h-11 cursor-pointer items-center text-caption text-papel underline underline-offset-4 transition-colors hover:text-agulha"
    >
      {t('retryCta')}
    </button>
  );
}
