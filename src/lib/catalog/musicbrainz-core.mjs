/**
 * MusicBrainz WS/2 release-group lookup and conservative album matcher.
 * Shared between the Next.js server catalog layer (`src/lib/catalog/musicbrainz.ts`)
 * and the Node backfill script (`scripts/db/backfill-original-year.mjs`).
 */

const MUSICBRAINZ_API_BASE = 'https://musicbrainz.org/ws/2/release-group';
export const MUSICBRAINZ_USER_AGENT = 'LadoB/0.1 ( https://github.com/ladob-app/lado-b )';
const MUSICBRAINZ_TIMEOUT_MS = 4000;
const MUSICBRAINZ_MIN_INTERVAL_MS = 1100;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EDITION_KEYWORDS_REGEX =
  /\b(remaster(?:ed)?|deluxe|expanded|edition|edicao|anniversary|bonus|reissue|mono|stereo|version|special|collector'?s?|legacy|platinum|complete|explicit|clean|extended|digital|super\s+deluxe|tour\s+edition|international|standard|uk|us|jp|japan|brazil|brasil)\b/i;

const DISQUALIFYING_SECONDARY_TYPES = new Set([
  'Live',
  'Compilation',
  'Remix',
  'DJ-mix',
  'Interview',
  'Spokenword',
  'Audiobook',
  'Demo',
  'Mixtape/Street',
]);

/**
 * Extracts a 4-digit year in [1900, 2100] from a MusicBrainz `first-release-date`
 * string (e.g. "1972", "1972-03", "1972-03-01").
 * @param {unknown} firstReleaseDate
 * @returns {number | null}
 */
export function parseMusicBrainzYear(firstReleaseDate) {
  if (typeof firstReleaseDate !== 'string') {
    return null;
  }

  const match = firstReleaseDate.trim().match(/^(\d{4})(?:-\d{2}(?:-\d{2})?)?$/);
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
 * Normalizes artist/album titles for conservative comparison:
 * strips diacritics, folds case, normalizes apostrophes/ampersands, removes punctuation.
 * @param {string} value
 * @returns {string}
 */
export function normalizeCatalogText(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Strips common reissue/remaster/edition suffixes from an album title while keeping
 * real subtitles intact.
 * @param {string} title
 * @returns {string}
 */
export function stripEditionSuffixes(title) {
  if (typeof title !== 'string') {
    return '';
  }

  let current = title.trim();
  let changed = true;

  while (changed) {
    changed = false;

    const bracketMatch = current.match(/\s*([([][^()[\]]+[)\]])\s*$/);
    if (bracketMatch) {
      const inner = normalizeCatalogText(bracketMatch[1]);
      if (EDITION_KEYWORDS_REGEX.test(inner) || /^\d{4}(\s+mix)?$/.test(inner)) {
        const next = current.slice(0, bracketMatch.index).trim();
        if (next.length > 0) {
          current = next;
          changed = true;
          continue;
        }
      }
    }

    const dashMatch = current.match(/\s+[-–—:]\s+([^-–—:]+)$/);
    if (dashMatch) {
      const tail = normalizeCatalogText(dashMatch[1]);
      if (EDITION_KEYWORDS_REGEX.test(tail)) {
        const next = current.slice(0, dashMatch.index).trim();
        if (next.length > 0) {
          current = next;
          changed = true;
        }
      }
    }
  }

  return current;
}

/**
 * Escapes double quotes and backslashes for a Lucene phrase query.
 * @param {string} value
 * @returns {string}
 */
function escapeLucenePhrase(value) {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ').trim();
}

/**
 * Escapes Lucene query syntax characters for a non-phrase term group.
 * @param {string} value
 * @returns {string}
 */
function escapeLuceneTerms(value) {
  return value
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\b(?:AND|OR|NOT)\b/g, (token) => token.toLowerCase())
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds the MusicBrainz Lucene query for a release-group search.
 * Uses a phrase for the cleaned album title and Lucene term group for the artist
 * so alias/credit variations (e.g. "Jorge Ben Jor" ↔ "Jorge Ben") are still returned
 * for our conservative client-side matcher to validate.
 * @param {string} artist
 * @param {string} title
 * @returns {string}
 */
export function buildReleaseGroupQuery(artist, title) {
  const cleanTitle = escapeLucenePhrase(stripEditionSuffixes(title) || title);
  const artistTerms = escapeLuceneTerms(artist);
  if (artistTerms) {
    return `releasegroup:"${cleanTitle}" AND artist:(${artistTerms})`;
  }
  const cleanArtist = escapeLucenePhrase(artist);
  return `releasegroup:"${cleanTitle}" AND artist:"${cleanArtist}"`;
}

/**
 * Checks whether a normalized shorter multi-word artist name is a whole-word prefix of
 * a longer normalized artist name (e.g. "jorge ben" ↔ "jorge ben jor").
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function isMultiWordPrefixMatch(a, b) {
  if (!a || !b) {
    return false;
  }

  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  const wordCount = shorter.split(' ').length;

  return wordCount >= 2 && longer.startsWith(`${shorter} `);
}

/**
 * Checks whether the candidate's `artist-credit` matches the expected album artist.
 * @param {string} inputArtist
 * @param {unknown} artistCredits
 * @returns {{ matched: boolean; exact: boolean }}
 */
export function matchArtistCredit(inputArtist, artistCredits) {
  const normInput = normalizeCatalogText(inputArtist);
  if (!normInput || !Array.isArray(artistCredits) || artistCredits.length === 0) {
    return { matched: false, exact: false };
  }

  let fullRaw = '';
  /** @type {string[]} */
  const creditNames = [];

  for (const entry of artistCredits) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const credit = /** @type {Record<string, unknown>} */ (entry);
    const artistObj =
      credit.artist && typeof credit.artist === 'object'
        ? /** @type {Record<string, unknown>} */ (credit.artist)
        : null;

    const displayName =
      typeof credit.name === 'string' && credit.name.trim()
        ? credit.name
        : typeof artistObj?.name === 'string'
          ? artistObj.name
          : '';
    const joinPhrase = typeof credit.joinphrase === 'string' ? credit.joinphrase : '';

    fullRaw += `${displayName}${joinPhrase}`;

    if (typeof credit.name === 'string') {
      const normalized = normalizeCatalogText(credit.name);
      if (normalized) {
        creditNames.push(normalized);
      }
    }
    if (typeof artistObj?.name === 'string') {
      const normalized = normalizeCatalogText(artistObj.name);
      if (normalized && !creditNames.includes(normalized)) {
        creditNames.push(normalized);
      }
    }
  }

  const normFull = normalizeCatalogText(fullRaw);
  if (!normFull && creditNames.length === 0) {
    return { matched: false, exact: false };
  }

  if (normFull === normInput) {
    return { matched: true, exact: true };
  }

  if (creditNames.some((name) => name === normInput)) {
    return { matched: true, exact: false };
  }

  // Split input artist on common collaboration separators (e.g. "Milton Nascimento & Lô Borges").
  const inputParts = inputArtist
    .split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\band\b)\s*/i)
    .map((part) => normalizeCatalogText(part))
    .filter((part) => part.length > 0);

  if (inputParts.length > 1) {
    if (inputParts.some((part) => part === normFull || creditNames.includes(part))) {
      return { matched: true, exact: false };
    }
  }

  if (
    isMultiWordPrefixMatch(normInput, normFull) ||
    creditNames.some((name) => isMultiWordPrefixMatch(normInput, name))
  ) {
    return { matched: true, exact: false };
  }

  return { matched: false, exact: false };
}

