import {
  extractDeezerError as rawExtractDeezerError,
  mapDeezerAlbumBundle as rawMapDeezerAlbumBundle,
  mapDeezerAlbumSummary as rawMapDeezerAlbumSummary,
  mapDeezerArtist as rawMapDeezerArtist,
  mapDeezerArtistSearchResponse as rawMapDeezerArtistSearchResponse,
  mapDeezerArtistAlbums as rawMapDeezerArtistAlbums,
  mapDeezerGenres as rawMapDeezerGenres,
  mapDeezerRelatedArtists as rawMapDeezerRelatedArtists,
  mapDeezerSearchResponse as rawMapDeezerSearchResponse,
  mapDeezerTrackSearchResponse as rawMapDeezerTrackSearchResponse,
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
  deezerId: number | null;
  discNumber: number;
  position: number;
  title: string;
  durationS: number | null;
}

export interface DeezerTrackSearchItem {
  deezerTrackId: number;
  title: string;
  durationS: number | null;
  artist: string;
  albumDeezerId: number;
  albumTitle: string;
  coverUrl: string | null;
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
  artistDeezerId: number | null;
  year: number | null;
  coverUrl: string | null;
  trackCount: number;
  deezerUrl: string;
  tracks: DeezerTrackItem[];
  genres: DeezerBroadGenreItem[];
}

export interface DeezerArtist {
  id: number;
  name: string;
  pictureUrl: string | null;
}

export interface DeezerRelatedArtist {
  id: number;
  name: string;
  nbFan: number;
  pictureUrl: string | null;
}

export interface DeezerArtistAlbum {
  id: number;
  title: string;
  coverUrl: string | null;
  genreId: number | null;
  fans: number;
  year: number | null;
  recordType: string;
}

export interface DeezerGenreEntry {
  id: number;
  name: string;
  slug: string;
}

export interface DeezerAlbumSummary {
  deezerId: number;
  artistDeezerId: number | null;
  artistName: string;
  fans: number;
  genreId: number | null;
  genreSlug: string | null;
  coverUrl: string | null;
  year: number | null;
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

export function mapDeezerTrackSearchResponse(payload: unknown): DeezerTrackSearchItem[] {
  return rawMapDeezerTrackSearchResponse(payload);
}

export function mapDeezerAlbumBundle(
  albumPayload: unknown,
  tracksPayload: unknown,
): DeezerAlbumBundle | null {
  return rawMapDeezerAlbumBundle(albumPayload, tracksPayload) as DeezerAlbumBundle | null;
}

export function mapDeezerArtist(payload: unknown): DeezerArtist | null {
  return rawMapDeezerArtist(payload);
}

export interface DeezerArtistSearchItem extends DeezerArtist {
  fans: number;
}

export function mapDeezerArtistSearchResponse(payload: unknown): DeezerArtistSearchItem[] {
  return rawMapDeezerArtistSearchResponse(payload);
}

export function mapDeezerRelatedArtists(payload: unknown): DeezerRelatedArtist[] {
  return rawMapDeezerRelatedArtists(payload);
}

export function mapDeezerArtistAlbums(payload: unknown): DeezerArtistAlbum[] {
  return rawMapDeezerArtistAlbums(payload);
}

export function mapDeezerGenres(payload: unknown): DeezerGenreEntry[] {
  return rawMapDeezerGenres(payload);
}

export function mapDeezerAlbumSummary(payload: unknown): DeezerAlbumSummary | null {
  return rawMapDeezerAlbumSummary(payload);
}
