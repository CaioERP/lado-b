import { hashString } from './hash';

export interface CoverPlaceholderTone {
  readonly background: string;
  readonly groove: string;
  readonly center: string;
}

const DEFAULT_COVER_TONE: CoverPlaceholderTone = {
  background: '#1F1F1C',
  groove: '#2D2D28',
  center: '#3A3934',
};

/**
 * Neutral dark tones for missing album covers so the interface stays neutral when artwork is absent.
 */
export const COVER_PLACEHOLDER_TONES: readonly CoverPlaceholderTone[] = [
  DEFAULT_COVER_TONE,
  { background: '#23221F', groove: '#32302B', center: '#403E38' },
  { background: '#1D1E1C', groove: '#2B2C29', center: '#383A35' },
  { background: '#242321', groove: '#33312E', center: '#42403B' },
  { background: '#1E1D1B', groove: '#2C2B27', center: '#3A3833' },
  { background: '#22221E', groove: '#30302A', center: '#3E3E37' },
] as const;

/**
 * Deterministically picks a neutral placeholder tone for a cover without an image URL.
 */
export function getCoverPlaceholderTone(seed: string): CoverPlaceholderTone {
  const normalized = seed.trim().toLowerCase();
  if (!normalized) {
    return DEFAULT_COVER_TONE;
  }

  const index = hashString(normalized) % COVER_PLACEHOLDER_TONES.length;
  return COVER_PLACEHOLDER_TONES[index] ?? DEFAULT_COVER_TONE;
}
