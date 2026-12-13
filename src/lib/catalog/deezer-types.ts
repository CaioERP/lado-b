import {
  extractDeezerError as rawExtractDeezerError,
  mapDeezerAlbumBundle as rawMapDeezerAlbumBundle,
  mapDeezerSearchResponse as rawMapDeezerSearchResponse,
  parseReleaseYear as rawParseReleaseYear,
  pickDeezerCoverUrl as rawPickDeezerCoverUrl,
  slugifyDeezerGenre as rawSlugifyDeezerGenre,
} from './deezer-mapper.mjs';

export interface DeezerErrorPayload {
  code: number | null;
  type: string;
  message: string;
}

export interface DeezerAlbumSearchItem {
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  trackCount: number;
  deezerUrl: string;
}

export interface DeezerTrackItem {
  discNumber: number;
  position: number;
  title: string;
  durationS: number | null;
}

export interface DeezerBroadGenreItem {
  slug: string;
  name: string;
  source: 'deezer';
}

export interface DeezerAlbumBundle {
  deezerId: number;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  trackCount: number;
  deezerUrl: string;
  tracks: DeezerTrackItem[];
  genres: DeezerBroadGenreItem[];
}

export function parseReleaseYear(releaseDate: unknown): number | null {
  return rawParseReleaseYear(releaseDate);
}

export function pickDeezerCoverUrl(raw: Record<string, unknown>): string | null {
  return rawPickDeezerCoverUrl(raw);
}

export function extractDeezerError(payload: unknown): DeezerErrorPayload | null {
  return rawExtractDeezerError(payload);
}

export function slugifyDeezerGenre(name: string): string {
  return rawSlugifyDeezerGenre(name);
}

export function mapDeezerSearchResponse(payload: unknown): DeezerAlbumSearchItem[] {
  return rawMapDeezerSearchResponse(payload);
}

export function mapDeezerAlbumBundle(
  albumPayload: unknown,
  tracksPayload: unknown,
): DeezerAlbumBundle | null {
  return rawMapDeezerAlbumBundle(albumPayload, tracksPayload) as DeezerAlbumBundle | null;
}
