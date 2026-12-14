'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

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
  const [revealed, setRevealed] = useState(false);

  if (hasViewerReview || !hasVisibleOtherRatings || revealed) {
    return <>{children}</>;
  }

  return (
    <section
      aria-label="Notas dos amigos"
      data-testid="friends-scores-gate"
      className="space-y-3 border-t border-linha pt-6"
    >
      <p className="max-w-[58ch] text-body text-encarte">
        As médias e avaliações dos amigos ficam guardadas até você publicar a sua nota.
      </p>
      <div>
        <Button type="button" variant="secondary" onClick={() => setRevealed(true)}>
          Ver notas dos amigos (pode influenciar)
        </Button>
      </div>
    </section>
  );
}
