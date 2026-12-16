export const SEARCH_QUERY_MAX_LENGTH = 60;

/**
 * Strips combining diacritical marks (accents) from a string.
 */
export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normalizes a people search query: trims, removes leading "@", collapses whitespace, and caps length.
 */
export function normalizeSearchQuery(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }

  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, ' ')
    .slice(0, SEARCH_QUERY_MAX_LENGTH)
    .trim();
}

/**
 * Escapes SQL LIKE/ILIKE wildcard characters (`\`, `%`, `_`) using `\` as the escape character.
 */
export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/** Lowercase, accent-free, punctuation-free text for loose name comparisons. */
export function normalizeMatchText(value: string): string {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Artists need some audience to jump above albums (filters tribute/namesake noise). */
export const ARTIST_MATCH_MIN_FANS = 5000;
/** A second artist is only shown when it is at least this fraction as popular as the first. */
export const ARTIST_MATCH_SECOND_RATIO = 0.1;
export const ARTIST_MATCH_MAX = 2;

export interface ArtistMatchCandidate {
  name: string;
  fans: number;
}

export interface AlbumMatchContext {
  title: string;
  artist: string;
}

function tokens(value: string): string[] {
  return value.split(' ').filter(Boolean);
}

/** Every query token is a prefix of some name token ("caetano" → "Caetano Veloso"). */
function queryPrefixesName(queryTokens: string[], nameTokens: string[]): boolean {
  return queryTokens.every((q) => nameTokens.some((n) => n.startsWith(q)));
}

/** The whole artist name appears as consecutive tokens in the query ("discovery daft punk"). */
function queryContainsName(queryTokens: string[], nameTokens: string[]): boolean {
  if (nameTokens.length === 0 || nameTokens.length > queryTokens.length) {
    return false;
  }
  for (let start = 0; start + nameTokens.length <= queryTokens.length; start += 1) {
    if (nameTokens.every((token, offset) => queryTokens[start + offset] === token)) {
      return true;
    }
  }
  return false;
}

/**
 * Picks which Deezer artist results deserve to appear ABOVE album results for a search.
 * An artist qualifies when its name matches the query (prefix of its words, or fully contained in
 * the query), it has a real audience, and the query isn't simply the exact title of one of the top
 * albums by someone else (searching "Blonde" means Frank Ocean's album, not the band Blonde).
 * Deezer's relevance order is preserved; at most {@link ARTIST_MATCH_MAX} are returned.
 */
export function pickSearchArtistMatches<T extends ArtistMatchCandidate>(
  query: string,
  artists: readonly T[],
  topAlbums: readonly AlbumMatchContext[] = [],
): T[] {
  const normalizedQuery = normalizeMatchText(query);
  if (normalizedQuery.length < 2) {
    return [];
  }
  const queryTokens = tokens(normalizedQuery);

  const exactTitleAlbums = topAlbums
    .slice(0, 3)
    .filter((album) => normalizeMatchText(album.title) === normalizedQuery)
    .map((album) => normalizeMatchText(album.artist));

  const picked: T[] = [];
  for (const artist of artists) {
    if (picked.length >= ARTIST_MATCH_MAX) {
      break;
    }
    const normalizedName = normalizeMatchText(artist.name);
    const nameTokens = tokens(normalizedName);
    if (nameTokens.length === 0 || artist.fans < ARTIST_MATCH_MIN_FANS) {
      continue;
    }
    const matches =
      normalizedName === normalizedQuery ||
      queryPrefixesName(queryTokens, nameTokens) ||
      queryContainsName(queryTokens, nameTokens);
    if (!matches) {
      continue;
    }
    if (exactTitleAlbums.some((albumArtist) => albumArtist !== normalizedName)) {
      continue;
    }
    const first = picked[0];
    if (first && artist.fans < first.fans * ARTIST_MATCH_SECOND_RATIO) {
      continue;
    }
    picked.push(artist);
  }
  return picked;
}
