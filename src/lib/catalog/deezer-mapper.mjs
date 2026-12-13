/**
 * Pure Deezer API response mappers shared between the Next.js server catalog layer
 * and the Node seed script (`scripts/db/seed.mjs`).
 */

/**
 * Extracts a 4-digit year in [1900, 2100] from a Deezer `release_date` (e.g. "2016-08-20").
 * @param {unknown} releaseDate
 * @returns {number | null}
 */
export function parseReleaseYear(releaseDate) {
  if (typeof releaseDate !== 'string') {
    return null;
  }

  const match = releaseDate.trim().match(/^(\d{4})/);
  if (!match) {
    return null;
  }

  const year = Number.parseInt(match[1], 10);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return null;
  }

  return year;
}

/**
 * Picks the highest-resolution HTTPS cover URL available from a Deezer album object.
 * @param {Record<string, unknown>} raw
 * @returns {string | null}
 */
export function pickDeezerCoverUrl(raw) {
  const candidates = [raw.cover_xl, raw.cover_big, raw.cover_medium, raw.cover, raw.cover_small];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string') {
      continue;
    }

    const trimmed = candidate.trim();
    if (!trimmed) {
      continue;
    }

    if (trimmed.startsWith('https://')) {
      return trimmed;
    }

    if (trimmed.startsWith('http://')) {
      return `https://${trimmed.slice('http://'.length)}`;
    }
  }

  return null;
}

/**
 * Checks if a Deezer JSON payload contains an API error object (Deezer often returns HTTP 200 with `{ error }`).
 * @param {unknown} payload
 * @returns {{ code: number | null; type: string; message: string } | null}
 */
export function extractDeezerError(payload) {
  if (!payload || typeof payload !== 'object' || !('error' in payload)) {
    return null;
  }

  const err = /** @type {Record<string, unknown>} */ (payload).error;
  if (!err || typeof err !== 'object') {
    return null;
  }

  const errObj = /** @type {Record<string, unknown>} */ (err);
  const code = typeof errObj.code === 'number' ? errObj.code : null;
  const type = typeof errObj.type === 'string' ? errObj.type : 'DeezerError';
  const message = typeof errObj.message === 'string' ? errObj.message : 'Erro desconhecido no Deezer';

  return { code, type, message };
}

/**
 * Converts a Deezer genre name into a DB-safe lowercase ASCII slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
 * @param {string} name
 * @returns {string}
 */
