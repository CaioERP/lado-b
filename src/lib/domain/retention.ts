import { formatAverageScore, formatDecimal, formatScore } from '@/lib/domain/score';
import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const SAO_PAULO_TIMEZONE = 'America/Sao_Paulo';

/** Brazil abolished DST in 2019; America/Sao_Paulo is fixed at UTC-3. */
const SAO_PAULO_UTC_OFFSET = '-03:00';

export const RETRO_MIN_YEAR = 2020;
export const RETRO_WALL_INITIAL_LIMIT = 24;

export const RETRO_PERIODS = ['semana', 'mes', 'ano', 'tudo'] as const;
export type RetroPeriod = (typeof RETRO_PERIODS)[number];

export const RETRO_PERIOD_TAB_LABELS: Record<RetroPeriod, string> = {
  semana: 'Semana',
  mes: 'Mês',
  ano: 'Ano',
  tudo: 'Até agora',
};

export function formatRetroPeriodTabLabel(
  period: RetroPeriod,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'retrospective');
  switch (period) {
    case 'semana':
      return t('tabSemana');
    case 'mes':
      return t('tabMes');
    case 'ano':
      return t('tabAno');
    case 'tudo':
      return t('tabTudo');
  }
}

export interface SaoPauloDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

/**
 * Extracts calendar year, month (1-12), and day (1-31) in America/Sao_Paulo time.
 */
export function getSaoPauloDateParts(date: Date = new Date()): SaoPauloDateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  let year = date.getUTCFullYear();
  let month = date.getUTCMonth() + 1;
  let day = date.getUTCDate();

  for (const part of parts) {
    if (part.type === 'year') {
      year = Number.parseInt(part.value, 10);
    } else if (part.type === 'month') {
      month = Number.parseInt(part.value, 10);
    } else if (part.type === 'day') {
      day = Number.parseInt(part.value, 10);
    }
  }

  return { year, month, day };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns the exact UTC Date corresponding to 00:00:00 America/Sao_Paulo on (year, month, day).
 */
export function saoPauloMidnightUtc(year: number, month: number, day: number): Date {
  // Normalize via Date.UTC so day overflow/underflow (e.g. day - 6 or month + 1) rolls over cleanly.
  const normalized = new Date(Date.UTC(year, month - 1, day));
  const y = normalized.getUTCFullYear();
  const m = normalized.getUTCMonth() + 1;
  const d = normalized.getUTCDate();
  return new Date(`${y}-${pad2(m)}-${pad2(d)}T00:00:00${SAO_PAULO_UTC_OFFSET}`);
}

/**
 * Returns 12:00:00 America/Sao_Paulo on (year, month, day) so period arithmetic never sits on
 * a UTC/São Paulo midnight boundary.
 */
export function saoPauloNoonUtc(year: number, month: number, day: number): Date {
  const normalized = new Date(Date.UTC(year, month - 1, day));
  const y = normalized.getUTCFullYear();
  const m = normalized.getUTCMonth() + 1;
  const d = normalized.getUTCDate();
  return new Date(`${y}-${pad2(m)}-${pad2(d)}T12:00:00${SAO_PAULO_UTC_OFFSET}`);
}

export function parseRetroPeriod(raw: string | string[] | undefined): RetroPeriod {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const normalized = (value ?? '').trim().toLowerCase();
  if (
    normalized === 'semana' ||
    normalized === 'mes' ||
    normalized === 'ano' ||
    normalized === 'tudo'
  ) {
    return normalized;
  }
  return 'mes';
}

export function parseRetroTodos(raw: string | string[] | undefined): boolean {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return (value ?? '').trim() === '1';
}

export interface RetroRefSpec {
  /** Noon America/Sao_Paulo of a day inside the resolved period. */
  refDate: Date;
  /** Canonical `em` key (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`), or `null` for `tudo`. */
  key: string | null;
  /** True when the resolved period is the current one (so links returning here omit `em`). */
  isCurrent: boolean;
}

const RETRO_YEAR_RE = /^(\d{4})$/;
const RETRO_MONTH_RE = /^(\d{4})-(\d{2})$/;
const RETRO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

function compareSpDates(a: SaoPauloDateParts, b: SaoPauloDateParts): number {
  if (a.year !== b.year) {
    return a.year - b.year;
  }
  if (a.month !== b.month) {
    return a.month - b.month;
  }
  return a.day - b.day;
}

/**
 * Validates `?em=` for `period` in America/Sao_Paulo time. Invalid, wrong-format, future, or
 * pre-2020 values silently fall back to the current period without error.
 */
