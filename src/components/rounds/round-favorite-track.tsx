import { Score } from '@/components/ui/score';
import { formatTrackDisplayTitle, type GroupFavoriteTrack } from '@/lib/domain/track-rating';

interface RoundFavoriteTrackProps {
  favoriteTrack: GroupFavoriteTrack;
  heading: string;
  countLabel: string;
  layout: 'inline' | 'stacked';
}

/**
 * Shared favorite-track summary block used inside the reveal card (`inline`)
 * and the no-reviews closed round fallback (`stacked`).
 */
export function RoundFavoriteTrack({
  favoriteTrack,
  heading,
  countLabel,
  layout,
}: RoundFavoriteTrackProps) {
  const displayTitle = formatTrackDisplayTitle(favoriteTrack.title);
  const roundedScore = Math.round(favoriteTrack.averageScore * 10) / 10;

  return (
    <div
      data-testid="round-favorite-track"
      className={[
        'flex flex-wrap items-center justify-between gap-3 border-t border-linha',
        layout === 'inline' ? 'pt-3.5' : 'pt-4',
      ].join(' ')}
    >
      <div className="min-w-0 space-y-0.5">
        {layout === 'inline' ? (
          <p className="text-caption text-encarte">
            <span>{heading}: </span>
            <span className="font-semibold text-papel">{displayTitle}</span>
          </p>
        ) : (
          <>
            <p className="text-caption font-semibold text-encarte">{heading}</p>
            <p className="break-words text-body font-semibold text-papel">{displayTitle}</p>
          </>
        )}
        <p className="text-caption tabular-nums text-encarte">{countLabel}</p>
      </div>

      <Score
        value={roundedScore}
        size={layout === 'inline' ? 'sm' : 'md'}
        tone="contraponto"
        className="shrink-0"
      />
    </div>
  );
}
