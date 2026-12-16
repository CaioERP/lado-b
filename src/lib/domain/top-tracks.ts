export const TOP_TRACKS_SIZE = 5;
export const TOP_TRACKS_MODES = ['auto', 'manual'] as const;
export type TopTracksMode = (typeof TOP_TRACKS_MODES)[number];
export const DEFAULT_TOP_TRACKS_MODE: TopTracksMode = 'auto';

export interface ProfileTopTrackItem {
  position: number;
  trackId: string;
  title: string;
  artist: string;
  albumId: string;
  albumTitle: string;
  coverUrl: string | null;
  score: number | null;
}

export function isTopTracksMode(value: unknown): value is TopTracksMode {
  return value === 'auto' || value === 'manual';
}

export function resolveTopTracksMode(raw: unknown): TopTracksMode {
  return raw === 'manual' ? 'manual' : 'auto';
}