/**
 * Checks whether the candidate release-group title matches the expected album title
 * conservatively (after normalization and optional edition-suffix stripping).
 * @param {string} inputTitle
 * @param {unknown} candidateTitle
 * @returns {{ matched: boolean; exact: boolean }}
 */
export function matchReleaseGroupTitle(inputTitle, candidateTitle) {
  if (typeof candidateTitle !== 'string') {
    return { matched: false, exact: false };
  }

  const rawInput = normalizeCatalogText(inputTitle);
  const cleanInput = normalizeCatalogText(stripEditionSuffixes(inputTitle));
  const rawCandidate = normalizeCatalogText(candidateTitle);
  const cleanCandidate = normalizeCatalogText(stripEditionSuffixes(candidateTitle));

  if (!rawInput || !rawCandidate) {
    return { matched: false, exact: false };
  }

  if (rawCandidate === rawInput) {
    return { matched: true, exact: true };
  }

  if (
    cleanInput &&
    cleanCandidate &&
    (cleanCandidate === cleanInput || rawCandidate === cleanInput || cleanCandidate === rawInput)
  ) {
    return { matched: true, exact: false };
  }

  return { matched: false, exact: false };
}

/**
 * Checks whether the input album title explicitly asks for a specific secondary type
 * (e.g. a live album or remix album) so we don't penalize that secondary type.
 * @param {string} normalizedInputTitle
 * @param {string} secondaryType
 * @returns {boolean}
 */
