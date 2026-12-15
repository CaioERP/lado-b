'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/lib/i18n/client';

interface FriendsScoresGateProps {
  hasViewerReview: boolean;
  hasVisibleOtherRatings: boolean;
  children: ReactNode;
}

/**
 * Prevents anchoring outside blind rounds: hides community stats and friends' reviews
 * until the viewer publishes their own score or explicitly opts in to peek.
 */
export function FriendsScoresGate({
  hasViewerReview,
  hasVisibleOtherRatings,
  children,
}: FriendsScoresGateProps) {
  const t = useTranslations('album');
  const [revealed, setRevealed] = useState(false);

  if (hasViewerReview || !hasVisibleOtherRatings || revealed) {
    return <>{children}</>;
  }

  return (
    <section
      aria-label={t('friendsScoresAria')}
      data-testid="friends-scores-gate"
      className="space-y-3 border-t border-linha pt-6"
    >
      <p className="max-w-[58ch] text-body text-encarte">{t('friendsScoresGateBody')}</p>
      <div>
        <Button type="button" variant="secondary" onClick={() => setRevealed(true)}>
          {t('friendsScoresRevealCta')}
        </Button>
      </div>
    </section>
  );
}
