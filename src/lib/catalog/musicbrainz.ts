import 'server-only';

import {
  buildReleaseGroupQuery,
  lookupMusicBrainzArtistCatalog as rawLookupMusicBrainzArtistCatalog,
  lookupMusicBrainzReleaseGroup,
  matchArtistCredit,
  matchReleaseGroupTitle,
  MUSICBRAINZ_USER_AGENT,
  normalizeCatalogText,
  parseMusicBrainzYear,
  pickBestMusicBrainzArtistId,
  selectBestMusicBrainzReleaseGroup,
  stripEditionSuffixes,
} from './musicbrainz-core.mjs';
import type { ArtistCatalogRelease } from '@/lib/domain/artist';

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

export type MusicBrainzArtistCatalogResult =
  | {
      status: 'ready';
      musicbrainzArtistId: string;
      releases: ArtistCatalogRelease[];
    }
  | { status: 'not_found' }
  | { status: 'error' };

export {
  buildReleaseGroupQuery,
  matchArtistCredit,
  matchReleaseGroupTitle,
  MUSICBRAINZ_USER_AGENT,
  normalizeCatalogText,
  parseMusicBrainzYear,
  pickBestMusicBrainzArtistId,
  selectBestMusicBrainzReleaseGroup,
  stripEditionSuffixes,
};

export interface MusicBrainzRequestOptions {
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/**
 * Looks up the original release year and MusicBrainz release-group ID for an album.
 * Serialized to max 1 req/s, 4s timeout, never throws (returns `null` on any failure or ambiguity).
 */
export async function lookupMusicBrainzOriginalYear(
  artist: string,
  title: string,
  options?: MusicBrainzRequestOptions,
): Promise<MusicBrainzOriginalYearMatch | null> {
  const result = await lookupMusicBrainzReleaseGroup(artist, title, options);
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
  options?: MusicBrainzRequestOptions,
): Promise<MusicBrainzLookupStatusResult> {
  return lookupMusicBrainzReleaseGroup(artist, title, options);
}

/**
 * Resolves a Deezer artist on MusicBrainz and fetches up to 500 Album/EP release-groups.
 * Respects the 1.1s request serializer, retries 503s (3s/6s/9s) within 60s, and never returns partial pages.
 */
export async function lookupMusicBrainzArtistCatalog(
  input: {
    deezerArtistId: number;
    artistName: string | null;
    deezerAlbumTitles: readonly string[];
  },
  options?: MusicBrainzRequestOptions,
): Promise<MusicBrainzArtistCatalogResult> {
  return rawLookupMusicBrainzArtistCatalog(input, options);
}
