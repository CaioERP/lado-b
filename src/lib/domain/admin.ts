import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const ADMIN_USERS_PAGE_SIZE = 20;
export const BYTES_PER_MIB = 1024 * 1024;
export const ADMIN_STORAGE_DEFAULT_LIMIT_BYTES = 500 * BYTES_PER_MIB;

export interface AdminOverviewStats {
  totalUsers: number;
  newUsers7d: number;
  newUsers30d: number;
  activeUsers7d: number;
  activeUsers30d: number;
}

export interface AdminFunnelStats {
  signedUp: number;
  withUsername: number;
  inAGroup: number;
  rated1Plus: number;
  rated5Plus: number;
}

export interface AdminGroupStats {
  total: number;
  avgMembers: number;
  active30d: number;
  withRoundsEnabled: number;
  invitesCreated: number;
  invitesAccepted: number;
}

export interface AdminRoundStats {
  openNow: number;
  closed: number;
  awaitingPick: number;
  avgParticipationPct: number | null;
}

export interface AdminReviewStats {
  total: number;
  last7d: number;
  avgPerActiveUser30d: number;
  pctWithText: number;
  trackRatingsTotal: number;
  avgScore: number | null;
}

export interface AdminSocialStats {
  follows: number;
  comments: number;
  reactions: number;
  listenQueueItems: number;
}

export interface AdminWeeklyPoint {
  weekStart: string;
  newUsers: number;
  reviews: number;
}

export interface AdminTopAlbum {
  albumId: string | null;
  title: string;
  artist: string;
  coverUrl: string | null;
  reviewCount: number;
  avgScore: number | null;
}

export interface AdminTopGenre {
  name: string;
  reviewCount: number;
}

export interface AdminStorageStats {
  dbSizeBytes: number;
  limitBytes: number;
}

export interface AdminUsageStats {
  overview: AdminOverviewStats;
  funnel: AdminFunnelStats;
  groups: AdminGroupStats;
  rounds: AdminRoundStats;
  reviews: AdminReviewStats;
  social: AdminSocialStats;
  discovery: Record<string, number>;
  weekly: AdminWeeklyPoint[];
  topAlbums: AdminTopAlbum[];
  topGenres: AdminTopGenre[];
  storage: AdminStorageStats;
}

export interface AdminPagination {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  offset: number;
  rangeStart: number;
  rangeEnd: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/**
 * Parses the 1-based `?pagina=` search param. Any missing, non-integer,
 * zero, negative, or non-finite value falls back to page 1.
 */
export function parseAdminPageParam(raw: string | string[] | undefined): number {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (typeof first !== 'string') {
    return 1;
  }

  const trimmed = first.trim();
  if (!/^\d+$/.test(trimmed)) {
    return 1;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
}

/**
 * Clamps a 1-based page number to `[1, totalPages]` and derives display bounds.
 */
export function computeAdminPagination(
  requestedPage: number,
  totalCount: number,
  pageSize: number = ADMIN_USERS_PAGE_SIZE,
): AdminPagination {
  const safeSize = Math.max(1, Math.min(ADMIN_USERS_PAGE_SIZE, Math.trunc(pageSize) || 1));
  const safeTotal = Number.isFinite(totalCount) ? Math.max(0, Math.trunc(totalCount)) : 0;
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeSize));
  const safeRequested =
    Number.isFinite(requestedPage) && requestedPage >= 1 ? Math.trunc(requestedPage) : 1;
  const page = Math.min(totalPages, safeRequested);
  const offset = (page - 1) * safeSize;
  const rangeStart = safeTotal === 0 ? 0 : offset + 1;
  const rangeEnd = safeTotal === 0 ? 0 : Math.min(safeTotal, offset + safeSize);

  return {
    page,
    pageSize: safeSize,
    totalCount: safeTotal,
    totalPages,
    offset,
    rangeStart,
    rangeEnd,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

export function buildAdminPageHref(page: number): string {
  const safePage = Number.isFinite(page) && page > 1 ? Math.trunc(page) : 1;
  return safePage <= 1 ? '/admin' : `/admin?pagina=${safePage}`;
}

export function computePercent(part: number, total: number, decimals: number = 1): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0 || part <= 0) {
    return 0;
  }
  const factor = 10 ** Math.max(0, decimals);
  const clamped = Math.min(100, Math.max(0, (part / total) * 100));
  return Math.round(clamped * factor) / factor;
}

