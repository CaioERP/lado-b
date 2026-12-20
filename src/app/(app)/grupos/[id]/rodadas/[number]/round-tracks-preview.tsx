'use client';

import { useMemo, useState } from 'react';
import type { TrackRow } from '@/lib/data/albums';
import { formatTrackDuration } from '@/lib/domain/review';
import { getRoundPreviewTracks, ROUND_TRACKLIST_FULL_THRESHOLD } from '@/lib/domain/round';
import { formatTrackDisplayTitle } from '@/lib/domain/track-rating';
import { useTranslations } from '@/lib/i18n/client';

interface RoundTracksPreviewProps {
  tracks: readonly TrackRow[];
}

/**
 * Blind-state track preview shown below the secondary actions on viewports < xl (xl+ shows the
 * full tracklist in the desktop right rail). Strictly metadata-only: never renders any scores.
 */
export function RoundTracksPreview({ tracks }: RoundTracksPreviewProps) {
  const t = useTranslations('rounds');
  const [expanded, setExpanded] = useState(false);

  const totalDiscCount = useMemo(
    () => new Set(tracks.map((track) => track.disc_number)).size,
    [tracks],
  );
  const showDiscHeadings = totalDiscCount > 1;

  const { visible, isTruncated } = useMemo(
    () => getRoundPreviewTracks(tracks, expanded),
    [tracks, expanded],
  );

  const visibleDiscNumbers = useMemo(
    () => Array.from(new Set(visible.map((track) => track.disc_number))).sort((a, b) => a - b),
    [visible],
  );

  if (tracks.length === 0) {
    return null;
  }

  const canToggle = tracks.length > ROUND_TRACKLIST_FULL_THRESHOLD;

  return (
    <section
      aria-labelledby="round-tracks-preview-heading"
      data-testid="round-tracks-preview"
      className="space-y-3 border-t border-linha pt-5 xl:hidden"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="round-tracks-preview-heading" className="text-sub font-semibold text-papel">
          {t('tracksHeading')}
        </h2>
        <span className="text-caption tabular-nums text-encarte">{tracks.length}</span>
      </div>

      <div className="space-y-3">
        {visibleDiscNumbers.map((discNumber) => {
          const discTracks = visible.filter((track) => track.disc_number === discNumber);
          return (
            <div key={discNumber} className="space-y-1">
              {showDiscHeadings ? (
                <h3 className="text-caption font-semibold text-encarte">
                  {t('discHeading', { number: discNumber })}
                </h3>
              ) : null}

              <ol className="divide-y divide-linha">
                {discTracks.map((track) => (
                  <li key={track.id} className="flex items-baseline justify-between gap-3 py-2">
                    <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
                      <span className="w-5 shrink-0 text-right text-caption tabular-nums text-encarte">
                        {track.position}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-body text-papel">
                        {formatTrackDisplayTitle(track.title)}
                      </span>
                    </div>
                    <span className="shrink-0 text-caption tabular-nums text-encarte">
                      {formatTrackDuration(track.duration_s)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>

      {canToggle ? (
        <div>
          <button
            type="button"
            data-testid="round-tracks-see-all"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-control px-2 text-caption font-semibold text-contraponto transition-colors hover:bg-capa hover:text-contraponto/90"
          >
            {isTruncated ? t('tracksSeeAll', { count: tracks.length }) : t('tracksShowLess')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