function inputRequestsSecondaryType(normalizedInputTitle, secondaryType) {
  switch (secondaryType) {
    case 'Live':
      return /\b(live|ao vivo|acustico|unplugged|mtv|concert|in concert)\b/.test(
        normalizedInputTitle,
      );
    case 'Remix':
      return /\b(remix|remixes|remixed)\b/.test(normalizedInputTitle);
    case 'Compilation':
      return /\b(greatest hits|best of|collection|anthology|compilation|coletanea|essencial|the very best)\b/.test(
        normalizedInputTitle,
      );
    case 'Demo':
      return /\b(demo|demos)\b/.test(normalizedInputTitle);
    case 'Mixtape/Street':
      return /\b(mixtape)\b/.test(normalizedInputTitle);
    default:
      return false;
  }
}

/**
 * @typedef {{
 *   id?: unknown;
 *   score?: unknown;
 *   title?: unknown;
 *   'primary-type'?: unknown;
 *   'secondary-types'?: unknown;
 *   'first-release-date'?: unknown;
 *   'artist-credit'?: unknown;
 * }} MusicBrainzReleaseGroupCandidate
 */

/**
 * @typedef {{
 *   releaseGroupId: string;
 *   originalYear: number;
 * }} MusicBrainzOriginalYearMatch
 */

/**
 * Conservatively picks the best matching MusicBrainz release-group from a search response.
 * - Requires both artist and normalized title to match.
 * - Prefers primary-type `Album` (and studio albums over live/compilation/remix unless requested).
 * - Skips (returns `null`) if no valid `first-release-date` exists or if top candidates disagree
 *   on release year without a clear winner.
 *
 * @param {{ artist: string; title: string }} input
 * @param {readonly MusicBrainzReleaseGroupCandidate[]} releaseGroups
 * @returns {MusicBrainzOriginalYearMatch | null}
 */
export function selectBestMusicBrainzReleaseGroup(input, releaseGroups) {
  if (!input || !Array.isArray(releaseGroups) || releaseGroups.length === 0) {
    return null;
  }

  const normInputTitle = normalizeCatalogText(input.title);
  if (!normInputTitle || !normalizeCatalogText(input.artist)) {
    return null;
  }

  /**
   * @type {Array<{
   *   id: string;
   *   year: number;
   *   tier: number;
   *   exactArtist: boolean;
   *   exactTitle: boolean;
   *   mbScore: number;
   * }>}
   */
  const eligible = [];

  for (const item of releaseGroups) {
    if (!item || typeof item !== 'object') {
      continue;
    }

    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!UUID_REGEX.test(id)) {
      continue;
    }

    const year = parseMusicBrainzYear(item['first-release-date']);
    if (year === null) {
      continue;
    }

    const titleMatch = matchReleaseGroupTitle(input.title, item.title);
    if (!titleMatch.matched) {
      continue;
    }

    const artistMatch = matchArtistCredit(input.artist, item['artist-credit']);
    if (!artistMatch.matched) {
      continue;
    }

    const primaryType = typeof item['primary-type'] === 'string' ? item['primary-type'] : '';
    const secondaryTypes = Array.isArray(item['secondary-types'])
      ? item['secondary-types'].filter((t) => typeof t === 'string')
      : [];

    const hasDisqualifyingSecondary = secondaryTypes.some(
      (st) =>
        DISQUALIFYING_SECONDARY_TYPES.has(st) && !inputRequestsSecondaryType(normInputTitle, st),
    );

    let tier = 0;
    if (primaryType === 'Album') {
      tier = hasDisqualifyingSecondary ? 2 : 3;
    } else if (primaryType === 'EP' && !hasDisqualifyingSecondary) {
      tier = 1;
    } else {
      // Skip singles, broadcasts, and unknown primary types conservatively.
      continue;
    }

    const rawScore = Number(item.score);
    const mbScore = Number.isFinite(rawScore) ? rawScore : 0;

    eligible.push({
      id,
      year,
      tier,
      exactArtist: artistMatch.exact,
      exactTitle: titleMatch.exact,
      mbScore,
    });
  }

  if (eligible.length === 0) {
    return null;
  }

  const maxTier = eligible.reduce((max, c) => (c.tier > max ? c.tier : max), 0);
  let pool = eligible.filter((c) => c.tier === maxTier);

  /**
   * @param {typeof pool} candidates
   */
  function pickHighestRanked(candidates) {
    const sorted = [...candidates].sort((a, b) => {
      if (a.exactArtist !== b.exactArtist) {
        return a.exactArtist ? -1 : 1;
      }
      if (a.exactTitle !== b.exactTitle) {
        return a.exactTitle ? -1 : 1;
      }
      if (a.mbScore !== b.mbScore) {
        return b.mbScore - a.mbScore;
      }
      return a.year - b.year;
    });
    const top = sorted[0];
    return top ? { releaseGroupId: top.id, originalYear: top.year } : null;
  }

  const distinctYears = new Set(pool.map((c) => c.year));
  if (distinctYears.size === 1) {
    return pickHighestRanked(pool);
  }

  // Try narrowing to exact full-artist matches first.
  const exactArtistPool = pool.filter((c) => c.exactArtist);
  if (exactArtistPool.length > 0) {
    pool = exactArtistPool;
    if (new Set(pool.map((c) => c.year)).size === 1) {
      return pickHighestRanked(pool);
    }
  }

  // Try narrowing to exact raw-title matches next.
  const exactTitlePool = pool.filter((c) => c.exactTitle);
  if (exactTitlePool.length > 0) {
    pool = exactTitlePool;
    if (new Set(pool.map((c) => c.year)).size === 1) {
      return pickHighestRanked(pool);
    }
  }

  // Still multiple distinct years: only accept if the top scorer beats every conflicting year
  // by a clear margin (>= 15 points) and has a high absolute score (>= 85).
  const byScore = [...pool].sort((a, b) => b.mbScore - a.mbScore);
  const leader = byScore[0];
  const bestOtherYear = byScore.find((c) => c.year !== leader.year);

  if (leader && bestOtherYear && leader.mbScore >= 85 && leader.mbScore - bestOtherYear.mbScore >= 15) {
    return {
      releaseGroupId: leader.id,
      originalYear: leader.year,
    };
  }

  // Ambiguous: multiple plausible release groups with different years.
  return null;
}