export function formatIntPtBr(value: number, locale: Locale = DEFAULT_LOCALE): string {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  return new Intl.NumberFormat(intlLocale(locale)).format(safe);
}

export function formatDecimalPtBr(
  value: number | null | undefined,
  digits: number = 1,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '–';
  }

  return new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value === 0 ? 0 : value);
}

export function formatPercentPtBr(
  value: number | null | undefined,
  digits: number = 1,
  locale: Locale = DEFAULT_LOCALE,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '–';
  }
  return `${formatDecimalPtBr(value, digits, locale)}%`;
}

export function formatStorageMbPtBr(bytes: number, locale: Locale = DEFAULT_LOCALE): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const mb = safe / BYTES_PER_MIB;
  return `${formatDecimalPtBr(mb, 1, locale)} MB`;
}

export function formatAdminDatePtBr(iso: string, locale: Locale = DEFAULT_LOCALE): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '–';
  }

  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
}

export function formatLastActivityPtBr(
  iso: string | null,
  now: Date = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'admin');
  if (!iso) {
    return t('lastActivityNone');
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return t('lastActivityNone');
  }

  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMinutes >= 0 && diffMinutes < 1) {
    return t('lastActivityNow');
  }
  if (diffMinutes >= 1 && diffMinutes < 60) {
    return t('lastActivityMinutes', { count: diffMinutes });
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours >= 1 && diffHours < 24) {
    return t('lastActivityHours', { count: diffHours });
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return t('lastActivityYesterday');
  }
  if (diffDays > 1 && diffDays < 7) {
    return t('lastActivityDays', { count: diffDays });
  }

  return t('lastActivityDate', { date: formatAdminDatePtBr(iso, locale) });
}

/**
 * Formats an ISO date (`YYYY-MM-DD`) as localized short day/month without timezone shift.
 */
export function formatWeekStartPtBr(isoDate: string, locale: Locale = DEFAULT_LOCALE): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  if (locale === 'en') {
    return `${match[2]}/${match[3]}`;
  }
  return `${match[3]}/${match[2]}`;
}

export function formatDiscoveryKindLabel(kind: string, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'admin');
  if (kind === 'known') {
    return t('discoveryKnown');
  }
  if (kind === 'dislike') {
    return t('discoveryDislike');
  }
  return kind;
}

export function formatReviewCountPtBr(count: number, locale: Locale = DEFAULT_LOCALE): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  const t = getTranslator(locale, 'admin');
  return t('reviewCount', { count: safe, formatted: formatIntPtBr(safe, locale) });
}

