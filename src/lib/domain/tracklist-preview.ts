export const TRACKLIST_PREVIEW_COUNT = 5;
export const TRACKLIST_FULL_THRESHOLD = 6;

export function shouldTruncateTracklist(totalTracks: number): boolean {
  return totalTracks > TRACKLIST_FULL_THRESHOLD;
}

export function shouldAutoExpandTracklist(
  tracks: readonly { id: string }[],
  highlightTrackId: string | null,
): boolean {
  if (!highlightTrackId || !shouldTruncateTracklist(tracks.length)) {
    return false;
  }
  const index = tracks.findIndex((track) => track.id === highlightTrackId);
  return index >= TRACKLIST_PREVIEW_COUNT;
}

export function getVisibleTracks<T extends { id: string }>(
  tracks: readonly T[],
  expanded: boolean,
): { visible: T[]; hiddenCount: number; isTruncated: boolean } {
  if (expanded || !shouldTruncateTracklist(tracks.length)) {
    return {
      visible: [...tracks],
      hiddenCount: 0,
      isTruncated: false,
    };
  }

  return {
    visible: tracks.slice(0, TRACKLIST_PREVIEW_COUNT),
    hiddenCount: tracks.length - TRACKLIST_PREVIEW_COUNT,
    isTruncated: true,
  };
}