export function parseRetroRef(
  period: RetroPeriod,
  raw: string | string[] | undefined,
  now: Date = new Date(),
): RetroRefSpec {
  const cur = getSaoPauloDateParts(now);
  const currentNoon = saoPauloNoonUtc(cur.year, cur.month, cur.day);
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';

  switch (period) {
    case 'tudo':
      return { refDate: currentNoon, key: null, isCurrent: true };

    case 'ano': {
      const currentKey = String(cur.year);
      const match = RETRO_YEAR_RE.exec(value);
      if (!match) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const year = Number.parseInt(match[1]!, 10);
      if (year < RETRO_MIN_YEAR || year > cur.year) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const isCurrent = year === cur.year;
      return {
        refDate: isCurrent ? currentNoon : saoPauloNoonUtc(year, 6, 15),
        key: String(year),
        isCurrent,
      };
    }

    case 'mes': {
      const currentKey = `${cur.year}-${pad2(cur.month)}`;
      const match = RETRO_MONTH_RE.exec(value);
      if (!match) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const year = Number.parseInt(match[1]!, 10);
      const month = Number.parseInt(match[2]!, 10);
      if (
        month < 1 ||
        month > 12 ||
        year < RETRO_MIN_YEAR ||
        year > cur.year ||
        (year === cur.year && month > cur.month)
      ) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const isCurrent = year === cur.year && month === cur.month;
      return {
        refDate: isCurrent ? currentNoon : saoPauloNoonUtc(year, month, 15),
        key: `${year}-${pad2(month)}`,
        isCurrent,
      };
    }

    case 'semana': {
      const currentKey = `${cur.year}-${pad2(cur.month)}-${pad2(cur.day)}`;
      const match = RETRO_DAY_RE.exec(value);
      if (!match) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const year = Number.parseInt(match[1]!, 10);
      const month = Number.parseInt(match[2]!, 10);
      const day = Number.parseInt(match[3]!, 10);
      if (!isValidCalendarDate(year, month, day) || year < RETRO_MIN_YEAR) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const targetParts: SaoPauloDateParts = { year, month, day };
      const cmp = compareSpDates(targetParts, cur);
      if (cmp > 0) {
        return { refDate: currentNoon, key: currentKey, isCurrent: true };
      }
      const isCurrent = cmp === 0;
      return {
        refDate: saoPauloNoonUtc(year, month, day),
        key: `${year}-${pad2(month)}-${pad2(day)}`,
        isCurrent,
      };
    }
  }
}

export interface RetroNeighbors {
  prev: string | null;
  next: string | null;
  nextIsCurrent: boolean;
}

/**
 * Computes previous and next period keys (`null` at the 2020 or current-period boundary).
 */
export function getRetroNeighbors(
  period: RetroPeriod,
  refDate: Date,
  now: Date = new Date(),
): RetroNeighbors {
  if (period === 'tudo') {
    return { prev: null, next: null, nextIsCurrent: false };
  }

  const refParts = getSaoPauloDateParts(refDate);
  const curParts = getSaoPauloDateParts(now);

  switch (period) {
    case 'ano': {
      const prev = refParts.year > RETRO_MIN_YEAR ? String(refParts.year - 1) : null;
      if (refParts.year >= curParts.year) {
        return { prev, next: null, nextIsCurrent: false };
      }
      const nextYear = refParts.year + 1;
      return {
        prev,
        next: String(nextYear),
        nextIsCurrent: nextYear === curParts.year,
      };
    }

    case 'mes': {
      const prevProbe = new Date(Date.UTC(refParts.year, refParts.month - 2, 15));
      const py = prevProbe.getUTCFullYear();
      const pm = prevProbe.getUTCMonth() + 1;
      const prev = py >= RETRO_MIN_YEAR ? `${py}-${pad2(pm)}` : null;

      if (
        refParts.year > curParts.year ||
        (refParts.year === curParts.year && refParts.month >= curParts.month)
      ) {
        return { prev, next: null, nextIsCurrent: false };
      }

      const nextProbe = new Date(Date.UTC(refParts.year, refParts.month, 15));
      const ny = nextProbe.getUTCFullYear();
      const nm = nextProbe.getUTCMonth() + 1;
      return {
        prev,
        next: `${ny}-${pad2(nm)}`,
        nextIsCurrent: ny === curParts.year && nm === curParts.month,
      };
    }

    case 'semana': {
      const prevProbe = new Date(Date.UTC(refParts.year, refParts.month - 1, refParts.day - 7));
      const py = prevProbe.getUTCFullYear();
      const pm = prevProbe.getUTCMonth() + 1;
      const pd = prevProbe.getUTCDate();
      const prev = py >= RETRO_MIN_YEAR ? `${py}-${pad2(pm)}-${pad2(pd)}` : null;

      const refUtc = Date.UTC(refParts.year, refParts.month - 1, refParts.day);
      const curUtc = Date.UTC(curParts.year, curParts.month - 1, curParts.day);
      if (refUtc >= curUtc) {
        return { prev, next: null, nextIsCurrent: false };
      }

      const nextUtc = Date.UTC(refParts.year, refParts.month - 1, refParts.day + 7);
      if (nextUtc >= curUtc) {
        return {
          prev,
          next: `${curParts.year}-${pad2(curParts.month)}-${pad2(curParts.day)}`,
          nextIsCurrent: true,
        };
      }

      const nextProbe = new Date(nextUtc);
      return {
        prev,
        next: `${nextProbe.getUTCFullYear()}-${pad2(nextProbe.getUTCMonth() + 1)}-${pad2(nextProbe.getUTCDate())}`,
        nextIsCurrent: false,
      };
    }
  }
}

