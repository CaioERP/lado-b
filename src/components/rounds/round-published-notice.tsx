'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from '@/lib/i18n/client';
import { consumeRoundPublished } from '@/lib/ui/round-published-flag';

interface RoundPublishedNoticeProps {
  groupId: string;
  roundNumber: number;
}

/**
 * Announces first-time round publication in a pre-mounted `role="status"` region,
 * consuming the one-shot sessionStorage flag on the next frame so screen readers
 * observe the empty -> populated transition and reloads do not show it again.
 */
export function RoundPublishedNotice({ groupId, roundNumber }: RoundPublishedNoticeProps) {
  const t = useTranslations('reveal');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      if (consumeRoundPublished(groupId, roundNumber)) {
        setVisible(true);
      }
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [groupId, roundNumber]);

  return (
    <p
      role="status"
      aria-live="polite"
      data-testid="round-published-notice"
      className={
        visible
          ? 'rounded-control border border-agulha/40 bg-capa px-3.5 py-2.5 text-caption font-semibold text-agulha'
          : 'sr-only'
      }
    >
      {visible ? t('publishedNotice') : ''}
    </p>
  );
}
