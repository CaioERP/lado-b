import 'server-only';

import {
  buildReleaseGroupQuery,
  lookupMusicBrainzReleaseGroup,
  matchArtistCredit,
  matchReleaseGroupTitle,
  MUSICBRAINZ_USER_AGENT,
  normalizeCatalogText,
  parseMusicBrainzYear,
  selectBestMusicBrainzReleaseGroup,
  stripEditionSuffixes,
} from './musicbrainz-core.mjs';

export interface MusicBrainzReleaseGroupCandidate {
  id?: unknown;
  score?: unknown;
  title?: unknown;
  'primary-type'?: unknown;
  'secondary-types'?: unknown;
  'first-release-date'?: unknown;
  'artist-credit'?: unknown;
}

export interface MusicBrainzOriginalYearMatch {
  originalYear: number;
  releaseGroupId: string;
}

export type MusicBrainzLookupStatusResult =
  | { status: 'matched'; originalYear: number; releaseGroupId: string }
  | { status: 'not_found' }
  | { status: 'error' };

export {
  buildReleaseGroupQuery,
  matchArtistCredit,
  matchReleaseGroupTitle,
  MUSICBRAINZ_USER_AGENT,
  normalizeCatalogText,
  parseMusicBrainzYear,
  selectBestMusicBrainzReleaseGroup,
  stripEditionSuffixes,
};

/**
 * Looks up the original release year and MusicBrainz release-group ID for an album.
 * Serialized to max 1 req/s, 4s timeout, never throws (returns `null` on any failure or ambiguity).
 */
export async function lookupMusicBrainzOriginalYear(
  artist: string,
  title: string,
): Promise<MusicBrainzOriginalYearMatch | null> {
  const result = await lookupMusicBrainzReleaseGroup(artist, title);
  if (result.status !== 'matched') {
    return null;
  }

  return {
    originalYear: result.originalYear,
    releaseGroupId: result.releaseGroupId,
  };
}

/**
 * Same lookup as `lookupMusicBrainzOriginalYear`, preserving the distinction between a
 * confirmed no-match (`not_found`) and a transient network/upstream error (`error`).
 */
export async function lookupMusicBrainzOriginalYearWithStatus(
  artist: string,
  title: string,
): Promise<MusicBrainzLookupStatusResult> {
  return lookupMusicBrainzReleaseGroup(artist, title);
}