export function buildRetroHref(
  basePath: string,
  options: { period: RetroPeriod; em?: string | null; todos?: boolean },
): string {
  const params = new URLSearchParams();
  params.set('periodo', options.period);
  if (options.em && options.period !== 'tudo') {
    params.set('em', options.em);
  }
  if (options.todos) {
    params.set('todos', '1');
  }
  return `${basePath}?${params.toString()}`;
}

/**
 * Returns the `ref_time` timestamp to pass to `personal_retrospective` / `group_retrospective`.
 * Current periods omit `ref_time` (so Postgres uses `now()`); past periods pass the final
 * millisecond of the period in America/Sao_Paulo so closed rounds up to the period end count.
 */
export function getRetroRpcRefTime(
  period: RetroPeriod,
  refDate: Date,
  isCurrent: boolean,
): Date | undefined {
  if (isCurrent || period === 'tudo') {
    return undefined;
  }
  const bounds = getRetroPeriodBounds(period, refDate);
  if (!bounds.end) {
    return undefined;
  }
  return new Date(bounds.end.getTime() - 1);
}

export interface RetroWallSortable {
  albumId: string;
  title: string;
  score: number;
  createdAt: string;
}

/**
 * Sorts personal retrospective albums from highest score to lowest, breaking ties by most recent
 * review, then album title ascending, then album ID — matching `personal_retrospective` `best_row`.
 */
export function compareRetroWallItems(a: RetroWallSortable, b: RetroWallSortable): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  const timeA = Date.parse(a.createdAt);
  const timeB = Date.parse(b.createdAt);
  if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeB !== timeA) {
    return timeB - timeA;
  }
  if (a.createdAt !== b.createdAt) {
    return b.createdAt.localeCompare(a.createdAt);
  }
  const titleCmp = a.title.localeCompare(b.title, 'en');
  if (titleCmp !== 0) {
    return titleCmp;
  }
  return a.albumId.localeCompare(b.albumId);
}

export interface RetroPeriodBounds {
  period: RetroPeriod;
  start: Date | null;
  end: Date | null;
}

/**
 * Mirrors public.retrospective_period_bounds() in America/Sao_Paulo time:
 * - semana: last 7 calendar days [today - 6d 00:00 SP, tomorrow 00:00 SP)
 * - mes: current calendar month in SP
 * - ano: current calendar year in SP
 * - tudo: unbounded (null, null)
 */
export function getRetroPeriodBounds(
  period: RetroPeriod,
  refDate: Date = new Date(),
): RetroPeriodBounds {
  const { year, month, day } = getSaoPauloDateParts(refDate);

  switch (period) {
    case 'semana':
      return {
        period,
        start: saoPauloMidnightUtc(year, month, day - 6),
        end: saoPauloMidnightUtc(year, month, day + 1),
      };
    case 'mes':
      return {
        period,
        start: saoPauloMidnightUtc(year, month, 1),
        end: saoPauloMidnightUtc(year, month + 1, 1),
      };
    case 'ano':
      return {
        period,
        start: saoPauloMidnightUtc(year, 1, 1),
        end: saoPauloMidnightUtc(year + 1, 1, 1),
      };
    case 'tudo':
      return {
        period,
        start: null,
        end: null,
      };
  }
}

