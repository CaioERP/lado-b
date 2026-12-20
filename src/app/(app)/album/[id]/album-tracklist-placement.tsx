'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ALBUM_RIGHT_RAIL_SLOT_ID } from '@/components/app/album-right-rail-host';
import type { TrackRow } from '@/lib/data/albums';
import type { TrackRatingSummary } from '@/lib/domain/track-rating';
import { useAlbumRating } from './album-rating-context';
import { TracklistSection } from './tracklist-section';

const XL_MEDIA_QUERY = '(min-width: 1280px)';

export interface AlbumTracklistPlacementProps {
  albumId: string;
  tracks: TrackRow[];
  initialRatings: Record<string, TrackRatingSummary>;
  initialPinnedTrackIds: string[];
  highlightTrackId: string | null;
}

/**
 * Renders a single active TracklistSection for the album page:
 * - Below xl (< 1280px): inline preview (5 tracks + "Ver todas as N", or full when <= 6 tracks).
 * - At xl+ (>= 1280px): full scrollable tracklist portaled into the desktop right rail slot.
 */
export function AlbumTracklistPlacement({
  albumId,
  tracks,
  initialRatings,
  initialPinnedTrackIds,
  highlightTrackId,
}: AlbumTracklistPlacementProps) {
  const { setDerivedFavoriteTrack } = useAlbumRating();
  const [railTarget, setRailTarget] = useState<HTMLElement | null>(null);
  const [isXl, setIsXl] = useState<boolean | null>(null);

  useEffect(() => {
    const media = window.matchMedia(XL_MEDIA_QUERY);

    function sync() {
      const matches = media.matches;
      setIsXl(matches);
      setRailTarget(matches ? document.getElementById(ALBUM_RIGHT_RAIL_SLOT_ID) : null);
    }

    sync();
    media.addEventListener('change', sync);
    return () => {
      media.removeEventListener('change', sync);
    };
  }, []);

  if (isXl && railTarget) {
    return createPortal(
      <TracklistSection
        albumId={albumId}
        tracks={tracks}
        initialRatings={initialRatings}
        initialPinnedTrackIds={initialPinnedTrackIds}
        canRate
        mode="rail"
        highlightTrackId={highlightTrackId}
        onFavoriteChange={setDerivedFavoriteTrack}
      />,
      railTarget,
    );
  }

  return (
    <div className="xl:hidden">
      <TracklistSection
        albumId={albumId}
        tracks={tracks}
        initialRatings={initialRatings}
        initialPinnedTrackIds={initialPinnedTrackIds}
        canRate
        mode="preview"
        highlightTrackId={highlightTrackId}
        onFavoriteChange={setDerivedFavoriteTrack}
      />
    </div>
  );
}
