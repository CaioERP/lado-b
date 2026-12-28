'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { RatingSheet, type RatingSheetPublishedResult } from '@/components/reviews/rating-sheet';
import { useReviewDraft } from '@/components/reviews/use-review-draft';
import { Button } from '@/components/ui/button';
import type { TrackRow } from '@/lib/data/albums';
import { stripAvaliarFromSearch } from '@/lib/domain/rating-sheet';
import type { TrackRatingSummary } from '@/lib/domain/track-rating';
import { useTranslations } from '@/lib/i18n/client';
import { markRoundPublished } from '@/lib/ui/round-published-flag';

interface RoundRatingSheetProps {
  viewerId: string;
  groupId: string;
  groupName: string;
  roundNumber: number;
  albumId: string;
  albumTitle: string;
  initialOpen?: boolean;
  /** Album tracks + the viewer's OWN track ratings only (blind round: nobody else's). */
  tracks?: TrackRow[];
  trackRatings?: Record<string, TrackRatingSummary>;
  triggerClassName?: string;
}

export function RoundRatingSheet({
  viewerId,
  groupId,
  groupName,
  roundNumber,
  albumId,
  albumTitle,
  initialOpen = false,
  tracks = [],
  trackRatings = {},
  triggerClassName = '',
}: RoundRatingSheetProps) {
  const router = useRouter();
  const t = useTranslations('rounds');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(initialOpen);
  const { draft, setDraft, resetDraft } = useReviewDraft({
    viewerId,
    albumId,
    baseline: null,
  });

  const cleanRoundPath = `/grupos/${groupId}/rodadas/${roundNumber}`;

  function handleClose() {
    setOpen(false);
    if (typeof window !== 'undefined' && window.location.search.includes('avaliar=')) {
      const nextUrl = stripAvaliarFromSearch(cleanRoundPath, window.location.search);
      window.history.replaceState(null, '', nextUrl);
    }
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body) {
          triggerRef.current?.focus();
        }
      });
    }
  }

  function handlePublished(result: RatingSheetPublishedResult) {
    resetDraft(null);
    if (!result.wasExisting) {
      markRoundPublished(groupId, roundNumber);
    }
    setOpen(false);
    if (typeof window !== 'undefined' && window.location.search.includes('avaliar=')) {
      const nextUrl = stripAvaliarFromSearch(cleanRoundPath, window.location.search);
      router.replace(nextUrl);
    } else {
      router.refresh();
    }
  }

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="primary"
        onClick={() => setOpen(true)}
        className={triggerClassName}
      >
        {t('rateButton')}
      </Button>

      <RatingSheet
        open={open}
        onClose={handleClose}
        title={t('rateSheetTitle', { title: albumTitle })}
        description={t('rateSheetDescription', { number: roundNumber, groupName })}
        albumId={albumId}
        albumTitle={albumTitle}
        initialReview={null}
        tracks={tracks}
        trackRatings={trackRatings}
        draft={draft}
        onDraftChange={setDraft}
        onPublished={handlePublished}
      />
    </>
  );
}