export interface FormatRetroPeriodLabelOptions {
  isCurrent?: boolean;
  now?: Date;
}

function formatWeekDateRange(endDate: Date, locale: Locale, currentYear?: number): string {
  const endParts = getSaoPauloDateParts(endDate);
  const startUtc = new Date(Date.UTC(endParts.year, endParts.month - 1, endParts.day - 6));
  const startParts: SaoPauloDateParts = {
    year: startUtc.getUTCFullYear(),
    month: startUtc.getUTCMonth() + 1,
    day: startUtc.getUTCDate(),
  };

  const startNoon = saoPauloNoonUtc(startParts.year, startParts.month, startParts.day);
  const endNoon = saoPauloNoonUtc(endParts.year, endParts.month, endParts.day);
  const loc = intlLocale(locale);
  const includePastYear =
    startParts.year !== endParts.year ||
    (currentYear !== undefined && endParts.year !== currentYear);

  if (startParts.year === endParts.year && startParts.month === endParts.month) {
    if (locale === 'en') {
      const monthShort = new Intl.DateTimeFormat(loc, {
        month: 'short',
        timeZone: SAO_PAULO_TIMEZONE,
      }).format(endNoon);
      const base = `${monthShort} ${startParts.day}–${endParts.day}`;
      return includePastYear ? `${base}, ${endParts.year}` : base;
    }

    const monthLong = new Intl.DateTimeFormat(loc, {
      month: 'long',
      timeZone: SAO_PAULO_TIMEZONE,
    }).format(endNoon);
    const base = `${startParts.day} a ${endParts.day} de ${monthLong}`;
    return includePastYear ? `${base} de ${endParts.year}` : base;
  }

  const startMonthShort = new Intl.DateTimeFormat(loc, {
    month: 'short',
    timeZone: SAO_PAULO_TIMEZONE,
  }).format(startNoon);
  const endMonthShort = new Intl.DateTimeFormat(loc, {
    month: 'short',
    timeZone: SAO_PAULO_TIMEZONE,
  }).format(endNoon);

  if (startParts.year !== endParts.year) {
    if (locale === 'en') {
      return `${startMonthShort} ${startParts.day}, ${startParts.year} – ${endMonthShort} ${endParts.day}, ${endParts.year}`;
    }
    return `${startParts.day} de ${startMonthShort} de ${startParts.year} a ${endParts.day} de ${endMonthShort} de ${endParts.year}`;
  }

  if (locale === 'en') {
    const base = `${startMonthShort} ${startParts.day} – ${endMonthShort} ${endParts.day}`;
    return includePastYear ? `${base}, ${endParts.year}` : base;
  }

  const base = `${startParts.day} de ${startMonthShort} a ${endParts.day} de ${endMonthShort}`;
  return includePastYear ? `${base} de ${endParts.year}` : base;
}

export function formatRetroPeriodLabel(
  period: RetroPeriod,
  refDate: Date = new Date(),
  locale: Locale = DEFAULT_LOCALE,
  options: boolean | FormatRetroPeriodLabelOptions = true,
): string {
  const { year, month } = getSaoPauloDateParts(refDate);
  const t = getTranslator(locale, 'retrospective');
  const resolvedOptions: FormatRetroPeriodLabelOptions =
    typeof options === 'boolean' ? { isCurrent: options } : options;
  const isCurrent = resolvedOptions.isCurrent ?? true;

  switch (period) {
    case 'semana': {
      if (isCurrent) {
        return t('periodLabelSemana');
      }
      const currentYear = resolvedOptions.now
        ? getSaoPauloDateParts(resolvedOptions.now).year
        : undefined;
      return formatWeekDateRange(refDate, locale, currentYear);
    }
    case 'mes': {
      const midMonth = saoPauloMidnightUtc(year, month, 15);
      const formatted = new Intl.DateTimeFormat(intlLocale(locale), {
        month: 'long',
        year: 'numeric',
        timeZone: SAO_PAULO_TIMEZONE,
      }).format(midMonth);
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    }
    case 'ano':
      return String(year);
    case 'tudo':
      return t('periodLabelTudo');
  }
}

// =============================================================================
// Seasons (calendar quarters in America/Sao_Paulo: T1..T4)
// =============================================================================

export type SeasonQuarter = 1 | 2 | 3 | 4;

