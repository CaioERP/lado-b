export const SEARCH_QUERY_MAX_LENGTH = 60;
export const UNIFIED_SEARCH_QUERY_MAX_LENGTH = 80;

export type SearchTab = 'tudo' | 'albuns' | 'musicas' | 'pessoas';
export type SearchSectionKey = 'artist' | 'albums' | 'songs' | 'people';

export function parseSearchTab(raw: string | string[] | null | undefined): SearchTab {
  const first = Array.isArray(raw) ? raw[0] : raw;
  const value = (first ?? '').trim().toLowerCase();
  if (value === 'albuns' || value === 'musicas' || value === 'pessoas') {
    return value;
  }
  return 'tudo';
}

export function normalizeUnifiedSearchQuery(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  return raw.trim().replace(/\s+/g, ' ').slice(0, UNIFIED_SEARCH_QUERY_MAX_LENGTH).trim();
}

export function isHandleOnlySearch(query: string): boolean {
  return query.trimStart().startsWith('@');
}

export function buildSearchHref(
  tab: SearchTab,
  query: string,
  groupId?: string | null,
  roundId?: string | null,
): string {
  const params = new URLSearchParams();
  if (groupId) {
    params.set('grupo', groupId);
    if (roundId) {
      params.set('rodada', roundId);
    }
  } else if (tab !== 'tudo') {
    params.set('tipo', tab);
  }
  const normalizedQuery = normalizeUnifiedSearchQuery(query);
  if (normalizedQuery) {
    params.set('q', normalizedQuery);
  }
  const qs = params.toString();
  return qs ? `/buscar?${qs}` : '/buscar';
}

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

function editDistanceWithin(a: string, b: string, maxDist: number): boolean {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) {
    return false;
  }
  if (a === b) {
    return true;
  }

  let prev = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0]!;
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j += 1) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      curr[j] = val;
      if (val < rowMin) {
        rowMin = val;
      }
    }
    if (rowMin > maxDist) {
      return false;
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[lenB]! <= maxDist;
}

function maxTypoDistance(tokenLength: number): number {
  if (tokenLength >= 8) {
    return 2;
  }
  if (tokenLength >= 4) {
    return 1;
  }
  return 0;
}

function queryTokenMatchesCandidate(qToken: string, candidate: string): boolean {
  if (!qToken || !candidate) {
    return false;
  }
  if (candidate.startsWith(qToken)) {
    return true;
  }
  const maxDist = maxTypoDistance(qToken.length);
  if (maxDist > 0 && editDistanceWithin(qToken, candidate, maxDist)) {
    return true;
  }
  return false;
}

/**
 * Checks whether a catalog result is loosely similar to the search query:
 * at least half of the query words match a title/artist word (by prefix or small typo),
 * also comparing without spaces (e.g. "ac/dc" vs "acdc").
 * Queries or results that normalize to empty (non-Latin scripts, symbols) count as similar.
 */
export function isSimilarResult(
  query: string,
  fields: readonly (string | null | undefined)[],
): boolean {
  const normalizedQuery = normalizeMatchText(query);
  const queryTokens = tokens(normalizedQuery);
  if (queryTokens.length === 0) {
    return true;
  }

  const fieldCandidates = new Set<string>();
  let hasAnyFieldToken = false;

  for (const field of fields) {
    if (!field) {
      continue;
    }
    const fieldTokens = tokens(normalizeMatchText(field));
    if (fieldTokens.length === 0) {
      continue;
    }
    hasAnyFieldToken = true;
    for (const token of fieldTokens) {
      fieldCandidates.add(token);
    }
    if (fieldTokens.length > 1) {
      fieldCandidates.add(fieldTokens.join(''));
    }
  }

  if (!hasAnyFieldToken) {
    return true;
  }

  const candidateList = Array.from(fieldCandidates);
  const queryJoined = queryTokens.join('');
  if (
    queryTokens.length > 1 &&
    candidateList.some((candidate) => queryTokenMatchesCandidate(queryJoined, candidate))
  ) {
    return true;
  }

  let matchedCount = 0;
  for (const qToken of queryTokens) {
    if (candidateList.some((candidate) => queryTokenMatchesCandidate(qToken, candidate))) {
      matchedCount += 1;
    }
  }

  return matchedCount * 2 >= queryTokens.length;
}