// In-process serializer enforcing max 1 request/second to MusicBrainz WS/2.
let rateLimitChain = Promise.resolve();
let nextAllowedAtMs = 0;

/**
 * Serializes MusicBrainz requests in-process with at least `MUSICBRAINZ_MIN_INTERVAL_MS`
 * between request starts.
 * @template T
 * @param {() => Promise<T>} task
 * @returns {Promise<T>}
 */
function enqueueMusicBrainzRequest(task) {
  const run = rateLimitChain.then(async () => {
    const waitMs = nextAllowedAtMs - Date.now();
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    try {
      return await task();
    } finally {
      nextAllowedAtMs = Date.now() + MUSICBRAINZ_MIN_INTERVAL_MS;
    }
  });

  rateLimitChain = run.then(
    () => undefined,
    () => undefined,
  );

  return run;
}

/**
 * @typedef {
 *   | { status: 'matched'; originalYear: number; releaseGroupId: string }
 *   | { status: 'not_found' }
 *   | { status: 'error' }
 * } MusicBrainzLookupStatusResult
 */

/**
 * Queries MusicBrainz WS/2 release-group search at <= 1 req/s with a 4s timeout.
 * Never throws; returns a discriminated status so callers can distinguish confirmed
 * no-match (`not_found`) from transient failures (`error`).
 *
 * @param {string} artist
 * @param {string} title
 * @returns {Promise<MusicBrainzLookupStatusResult>}
 */
export async function lookupMusicBrainzReleaseGroup(artist, title) {
  const cleanArtist = typeof artist === 'string' ? artist.trim() : '';
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanArtist || !cleanTitle) {
    return { status: 'not_found' };
  }

  const query = buildReleaseGroupQuery(cleanArtist, cleanTitle);
  const params = new URLSearchParams({
    query,
    fmt: 'json',
    limit: '10',
  });
  const url = `${MUSICBRAINZ_API_BASE}?${params.toString()}`;

  try {
    return await enqueueMusicBrainzRequest(async () => {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': MUSICBRAINZ_USER_AGENT,
        },
        signal: AbortSignal.timeout(MUSICBRAINZ_TIMEOUT_MS),
        cache: 'no-store',
      });

      if (!response.ok) {
        return { status: 'error' };
      }

      /** @type {unknown} */
      const payload = await response.json();
      if (!payload || typeof payload !== 'object') {
        return { status: 'error' };
      }

      const rawGroups = /** @type {Record<string, unknown>} */ (payload)['release-groups'];
      if (!Array.isArray(rawGroups)) {
        return { status: 'not_found' };
      }

      const match = selectBestMusicBrainzReleaseGroup(
        { artist: cleanArtist, title: cleanTitle },
        rawGroups,
      );

      if (!match) {
        return { status: 'not_found' };
      }

      return {
        status: 'matched',
        originalYear: match.originalYear,
        releaseGroupId: match.releaseGroupId,
      };
    });
  } catch {
    return { status: 'error' };
  }
}