export interface SeasonSpec {
  /** Stable query key, e.g. "2026-T4". */
  key: string;
  year: number;
  quarter: SeasonQuarter;
  /** Full display label, e.g. "Temporada T4 2026". */
  label: string;
  /** Compact label, e.g. "T4 2026". */
  shortLabel: string;
  /** Month span description in pt-BR, e.g. "out – dez 2026". */
  rangeLabel: string;
  startIso: string;
  endIso: string;
}

const QUARTER_RANGE_LABELS: Record<SeasonQuarter, string> = {
  1: 'jan – mar',
  2: 'abr – jun',
  3: 'jul – set',
  4: 'out – dez',
};

export function buildSeasonSpec(year: number, quarter: SeasonQuarter): SeasonSpec {
  const startMonth = (quarter - 1) * 3 + 1;
  const start = saoPauloMidnightUtc(year, startMonth, 1);
  const end = saoPauloMidnightUtc(year, startMonth + 3, 1);

  return {
    key: `${year}-T${quarter}`,
    year,
    quarter,
    label: `Temporada T${quarter} ${year}`,
    shortLabel: `T${quarter} ${year}`,
    rangeLabel: `${QUARTER_RANGE_LABELS[quarter]} ${year}`,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function getCurrentSeason(refDate: Date = new Date()): SeasonSpec {
  const { year, month } = getSaoPauloDateParts(refDate);
  const quarter = (Math.floor((month - 1) / 3) + 1) as SeasonQuarter;
  return buildSeasonSpec(year, quarter);
}

export function getPreviousSeason(season: SeasonSpec): SeasonSpec {
  if (season.quarter === 1) {
    return buildSeasonSpec(season.year - 1, 4);
  }
  return buildSeasonSpec(season.year, (season.quarter - 1) as SeasonQuarter);
}

const SEASON_KEY_REGEX = /^(\d{4})-T([1-4])$/i;

export function parseSeasonKey(
  raw: string | string[] | undefined,
  refDate: Date = new Date(),
): SeasonSpec {
  const current = getCurrentSeason(refDate);
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = (value ?? '').trim();
  const match = SEASON_KEY_REGEX.exec(trimmed);

  if (!match) {
    return current;
  }

  const year = Number.parseInt(match[1]!, 10);
  const quarter = Number.parseInt(match[2]!, 10) as SeasonQuarter;

  // Reject future seasons or absurdly old years.
  if (year < 2020 || year > current.year || (year === current.year && quarter > current.quarter)) {
    return current;
  }

  return buildSeasonSpec(year, quarter);
}

/**
 * Lists the current season and recent past seasons (down to the group creation quarter,
 * showing at least 4 quarters so the past-season selector is always functional).
 */
export function listAvailableSeasons(
  groupCreatedAtIso?: string | null,
  refDate: Date = new Date(),
  minCount = 4,
  maxCount = 12,
): SeasonSpec[] {
  const current = getCurrentSeason(refDate);
  const createdSeason =
    groupCreatedAtIso && !Number.isNaN(new Date(groupCreatedAtIso).getTime())
      ? getCurrentSeason(new Date(groupCreatedAtIso))
      : null;

  const seasons: SeasonSpec[] = [current];
  let cursor = current;

  while (seasons.length < maxCount) {
    const reachedCreated =
      createdSeason !== null &&
      (cursor.year < createdSeason.year ||
        (cursor.year === createdSeason.year && cursor.quarter <= createdSeason.quarter));

    if (reachedCreated && seasons.length >= minCount) {
      break;
    }

    cursor = getPreviousSeason(cursor);
    seasons.push(cursor);
  }

  return seasons;
}

// =============================================================================
// Season Awards
// =============================================================================

export const AWARD_KEYS = [
  'mao_aberta',
  'ouvido_exigente',
  'do_contra',
  'mais_pontual',
  'profeta',
  'maratonista',
] as const;

export type AwardKey = (typeof AWARD_KEYS)[number];

export interface AwardMeta {
  key: AwardKey;
  title: string;
  explanation: string;
  accent: 'agulha' | 'contraponto' | 'atrito' | 'papel';
}

export const AWARD_META_BY_KEY: Record<AwardKey, AwardMeta> = {
  mao_aberta: {
    key: 'mao_aberta',
    title: 'Mão aberta',
    explanation: 'Maior média nas avaliações do grupo na temporada.',
    accent: 'agulha',
  },
  ouvido_exigente: {
    key: 'ouvido_exigente',
    title: 'Ouvido exigente',
    explanation: 'Menor média nas avaliações do grupo na temporada.',
    accent: 'papel',
  },
  do_contra: {
    key: 'do_contra',
    title: 'Do contra',
    explanation: 'Maior distância média em relação ao grupo nos discos em comum.',
    accent: 'atrito',
  },
  mais_pontual: {
    key: 'mais_pontual',
    title: 'Mais pontual',
    explanation: 'Avaliou as rodadas mais rápido depois da abertura.',
    accent: 'contraponto',
  },
  profeta: {
    key: 'profeta',
    title: 'Profeta',
    explanation: 'Escolheu os discos de rodada com a maior média do grupo.',
    accent: 'contraponto',
  },
  maratonista: {
    key: 'maratonista',
    title: 'Maratonista',
    explanation: 'Mais discos do grupo avaliados na temporada.',
    accent: 'agulha',
  },
};

export function isValidAwardKey(value: string): value is AwardKey {
  return Object.prototype.hasOwnProperty.call(AWARD_META_BY_KEY, value);
}

export function getAwardMeta(key: AwardKey): AwardMeta {
  return AWARD_META_BY_KEY[key];
}

function formatDurationHours(hours: number): string {
  const safe = Math.max(0, hours);
  if (safe < 1) {
    const mins = Math.max(1, Math.round(safe * 60));
    return `${mins} min`;
  }
  if (safe < 48) {
    const rounded = Math.round(safe * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}h` : `${formatDecimal(rounded)}h`;
  }
  const days = Math.round((safe / 24) * 10) / 10;
  return `${formatDecimal(days)} dias`;
}

export function formatAwardMetric(key: AwardKey, metricValue: number, sampleCount: number): string {
  const safeCount = Math.max(0, Math.trunc(sampleCount));
  const discNoun = safeCount === 1 ? 'disco' : 'discos';
  const roundNoun = safeCount === 1 ? 'rodada' : 'rodadas';

  switch (key) {
    case 'mao_aberta':
    case 'ouvido_exigente':
      return `média ${formatAverageScore(metricValue)} em ${safeCount} ${discNoun}`;
    case 'do_contra':
      return `±${formatDecimal(metricValue)} pts da média em ${safeCount} ${discNoun}`;
    case 'mais_pontual':
      return `${formatDurationHours(metricValue)} após abrir (${safeCount} ${roundNoun})`;
    case 'profeta':
      return `média ${formatAverageScore(metricValue)} em ${safeCount} ${roundNoun}`;
    case 'maratonista':
      return `${safeCount} ${safeCount === 1 ? 'disco avaliado' : 'discos avaliados'}`;
  }
}

// =============================================================================
// Recommendations by match
// =============================================================================

export function formatRecommendationByline(
  recommenderDisplayName: string,
  matchScore: number,
  recommenderScore: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const pct = Math.max(0, Math.min(100, Math.round(matchScore)));
  const t = getTranslator(locale, 'retrospective');
  return t('recByline', {
    name: recommenderDisplayName,
    pct,
    score: formatScore(recommenderScore),
  });
}

export interface RecommendationReasonLines {
  whoLine: string;
  scoreLine: string;
}

/**
 * Formats a match recommendation reason into two scannable lines (who + match; then score)
 * so narrow mobile viewports never truncate the reason mid-chain.
 */
export function formatRecommendationLines(
  recommenderDisplayName: string,
  matchScore: number,
  recommenderScore: number,
  locale: Locale = DEFAULT_LOCALE,
): RecommendationReasonLines {
  const pct = Math.max(0, Math.min(100, Math.round(matchScore)));
  const t = getTranslator(locale, 'retrospective');
  return {
    whoLine: t('recWhoLine', { name: recommenderDisplayName, pct }),
    scoreLine: t('recScoreLine', { score: formatScore(recommenderScore) }),
  };
}

// =============================================================================
// Shareable card layout helpers (1080x1350 PNG)
// =============================================================================

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

export function truncateCardText(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  if (maxChars <= 1) {
    return '…';
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}…`;
}

export function getCardTitleFontSize(title: string): number {
  const len = title.trim().length;
  if (len <= 18) {
    return 72;
  }
  if (len <= 32) {
    return 58;
  }
  if (len <= 48) {
    return 48;
  }
  return 40;
}

export function getReviewCardScoreFontSize(formattedScore: string): number {
  return formattedScore.length >= 3 ? 176 : 196;
}

export function buildCardDownloadFilename(
  kind: 'review' | 'match' | 'retrospectiva' | 'rodada',
  slug: string,
): string {
  const safeSlug = slug
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `lado-b-${kind}-${safeSlug || 'card'}.png`;
}
