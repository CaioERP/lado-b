/**
 * MusicBrainz WS/2 release-group lookup and conservative album matcher.
 * Shared between the Next.js server catalog layer (`src/lib/catalog/musicbrainz.ts`)
 * and the Node backfill script (`scripts/db/backfill-original-year.mjs`).
 */

const MUSICBRAINZ_API_BASE = 'https://musicbrainz.org/ws/2/release-group';
const MUSICBRAINZ_URL_API_BASE = 'https://musicbrainz.org/ws/2/url';
export const MUSICBRAINZ_USER_AGENT = 'LadoB/0.1 ( https://github.com/ladob-app/lado-b )';
const MUSICBRAINZ_TIMEOUT_MS = 4000;
const MUSICBRAINZ_ARTIST_TIMEOUT_MS = 6000;
const MUSICBRAINZ_MIN_INTERVAL_MS = 1100;
export const MUSICBRAINZ_ARTIST_RETRY_DELAYS_MS = [3000, 6000, 9000];
// Kept below the artist page's `maxDuration` (60s) so the result can still be saved in `after()`.
export const MUSICBRAINZ_ARTIST_MAX_TOTAL_MS = 50_000;
export const MUSICBRAINZ_ARTIST_PAGE_LIMIT = 100;
export const MUSICBRAINZ_ARTIST_MAX_PAGES = 5;
// Official releases only: big artists have hundreds of bootlegs that would bury the real albums.
const MUSICBRAINZ_ARTIST_RELEASE_FILTER =
  '(primarytype:album OR primarytype:ep) AND status:official';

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

  if (
    leader &&
    bestOtherYear &&
    leader.mbScore >= 85 &&
    leader.mbScore - bestOtherYear.mbScore >= 15
  ) {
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

/** @param {number} ms */
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Serializes MusicBrainz requests in-process with at least `minIntervalMs`
 * between request starts.
 * @template T
 * @param {() => Promise<T>} task
 * @param {{ minIntervalMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number }} [options]
 * @returns {Promise<T>}
 */
function enqueueMusicBrainzRequest(task, options = {}) {
  const minIntervalMs = options.minIntervalMs ?? MUSICBRAINZ_MIN_INTERVAL_MS;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;

  const run = rateLimitChain.then(async () => {
    if (minIntervalMs > 0) {
      const waitMs = nextAllowedAtMs - now();
      if (waitMs > 0) {
        await sleep(waitMs);
      }
    }
    try {
      return await task();
    } finally {
      if (minIntervalMs > 0) {
        nextAllowedAtMs = now() + minIntervalMs;
      }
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
 * @param {{
 *   fetchImpl?: typeof fetch;
 *   minIntervalMs?: number;
 *   sleep?: (ms: number) => Promise<void>;
 *   now?: () => number;
 * }} [options]
 * @returns {Promise<MusicBrainzLookupStatusResult>}
 */
export async function lookupMusicBrainzReleaseGroup(artist, title, options = {}) {
  const cleanArtist = typeof artist === 'string' ? artist.trim() : '';
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanArtist || !cleanTitle) {
    return { status: 'not_found' };
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const query = buildReleaseGroupQuery(cleanArtist, cleanTitle);
  const params = new URLSearchParams({
    query,
    fmt: 'json',
    limit: '10',
  });
  const url = `${MUSICBRAINZ_API_BASE}?${params.toString()}`;

  try {
    return await enqueueMusicBrainzRequest(
      async () => {
        const response = await fetchImpl(url, {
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
      },
      {
        minIntervalMs: options.minIntervalMs,
        sleep: options.sleep,
        now: options.now,
      },
    );
  } catch {
    return { status: 'error' };
  }
}

/**
 * Fetches a MusicBrainz JSON URL through the 1.1s rate-limit queue, retrying transient
 * failures (503/5xx/429/network) up to 4 attempts (delays 3s, 6s, 9s) within `deadlineMs`.
 *
 * @param {string} url
 * @param {{
 *   deadlineMs: number;
 *   fetchImpl: typeof fetch;
 *   sleep: (ms: number) => Promise<void>;
 *   now: () => number;
 *   minIntervalMs: number;
 *   retryDelaysMs: readonly number[];
 *   timeoutMs: number;
 * }} ctx
 * @returns {Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; notFound: boolean }>}
 */
async function fetchMusicBrainzJsonWithRetry(url, ctx) {
  const maxAttempts = ctx.retryDelaysMs.length + 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (ctx.now() >= ctx.deadlineMs) {
      return { ok: false, notFound: false };
    }

    let outcome;
    try {
      outcome = await enqueueMusicBrainzRequest(
        async () => {
          const remainingMs = ctx.deadlineMs - ctx.now();
          if (remainingMs <= 0) {
            return { kind: 'budget_exceeded' };
          }

          const response = await ctx.fetchImpl(url, {
            headers: {
              Accept: 'application/json',
              'User-Agent': MUSICBRAINZ_USER_AGENT,
            },
            signal: AbortSignal.timeout(Math.min(ctx.timeoutMs, remainingMs)),
            cache: 'no-store',
          });

          if (response.status === 404) {
            return { kind: 'not_found' };
          }

          if (response.status === 503 || response.status === 429 || response.status >= 500) {
            return { kind: 'retryable' };
          }

          if (!response.ok) {
            return { kind: 'fatal' };
          }

          /** @type {unknown} */
          const payload = await response.json();
          if (!payload || typeof payload !== 'object') {
            return { kind: 'fatal' };
          }

          return {
            kind: 'ok',
            data: /** @type {Record<string, unknown>} */ (payload),
          };
        },
        {
          minIntervalMs: ctx.minIntervalMs,
          sleep: ctx.sleep,
          now: ctx.now,
        },
      );
    } catch {
      outcome = { kind: 'retryable' };
    }

    if (outcome.kind === 'ok') {
      return { ok: true, data: outcome.data };
    }
    if (outcome.kind === 'not_found') {
      return { ok: false, notFound: true };
    }
    if (outcome.kind === 'fatal' || outcome.kind === 'budget_exceeded') {
      return { ok: false, notFound: false };
    }

    const delayMs = ctx.retryDelaysMs[attempt];
    if (delayMs === undefined) {
      return { ok: false, notFound: false };
    }
    if (ctx.now() + delayMs >= ctx.deadlineMs) {
      return { ok: false, notFound: false };
    }
    if (delayMs > 0) {
      await ctx.sleep(delayMs);
    }
  }

  return { ok: false, notFound: false };
}

/**
 * Extracts distinct valid MusicBrainz artist UUIDs from a `/ws/2/url?inc=artist-rels` payload.
 * @param {Record<string, unknown>} payload
 * @returns {string[]}
 */
function extractArtistIdsFromUrlPayload(payload) {
  const relations = payload.relations;
  if (!Array.isArray(relations)) {
    return [];
  }

  /** @type {string[]} */
  const ids = [];
  const seen = new Set();

  for (const rel of relations) {
    if (!rel || typeof rel !== 'object') {
      continue;
    }
    const artist = /** @type {Record<string, unknown>} */ (rel).artist;
    if (!artist || typeof artist !== 'object') {
      continue;
    }
    const id =
      typeof (/** @type {Record<string, unknown>} */ (artist).id) === 'string'
        ? /** @type {Record<string, unknown>} */ (artist).id.trim()
        : '';
    if (UUID_REGEX.test(id) && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  return ids;
}

/**
 * Picks the MusicBrainz artist ID whose release-group titles best match the artist's Deezer albums.
 * Requires >= 2 matched distinct Deezer titles (or >= 1 when the artist has only 1 Deezer album)
 * and a strict lead over the runner-up.
 *
 * @param {string} artistName
 * @param {readonly string[]} deezerAlbumTitles
 * @param {readonly unknown[]} releaseGroups
 * @param {ReadonlySet<string> | null} allowedArtistIds
 * @returns {string | null}
 */
export function pickBestMusicBrainzArtistId(
  artistName,
  deezerAlbumTitles,
  releaseGroups,
  allowedArtistIds = null,
) {
  if (!Array.isArray(releaseGroups) || releaseGroups.length === 0) {
    return null;
  }

  const normArtistName = normalizeCatalogText(artistName);
  /** @type {Array<{ key: string; raw: string }>} */
  const uniqueDeezerTitles = [];
  const seenTitleKeys = new Set();

  for (const title of deezerAlbumTitles) {
    if (typeof title !== 'string') {
      continue;
    }
    const trimmed = title.trim();
    const key = normalizeCatalogText(stripEditionSuffixes(trimmed) || trimmed);
    if (!trimmed || !key || seenTitleKeys.has(key)) {
      continue;
    }
    seenTitleKeys.add(key);
    uniqueDeezerTitles.push({ key, raw: trimmed });
  }

  if (uniqueDeezerTitles.length === 0) {
    return null;
  }

  /** @type {Map<string, Set<string>>} */
  const matchedTitlesByArtist = new Map();

  for (const rawRg of releaseGroups) {
    if (!rawRg || typeof rawRg !== 'object') {
      continue;
    }
    const rg = /** @type {Record<string, unknown>} */ (rawRg);
    const rgTitle = typeof rg.title === 'string' ? rg.title.trim() : '';
    if (!rgTitle) {
      continue;
    }

    const credits = rg['artist-credit'];
    if (!Array.isArray(credits)) {
      continue;
    }

    /** @type {string[]} */
    const candidateIds = [];
    for (const creditEntry of credits) {
      if (!creditEntry || typeof creditEntry !== 'object') {
        continue;
      }
      const credit = /** @type {Record<string, unknown>} */ (creditEntry);
      const artistObj =
        credit.artist && typeof credit.artist === 'object'
          ? /** @type {Record<string, unknown>} */ (credit.artist)
          : null;
      const artistId = typeof artistObj?.id === 'string' ? artistObj.id.trim() : '';
      if (!UUID_REGEX.test(artistId)) {
        continue;
      }

      if (allowedArtistIds && allowedArtistIds.size > 0) {
        if (allowedArtistIds.has(artistId) && !candidateIds.includes(artistId)) {
          candidateIds.push(artistId);
        }
        continue;
      }

      const creditName = typeof credit.name === 'string' ? normalizeCatalogText(credit.name) : '';
      const mbArtistName =
        typeof artistObj?.name === 'string' ? normalizeCatalogText(artistObj.name) : '';
      if (
        normArtistName &&
        (creditName === normArtistName || mbArtistName === normArtistName) &&
        !candidateIds.includes(artistId)
      ) {
        candidateIds.push(artistId);
      }
    }

    if (candidateIds.length === 0) {
      continue;
    }

    for (const deezerTitle of uniqueDeezerTitles) {
      if (!matchReleaseGroupTitle(deezerTitle.raw, rgTitle).matched) {
        continue;
      }
      for (const artistId of candidateIds) {
        let matched = matchedTitlesByArtist.get(artistId);
        if (!matched) {
          matched = new Set();
          matchedTitlesByArtist.set(artistId, matched);
        }
        matched.add(deezerTitle.key);
      }
    }
  }

  const ranked = Array.from(matchedTitlesByArtist.entries())
    .map(([artistId, titles]) => ({ artistId, count: titles.size }))
    .sort((a, b) => b.count - a.count);

  const minRequired = uniqueDeezerTitles.length === 1 ? 1 : 2;
  const best = ranked[0];
  const second = ranked[1];

  if (!best || best.count < minRequired) {
    return null;
  }
  if (second && best.count === second.count) {
    return null;
  }

  return best.artistId;
}

/**
 * @typedef {{
 *   id: string;
 *   title: string;
 *   year: number | null;
 *   primaryType: string;
 *   secondaryTypes: string[];
 * }} MusicBrainzArtistCatalogRelease
 */

/**
 * @typedef {
 *   | { status: 'ready'; musicbrainzArtistId: string; releases: MusicBrainzArtistCatalogRelease[] }
 *   | { status: 'not_found' }
 *   | { status: 'error' }
 * } MusicBrainzArtistCatalogResult
 */

/**
 * Resolves a Deezer artist on MusicBrainz (via `/ws/2/url` first, falling back or
 * disambiguating by exact `artistname` + Deezer title matches) and fetches up to 5 pages
 * (500 entries) of Album/EP release-groups. Any failing page aborts without returning partial data.
 *
 * @param {{
 *   deezerArtistId: number;
 *   artistName: string | null;
 *   deezerAlbumTitles: readonly string[];
 * }} input
 * @param {{
 *   fetchImpl?: typeof fetch;
 *   sleep?: (ms: number) => Promise<void>;
 *   now?: () => number;
 *   minIntervalMs?: number;
 *   retryDelaysMs?: readonly number[];
 *   maxTotalMs?: number;
 *   timeoutMs?: number;
 * }} [options]
 * @returns {Promise<MusicBrainzArtistCatalogResult>}
 */
export async function lookupMusicBrainzArtistCatalog(input, options = {}) {
  if (!input || !Number.isSafeInteger(input.deezerArtistId) || input.deezerArtistId <= 0) {
    return { status: 'not_found' };
  }

  const now = options.now ?? Date.now;
  const maxTotalMs = options.maxTotalMs ?? MUSICBRAINZ_ARTIST_MAX_TOTAL_MS;
  const ctx = {
    deadlineMs: now() + maxTotalMs,
    fetchImpl: options.fetchImpl ?? globalThis.fetch,
    sleep: options.sleep ?? defaultSleep,
    now,
    minIntervalMs: options.minIntervalMs ?? MUSICBRAINZ_MIN_INTERVAL_MS,
    retryDelaysMs: options.retryDelaysMs ?? MUSICBRAINZ_ARTIST_RETRY_DELAYS_MS,
    timeoutMs: options.timeoutMs ?? MUSICBRAINZ_ARTIST_TIMEOUT_MS,
  };

  // Step 1: Resolve via Deezer URL relation on MusicBrainz.
  const deezerUrl = `https://www.deezer.com/artist/${input.deezerArtistId}`;
  const urlParams = new URLSearchParams({
    resource: deezerUrl,
    inc: 'artist-rels',
    fmt: 'json',
  });
  const urlLookup = await fetchMusicBrainzJsonWithRetry(
    `${MUSICBRAINZ_URL_API_BASE}?${urlParams.toString()}`,
    ctx,
  );

  /** @type {string[]} */
  let pointedArtistIds = [];
  if (urlLookup.ok) {
    pointedArtistIds = extractArtistIdsFromUrlPayload(urlLookup.data);
  } else if (!urlLookup.notFound) {
    return { status: 'error' };
  }

  /** @type {string | null} */
  let resolvedArtistId = pointedArtistIds.length === 1 ? pointedArtistIds[0] : null;

  // Step 2: 0 or >1 pointed artists -> disambiguate via exact artistname + Deezer album title matches.
  if (!resolvedArtistId) {
    const cleanName = typeof input.artistName === 'string' ? input.artistName.trim() : '';
    if (!cleanName || input.deezerAlbumTitles.length === 0) {
      return { status: 'not_found' };
    }

    const artistFilter =
      pointedArtistIds.length > 1
        ? `(${pointedArtistIds.map((id) => `arid:${id}`).join(' OR ')})`
        : `artistname:"${escapeLucenePhrase(cleanName)}"`;
    const query = `${artistFilter} AND ${MUSICBRAINZ_ARTIST_RELEASE_FILTER}`;
    const searchParams = new URLSearchParams({
      query,
      fmt: 'json',
      limit: String(MUSICBRAINZ_ARTIST_PAGE_LIMIT),
    });

    const searchRes = await fetchMusicBrainzJsonWithRetry(
      `${MUSICBRAINZ_API_BASE}?${searchParams.toString()}`,
      ctx,
    );
    if (!searchRes.ok) {
      return searchRes.notFound ? { status: 'not_found' } : { status: 'error' };
    }

    const rawGroups = searchRes.data['release-groups'];
    if (!Array.isArray(rawGroups)) {
      return { status: 'not_found' };
    }

    const allowedIds = pointedArtistIds.length > 1 ? new Set(pointedArtistIds) : null;
    resolvedArtistId = pickBestMusicBrainzArtistId(
      cleanName,
      input.deezerAlbumTitles,
      rawGroups,
      allowedIds,
    );

    if (!resolvedArtistId) {
      return { status: 'not_found' };
    }
  }

  // Step 3: Fetch up to 5 pages of 100 Album/EP release-groups for the resolved artist.
  /** @type {MusicBrainzArtistCatalogRelease[]} */
  const releases = [];
  const seenReleaseIds = new Set();

  for (let page = 0; page < MUSICBRAINZ_ARTIST_MAX_PAGES; page += 1) {
    const offset = page * MUSICBRAINZ_ARTIST_PAGE_LIMIT;
    const pageParams = new URLSearchParams({
      query: `arid:${resolvedArtistId} AND ${MUSICBRAINZ_ARTIST_RELEASE_FILTER}`,
      fmt: 'json',
      limit: String(MUSICBRAINZ_ARTIST_PAGE_LIMIT),
      offset: String(offset),
    });

    const pageRes = await fetchMusicBrainzJsonWithRetry(
      `${MUSICBRAINZ_API_BASE}?${pageParams.toString()}`,
      ctx,
    );
    if (!pageRes.ok) {
      // Never persist partial pages as ready.
      return { status: 'error' };
    }

    const rawGroups = pageRes.data['release-groups'];
    if (!Array.isArray(rawGroups)) {
      return { status: 'error' };
    }

    for (const item of rawGroups) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const rg = /** @type {Record<string, unknown>} */ (item);
      const id = typeof rg.id === 'string' ? rg.id.trim() : '';
      const title = typeof rg.title === 'string' ? rg.title.trim() : '';
      if (!UUID_REGEX.test(id) || !title || seenReleaseIds.has(id)) {
        continue;
      }

      seenReleaseIds.add(id);
      releases.push({
        id,
        title,
        year: parseMusicBrainzYear(rg['first-release-date']),
        primaryType: typeof rg['primary-type'] === 'string' ? rg['primary-type'] : '',
        secondaryTypes: Array.isArray(rg['secondary-types'])
          ? rg['secondary-types'].filter((t) => typeof t === 'string')
          : [],
      });
    }

    const totalCount =
      typeof pageRes.data.count === 'number' && Number.isFinite(pageRes.data.count)
        ? pageRes.data.count
        : null;

    if (
      rawGroups.length < MUSICBRAINZ_ARTIST_PAGE_LIMIT ||
      (totalCount !== null && offset + rawGroups.length >= totalCount)
    ) {
      break;
    }
  }

  return {
    status: 'ready',
    musicbrainzArtistId: resolvedArtistId,
    releases,
  };
}
