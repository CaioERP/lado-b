import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';
import {
  arrayOf,
  field,
  num,
  object,
  optional,
  str,
  withDefault,
  type Decoder,
} from '@/lib/supabase/json-decode';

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

const nonNegInt: Decoder<number> = (raw) => {
  const n = num(raw);
  return n === null ? null : Math.max(0, Math.trunc(n));
};

const minOneInt: Decoder<number> = (raw) => {
  const n = num(raw);
  return n === null ? null : Math.max(1, Math.trunc(n));
};

// Never invalidates the parent: a missing or malformed block becomes a fresh empty record.
const decodeDiscovery: Decoder<Record<string, number>> = (raw) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {};
  }
  const discovery: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw)) {
    discovery[key] = nonNegInt(val) ?? 0;
  }
  return discovery;
};

export const parseAdminUsageStats: Decoder<AdminUsageStats> = object({
  overview: object({
    totalUsers: field('total_users', withDefault(nonNegInt, 0)),
    newUsers7d: field('new_users_7d', withDefault(nonNegInt, 0)),
    newUsers30d: field('new_users_30d', withDefault(nonNegInt, 0)),
    activeUsers7d: field('active_users_7d', withDefault(nonNegInt, 0)),
    activeUsers30d: field('active_users_30d', withDefault(nonNegInt, 0)),
  }),
  funnel: object({
    signedUp: field('signed_up', withDefault(nonNegInt, 0)),
    withUsername: field('with_username', withDefault(nonNegInt, 0)),
    inAGroup: field('in_a_group', withDefault(nonNegInt, 0)),
    rated1Plus: field('rated_1_plus', withDefault(nonNegInt, 0)),
    rated5Plus: field('rated_5_plus', withDefault(nonNegInt, 0)),
  }),
  groups: object({
    total: withDefault(nonNegInt, 0),
    avgMembers: field('avg_members', withDefault(num, 0)),
    active30d: field('active_30d', withDefault(nonNegInt, 0)),
    withRoundsEnabled: field('with_rounds_enabled', withDefault(nonNegInt, 0)),
    invitesCreated: field('invites_created', withDefault(nonNegInt, 0)),
    invitesAccepted: field('invites_accepted', withDefault(nonNegInt, 0)),
  }),
  rounds: object({
    openNow: field('open_now', withDefault(nonNegInt, 0)),
    closed: withDefault(nonNegInt, 0),
    awaitingPick: field('awaiting_pick', withDefault(nonNegInt, 0)),
    avgParticipationPct: field('avg_participation_pct', optional(num)),
  }),
  reviews: object({
    total: withDefault(nonNegInt, 0),
    last7d: field('last_7d', withDefault(nonNegInt, 0)),
    avgPerActiveUser30d: field('avg_per_active_user_30d', withDefault(num, 0)),
    pctWithText: field('pct_with_text', withDefault(num, 0)),
    trackRatingsTotal: field('track_ratings_total', withDefault(nonNegInt, 0)),
    avgScore: field('avg_score', optional(num)),
  }),
  social: object({
    follows: withDefault(nonNegInt, 0),
    comments: withDefault(nonNegInt, 0),
    reactions: withDefault(nonNegInt, 0),
    listenQueueItems: field('listen_queue_items', withDefault(nonNegInt, 0)),
  }),
  discovery: decodeDiscovery,
  weekly: arrayOf(
    object({
      weekStart: field('week_start', str),
      newUsers: field('new_users', withDefault(nonNegInt, 0)),
      reviews: withDefault(nonNegInt, 0),
    }),
  ),
  topAlbums: field(
    'top_albums',
    arrayOf(
      object({
        albumId: field('album_id', optional(str)),
        title: str,
        artist: str,
        coverUrl: field('cover_url', optional(str)),
        reviewCount: field('review_count', withDefault(nonNegInt, 0)),
        avgScore: field('avg_score', optional(num)),
      }),
    ),
  ),
  topGenres: field(
    'top_genres',
    arrayOf(
      object({
        name: str,
        reviewCount: field('review_count', withDefault(nonNegInt, 0)),
      }),
    ),
  ),
  storage: object({
    dbSizeBytes: field('db_size_bytes', withDefault(nonNegInt, 0)),
    limitBytes: field('limit_bytes', withDefault(minOneInt, ADMIN_STORAGE_DEFAULT_LIMIT_BYTES)),
  }),
});
