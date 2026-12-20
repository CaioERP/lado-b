'use client';

import { useState, type ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/lib/i18n/client';

export interface GateRaterAvatar {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
}

interface FriendsScoresGateProps {
  hasViewerReview: boolean;
  hasVisibleOtherRatings: boolean;
  raters?: readonly GateRaterAvatar[];
  ratedCount?: number;
  children: ReactNode;
}

const MAX_GATE_AVATARS = 5;

/**
 * Prevents anchoring outside blind rounds: hides community stats and friends' reviews
 * until the viewer publishes their own score or explicitly opts in to peek.
 */
export function FriendsScoresGate({
  hasViewerReview,
  hasVisibleOtherRatings,
  raters = [],
  ratedCount = 0,
  children,
}: FriendsScoresGateProps) {
  const t = useTranslations('album');
  const [revealed, setRevealed] = useState(false);

  if (hasViewerReview || !hasVisibleOtherRatings || revealed) {
    return <>{children}</>;
  }

  const displayCount = Math.max(ratedCount, raters.length);
  const visibleAvatars = raters.slice(0, MAX_GATE_AVATARS);
  const overflowCount = Math.max(0, displayCount - visibleAvatars.length);

  return (
    <section
      aria-label={t('friendsScoresAria')}
      data-testid="friends-scores-gate"
      className="space-y-3 border-t border-linha pt-6"
    >
      {displayCount > 0 ? (
        <div className="flex items-center gap-3">
          {visibleAvatars.length > 0 ? (
            <div className="flex items-center -space-x-2" aria-hidden="true">
              {visibleAvatars.map((rater) => (
                <Avatar
                  key={rater.id}
                  name={rater.displayName}
                  src={rater.avatarUrl}
                  color={rater.avatarColor}
                  size="sm"
                  decorative
                  className="ring-2 ring-vinil"
                />
              ))}
              {overflowCount > 0 ? (
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-pill bg-capa px-1.5 text-[0.75rem] font-semibold tabular-nums text-encarte ring-2 ring-vinil">
                  +{overflowCount}
                </span>
              ) : null}
            </div>
          ) : null}

          <p className="text-caption font-semibold tabular-nums text-papel">
            {t('friendsScoresRatedCount', { count: displayCount })}
          </p>
        </div>
      ) : null}

      <p className="max-w-[58ch] text-body text-encarte">{t('friendsScoresGateBody')}</p>
      <div>
        <Button type="button" variant="secondary" onClick={() => setRevealed(true)}>
          {t('friendsScoresRevealCta')}
        </Button>
      </div>
    </section>
  );
}
