'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ReviewComposer } from '@/app/(app)/album/[id]/review-composer';
import { TracklistSection } from '@/app/(app)/album/[id]/tracklist-section';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import type { TrackRow } from '@/lib/data/albums';
import type { TrackRatingSummary, ViewerFavoriteTrack } from '@/lib/domain/track-rating';
import { useTranslations } from '@/lib/i18n/client';

interface RoundRatingSheetProps {
  groupId: string;
  groupName: string;
  roundNumber: number;
  albumId: string;
  albumTitle: string;
  initialOpen?: boolean;
  /** Album tracks + the viewer's OWN track ratings only (blind round: nobody else's). */
  tracks?: TrackRow[];
  trackRatings?: Record<string, TrackRatingSummary>;
}

export function RoundRatingSheet({
  groupId,
  groupName,
  roundNumber,
  albumId,
  albumTitle,
  initialOpen = false,
  tracks = [],
  trackRatings = {},
}: RoundRatingSheetProps) {
  const router = useRouter();
  const t = useTranslations('rounds');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(initialOpen);
  const [derivedFavoriteTrack, setDerivedFavoriteTrack] = useState<ViewerFavoriteTrack | null>(
    null,
  );

  const cleanRoundPath = `/grupos/${groupId}/rodadas/${roundNumber}`;

  function handleClose() {
    setOpen(false);
    if (typeof window !== 'undefined' && window.location.search.includes('avaliar=')) {
      window.history.replaceState(null, '', cleanRoundPath);
    }
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body) {
          triggerRef.current?.focus();
        }
      });
    }
  }

  function handlePublished() {
    setOpen(false);
    if (typeof window !== 'undefined' && window.location.search.includes('avaliar=')) {
      router.replace(cleanRoundPath);
    } else {
      router.refresh();
    }
  }

  return (
    <>
      <Button ref={triggerRef} type="button" variant="primary" onClick={() => setOpen(true)}>
        {t('rateButton')}
      </Button>

      <Sheet
        open={open}
        onClose={handleClose}
        title={t('rateSheetTitle', { title: albumTitle })}
        description={t('rateSheetDescription', { number: roundNumber, groupName })}
      >
        {open ? (
          <div className="space-y-4">
            {tracks.length > 0 ? (
              <TracklistSection
                albumId={albumId}
                tracks={tracks}
                initialRatings={trackRatings}
                canRate
                embedded
                onFavoriteChange={setDerivedFavoriteTrack}
              />
            ) : null}
            <ReviewComposer
              albumId={albumId}
              albumTitle={albumTitle}
              initialReview={null}
              embedded
              derivedFavoriteTrack={derivedFavoriteTrack}
              onPublished={handlePublished}
            />
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