export function slugifyDeezerGenre(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Maps a Deezer `/search/album` payload to clean album search items.
 * @param {unknown} payload
 */
export function mapDeezerSearchResponse(payload) {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const data = /** @type {Record<string, unknown>} */ (payload).data;
  if (!Array.isArray(data)) {
    return [];
  }

  const seenIds = new Set();
  const items = [];

  for (const entry of data) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const row = /** @type {Record<string, unknown>} */ (entry);
    const deezerId = typeof row.id === 'number' ? row.id : Number(row.id);
    if (!Number.isSafeInteger(deezerId) || deezerId <= 0 || seenIds.has(deezerId)) {
      continue;
    }

    const title = typeof row.title === 'string' ? row.title.trim() : '';
    const artistObj =
      row.artist && typeof row.artist === 'object'
        ? /** @type {Record<string, unknown>} */ (row.artist)
        : null;
    const artist = artistObj && typeof artistObj.name === 'string' ? artistObj.name.trim() : '';

    if (!title || !artist) {
      continue;
    }

    seenIds.add(deezerId);

    const trackCountRaw = typeof row.nb_tracks === 'number' ? row.nb_tracks : 0;
    const trackCount = Number.isInteger(trackCountRaw) && trackCountRaw >= 0 ? trackCountRaw : 0;
    const deezerUrl =
      typeof row.link === 'string' && row.link.trim().startsWith('http')
        ? row.link.trim().replace(/^http:\/\//, 'https://')
        : `https://www.deezer.com/album/${deezerId}`;

    items.push({
      deezerId,
      title,
      artist,
      year: parseReleaseYear(row.release_date),
      coverUrl: pickDeezerCoverUrl(row),
      trackCount,
      deezerUrl,
    });
  }

  return items;
}

/**
 * Maps Deezer `/album/{id}` + `/album/{id}/tracks?limit=500` payloads into a normalized album bundle.
 * @param {unknown} albumPayload
 * @param {unknown} tracksPayload
 */
export function mapDeezerAlbumBundle(albumPayload, tracksPayload) {
  if (!albumPayload || typeof albumPayload !== 'object') {
    return null;
  }

  const row = /** @type {Record<string, unknown>} */ (albumPayload);
  const deezerId = typeof row.id === 'number' ? row.id : Number(row.id);
  if (!Number.isSafeInteger(deezerId) || deezerId <= 0) {
    return null;
  }

  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const artistObj =
    row.artist && typeof row.artist === 'object'
      ? /** @type {Record<string, unknown>} */ (row.artist)
      : null;
  const artist = artistObj && typeof artistObj.name === 'string' ? artistObj.name.trim() : '';

  if (!title || !artist) {
    return null;
  }

  // Prefer dedicated /tracks response, fall back to embedded album.tracks.data if needed.
  const tracksRoot =
    tracksPayload && typeof tracksPayload === 'object' && Array.isArray(/** @type {Record<string, unknown>} */ (tracksPayload).data)
      ? /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (tracksPayload).data)
      : row.tracks &&
          typeof row.tracks === 'object' &&
          Array.isArray(/** @type {Record<string, unknown>} */ (row.tracks).data)
        ? /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (row.tracks).data)
        : [];

  /** @type {Map<string, boolean>} */
  const usedSlots = new Map();
  /** @type {Map<number, number>} */
  const maxPosByDisc = new Map();
  const tracks = [];

  for (let i = 0; i < tracksRoot.length; i += 1) {
    const rawTrack = tracksRoot[i];
    if (!rawTrack || typeof rawTrack !== 'object') {
      continue;
    }

    const t = /** @type {Record<string, unknown>} */ (rawTrack);
    const trackTitle = typeof t.title === 'string' ? t.title.trim() : '';
    if (!trackTitle) {
      continue;
    }

    const rawDisc = typeof t.disk_number === 'number' ? t.disk_number : Number(t.disk_number);
    const discNumber = Number.isInteger(rawDisc) && rawDisc >= 1 && rawDisc <= 99 ? rawDisc : 1;

    const currentMax = maxPosByDisc.get(discNumber) ?? 0;
    const rawPos =
      typeof t.track_position === 'number' ? t.track_position : Number(t.track_position);
    let position =
      Number.isInteger(rawPos) && rawPos >= 1 && rawPos <= 999 ? rawPos : currentMax + 1;

    while (usedSlots.has(`${discNumber}:${position}`)) {
      position += 1;
    }

    usedSlots.set(`${discNumber}:${position}`, true);
    maxPosByDisc.set(discNumber, Math.max(currentMax, position));

    const rawDuration = typeof t.duration === 'number' ? t.duration : Number(t.duration);
    const durationS =
      Number.isFinite(rawDuration) && rawDuration >= 0 ? Math.round(rawDuration) : null;

    tracks.push({
      discNumber,
      position,
      title: trackTitle,
      durationS,
    });
  }

  tracks.sort((a, b) => a.discNumber - b.discNumber || a.position - b.position);

  const rawGenres =
    row.genres &&
    typeof row.genres === 'object' &&
    Array.isArray(/** @type {Record<string, unknown>} */ (row.genres).data)
      ? /** @type {unknown[]} */ (/** @type {Record<string, unknown>} */ (row.genres).data)
      : [];

  const seenGenreSlugs = new Set();
  const genres = [];

  for (const g of rawGenres) {
    if (!g || typeof g !== 'object') {
      continue;
    }

    const genreObj = /** @type {Record<string, unknown>} */ (g);
    const name = typeof genreObj.name === 'string' ? genreObj.name.trim() : '';
    if (!name) {
      continue;
    }

    const slug = slugifyDeezerGenre(name);
    if (!slug || seenGenreSlugs.has(slug)) {
      continue;
    }

    seenGenreSlugs.add(slug);
    genres.push({ slug, name, source: 'deezer' });
  }

  const nbTracksRaw = typeof row.nb_tracks === 'number' ? row.nb_tracks : 0;
  const trackCount =
    tracks.length > 0
      ? tracks.length
      : Number.isInteger(nbTracksRaw) && nbTracksRaw >= 0
        ? nbTracksRaw
        : 0;

  const deezerUrl =
    typeof row.link === 'string' && row.link.trim().startsWith('http')
      ? row.link.trim().replace(/^http:\/\//, 'https://')
      : `https://www.deezer.com/album/${deezerId}`;

  return {
    deezerId,
    title,
    artist,
    year: parseReleaseYear(row.release_date),
    coverUrl: pickDeezerCoverUrl(row),
    trackCount,
    deezerUrl,
    tracks,
    genres,
  };
}