export function formatGroupCountPtBr(count: number, locale: Locale = DEFAULT_LOCALE): string {
  const safe = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;
  const t = getTranslator(locale, 'admin');
  return t('groupCount', { count: safe, formatted: formatIntPtBr(safe, locale) });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toNumber(value: unknown, fallback: number = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function toNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function parseAdminUsageStats(raw: unknown): AdminUsageStats | null {
  const root = asRecord(raw);
  if (!root) {
    return null;
  }

  const overview = asRecord(root.overview);
  const funnel = asRecord(root.funnel);
  const groups = asRecord(root.groups);
  const rounds = asRecord(root.rounds);
  const reviews = asRecord(root.reviews);
  const social = asRecord(root.social);
  const storage = asRecord(root.storage);

  if (!overview || !funnel || !groups || !rounds || !reviews || !social || !storage) {
    return null;
  }

  const discoveryObj = asRecord(root.discovery) ?? {};
  const discovery: Record<string, number> = {};
  for (const [key, val] of Object.entries(discoveryObj)) {
    discovery[key] = Math.max(0, Math.trunc(toNumber(val, 0)));
  }

  const weekly: AdminWeeklyPoint[] = Array.isArray(root.weekly)
    ? root.weekly
        .map((entry) => {
          const item = asRecord(entry);
          const weekStart = item ? toNonEmptyString(item.week_start) : null;
          if (!item || !weekStart) {
            return null;
          }
          return {
            weekStart,
            newUsers: Math.max(0, Math.trunc(toNumber(item.new_users, 0))),
            reviews: Math.max(0, Math.trunc(toNumber(item.reviews, 0))),
          };
        })
        .filter((item): item is AdminWeeklyPoint => item !== null)
    : [];

  const topAlbums: AdminTopAlbum[] = Array.isArray(root.top_albums)
    ? root.top_albums
        .map((entry) => {
          const item = asRecord(entry);
          const title = item ? toNonEmptyString(item.title) : null;
          const artist = item ? toNonEmptyString(item.artist) : null;
          if (!item || !title || !artist) {
            return null;
          }
          return {
            albumId: toNonEmptyString(item.album_id),
            title,
            artist,
            coverUrl: toNonEmptyString(item.cover_url),
            reviewCount: Math.max(0, Math.trunc(toNumber(item.review_count, 0))),
            avgScore: toNullableNumber(item.avg_score),
          };
        })
        .filter((item): item is AdminTopAlbum => item !== null)
    : [];

  const topGenres: AdminTopGenre[] = Array.isArray(root.top_genres)
    ? root.top_genres
        .map((entry) => {
          const item = asRecord(entry);
          const name = item ? toNonEmptyString(item.name) : null;
          if (!item || !name) {
            return null;
          }
          return {
            name,
            reviewCount: Math.max(0, Math.trunc(toNumber(item.review_count, 0))),
          };
        })
        .filter((item): item is AdminTopGenre => item !== null)
    : [];

  return {
    overview: {
      totalUsers: Math.max(0, Math.trunc(toNumber(overview.total_users, 0))),
      newUsers7d: Math.max(0, Math.trunc(toNumber(overview.new_users_7d, 0))),
      newUsers30d: Math.max(0, Math.trunc(toNumber(overview.new_users_30d, 0))),
      activeUsers7d: Math.max(0, Math.trunc(toNumber(overview.active_users_7d, 0))),
      activeUsers30d: Math.max(0, Math.trunc(toNumber(overview.active_users_30d, 0))),
    },
    funnel: {
      signedUp: Math.max(0, Math.trunc(toNumber(funnel.signed_up, 0))),
      withUsername: Math.max(0, Math.trunc(toNumber(funnel.with_username, 0))),
      inAGroup: Math.max(0, Math.trunc(toNumber(funnel.in_a_group, 0))),
      rated1Plus: Math.max(0, Math.trunc(toNumber(funnel.rated_1_plus, 0))),
      rated5Plus: Math.max(0, Math.trunc(toNumber(funnel.rated_5_plus, 0))),
    },
    groups: {
      total: Math.max(0, Math.trunc(toNumber(groups.total, 0))),
      avgMembers: toNumber(groups.avg_members, 0),
      active30d: Math.max(0, Math.trunc(toNumber(groups.active_30d, 0))),
      withRoundsEnabled: Math.max(0, Math.trunc(toNumber(groups.with_rounds_enabled, 0))),
      invitesCreated: Math.max(0, Math.trunc(toNumber(groups.invites_created, 0))),
      invitesAccepted: Math.max(0, Math.trunc(toNumber(groups.invites_accepted, 0))),
    },
    rounds: {
      openNow: Math.max(0, Math.trunc(toNumber(rounds.open_now, 0))),
      closed: Math.max(0, Math.trunc(toNumber(rounds.closed, 0))),
      awaitingPick: Math.max(0, Math.trunc(toNumber(rounds.awaiting_pick, 0))),
      avgParticipationPct: toNullableNumber(rounds.avg_participation_pct),
    },
    reviews: {
      total: Math.max(0, Math.trunc(toNumber(reviews.total, 0))),
      last7d: Math.max(0, Math.trunc(toNumber(reviews.last_7d, 0))),
      avgPerActiveUser30d: toNumber(reviews.avg_per_active_user_30d, 0),
      pctWithText: toNumber(reviews.pct_with_text, 0),
      trackRatingsTotal: Math.max(0, Math.trunc(toNumber(reviews.track_ratings_total, 0))),
      avgScore: toNullableNumber(reviews.avg_score),
    },
    social: {
      follows: Math.max(0, Math.trunc(toNumber(social.follows, 0))),
      comments: Math.max(0, Math.trunc(toNumber(social.comments, 0))),
      reactions: Math.max(0, Math.trunc(toNumber(social.reactions, 0))),
      listenQueueItems: Math.max(0, Math.trunc(toNumber(social.listen_queue_items, 0))),
    },
    discovery,
    weekly,
    topAlbums,
    topGenres,
    storage: {
      dbSizeBytes: Math.max(0, Math.trunc(toNumber(storage.db_size_bytes, 0))),
      limitBytes: Math.max(
        1,
        Math.trunc(toNumber(storage.limit_bytes, ADMIN_STORAGE_DEFAULT_LIMIT_BYTES)),
      ),
    },
  };
}
