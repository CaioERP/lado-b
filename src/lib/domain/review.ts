import { DEFAULT_LOCALE, intlLocale, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const REVIEW_QUICK_TAGS = [
  'Viciante',
  'Produção impecável',
  'Letra forte',
  'Cresceu em mim',
  'Melhor da carreira',
  'Superestimado',
  'Pra ouvir de fone',
  'Clássico',
] as const;

export type ReviewQuickTag = (typeof REVIEW_QUICK_TAGS)[number];

export const REVIEW_BODY_MAX_LENGTH = 5000;
export const ONBOARDING_TARGET_REVIEWS = 3;
export const TOP_ALBUMS_MAX = 4;

const REVIEW_TAG_SET = new Set<string>(REVIEW_QUICK_TAGS);

export function isValidReviewTag(tag: string): tag is ReviewQuickTag {
  return REVIEW_TAG_SET.has(tag);
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateReviewBody(
  raw: string | null | undefined,
): ValidationResult<string | null> {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }

  if (trimmed.length > REVIEW_BODY_MAX_LENGTH) {
    return {
      ok: false,
      error: `O texto da avaliação pode ter no máximo ${REVIEW_BODY_MAX_LENGTH} caracteres.`,
    };
  }

  return { ok: true, value: trimmed };
}

export function validateReviewTags(rawTags: readonly string[]): ValidationResult<ReviewQuickTag[]> {
  const deduped: ReviewQuickTag[] = [];
  const seen = new Set<string>();

  for (const tag of rawTags) {
    const cleaned = tag.trim();
    if (!cleaned) {
      continue;
    }

    if (!isValidReviewTag(cleaned)) {
      return {
        ok: false,
        error: `Tag inválida: "${cleaned}". Escolha apenas entre as tags disponíveis.`,
      };
    }

    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      deduped.push(cleaned);
    }
  }

  return { ok: true, value: deduped };
}

/**
 * Formats a track duration in seconds as m:ss (or h:mm:ss when >= 1 hour).
 */
export function formatTrackDuration(durationS: number | null | undefined): string {
  if (
    durationS === null ||
    durationS === undefined ||
    !Number.isFinite(durationS) ||
    durationS < 0
  ) {
    return '–';
  }

  const totalSeconds = Math.floor(durationS);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Formats an ISO timestamp in compact localized style for review lists.
 */
export function formatReviewDatePtBr(
  iso: string,
  now: Date = new Date(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const t = getTranslator(locale, 'common');
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMinutes >= 0 && diffMinutes < 1) {
    return t('justNow');
  }
  if (diffMinutes >= 1 && diffMinutes < 60) {
    return t('minutesAgo', { count: diffMinutes });
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours >= 1 && diffHours < 24) {
    return t('hoursAgo', { count: diffHours });
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return t('yesterday');
  }
  if (diffDays > 1 && diffDays < 7) {
    return t('daysAgo', { count: diffDays });
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}