export interface SongDedupeCandidate {
  title: string;
  artist: string;
}

function normalizeSongKeyPart(value: string): string {
  const normalized = normalizeMatchText(value);
  return normalized || value.trim().toLowerCase();
}

/**
 * Removes duplicate entries of the same song by the same artist (e.g. album vs compilation/single),
 * preserving Deezer's relevance order.
 */
export function dedupeSongs<T extends SongDedupeCandidate>(
  songs: readonly T[],
  normalizeTitle: (title: string) => string = (title) => title,
): T[] {
  const seen = new Set<string>();
  const deduped: T[] = [];

  for (const song of songs) {
    const cleanTitle = normalizeTitle(song.title);
    const key = `${normalizeSongKeyPart(cleanTitle)}::${normalizeSongKeyPart(song.artist)}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(song);
  }

  return deduped;
}

export interface SearchSectionOrderInput {
  query: string;
  artistCount: number;
  albums: readonly { title: string }[];
  songs: readonly { title: string }[];
  people: readonly { displayName: string; username: string }[];
  normalizeSongTitle?: (title: string) => string;
}

export interface SearchSectionOrderResult {
  order: SearchSectionKey[];
  peopleFirst: boolean;
  songsBeforeAlbums: boolean;
}

/**
 * Orders non-empty sections for the "Tudo" search view:
 * - `@query` shows only people.
 * - Exact person name/@username match puts people first.
 * - Exact song title match in the top 3 songs (with no exact album title match) puts songs before albums.
 * - Default order: artist, albums, songs, people.
 */
export function orderSearchSections(input: SearchSectionOrderInput): SearchSectionOrderResult {
  if (isHandleOnlySearch(input.query)) {
    return {
      order: input.people.length > 0 ? ['people'] : [],
      peopleFirst: input.people.length > 0,
      songsBeforeAlbums: false,
    };
  }

  const normalizedQuery = normalizeMatchText(input.query);
  const peopleFirst =
    normalizedQuery.length > 0 &&
    input.people.some(
      (person) =>
        normalizeMatchText(person.displayName) === normalizedQuery ||
        normalizeMatchText(person.username) === normalizedQuery,
    );

  const normalizeSongTitle = input.normalizeSongTitle ?? ((title: string) => title);
  const hasExactSongTitle =
    normalizedQuery.length > 0 &&
    input.songs
      .slice(0, 3)
      .some(
        (song) =>
          normalizeMatchText(normalizeSongTitle(song.title)) === normalizedQuery ||
          normalizeMatchText(song.title) === normalizedQuery,
      );
  const hasExactAlbumTitle =
    normalizedQuery.length > 0 &&
    input.albums.some((album) => normalizeMatchText(album.title) === normalizedQuery);
  const songsBeforeAlbums = hasExactSongTitle && !hasExactAlbumTitle;

  const baseOrder: SearchSectionKey[] = peopleFirst
    ? songsBeforeAlbums
      ? ['people', 'artist', 'songs', 'albums']
      : ['people', 'artist', 'albums', 'songs']
    : songsBeforeAlbums
      ? ['artist', 'songs', 'albums', 'people']
      : ['artist', 'albums', 'songs', 'people'];

  const nonEmpty: Record<SearchSectionKey, boolean> = {
    artist: input.artistCount > 0,
    albums: input.albums.length > 0,
    songs: input.songs.length > 0,
    people: input.people.length > 0,
  };

  return {
    order: baseOrder.filter((section) => nonEmpty[section]),
    peopleFirst,
    songsBeforeAlbums,
  };
}
