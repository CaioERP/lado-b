import { sanitizeNextPath } from '@/lib/auth/safe-next';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export const TOUR_PATH = '/como-funciona';

export type TourStepId = 'avaliar' | 'grupos' | 'as-cegas' | 'match';

export interface TourStep {
  readonly id: TourStepId;
  readonly title: string;
  readonly body: string;
}

export function getTourSteps(
  locale: Locale = DEFAULT_LOCALE,
): readonly [TourStep, TourStep, TourStep, TourStep] {
  const t = getTranslator(locale, 'tour');
  return [
    {
      id: 'avaliar',
      title: t('stepRateTitle'),
      body: t('stepRateBody'),
    },
    {
      id: 'grupos',
      title: t('stepGroupsTitle'),
      body: t('stepGroupsBody'),
    },
    {
      id: 'as-cegas',
      title: t('stepBlindTitle'),
      body: t('stepBlindBody'),
    },
    {
      id: 'match',
      title: t('stepMatchTitle'),
      body: t('stepMatchBody'),
    },
  ] as const;
}

export const TOUR_STEPS: readonly [TourStep, TourStep, TourStep, TourStep] =
  getTourSteps(DEFAULT_LOCALE);

const DISALLOWED_TOUR_NEXT_PREFIXES = [TOUR_PATH, '/bem-vindo'] as const;

export function isTourPath(pathname: string): boolean {
  return pathname === TOUR_PATH || pathname.startsWith(`${TOUR_PATH}/`);
}

/**
 * Sanitizes the `next` destination for `/como-funciona`.
 * Uses `sanitizeNextPath` and additionally prevents redirecting back into
 * `/como-funciona` or `/bem-vindo` (falling back to `/`).
 */
export function sanitizeTourNextPath(raw: string | null | undefined): string {
  const safe = sanitizeNextPath(raw);

  try {
    const parsed = new URL(safe, 'http://localhost');
    if (
      DISALLOWED_TOUR_NEXT_PREFIXES.some(
        (prefix) => parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
      )
    ) {
      return '/';
    }
    return safe;
  } catch {
    return '/';
  }
}

/**
 * Builds the post-onboarding `/como-funciona` URL, preserving a safe non-root `next` destination
 * (e.g. an invite link `/convite/...`).
 */
export function buildTourRedirectPath(rawNext: string | null | undefined): string {
  const nextPath = sanitizeTourNextPath(rawNext);
  return nextPath !== '/' ? `${TOUR_PATH}?next=${encodeURIComponent(nextPath)}` : TOUR_PATH;
}

export function clampTourStep(index: number, totalSteps: number = TOUR_STEPS.length): number {
  const safeTotal = Number.isFinite(totalSteps) && totalSteps >= 1 ? Math.trunc(totalSteps) : 1;
  if (!Number.isFinite(index)) {
    return 0;
  }
  const normalized = Math.trunc(index);
  return Math.min(safeTotal - 1, Math.max(0, normalized));
}

export function getTourStep(index: number, locale: Locale = DEFAULT_LOCALE): TourStep {
  const steps = getTourSteps(locale);
  return steps[clampTourStep(index, steps.length)] ?? steps[0];
}

export function getNextTourStep(current: number, totalSteps: number = TOUR_STEPS.length): number {
  return clampTourStep(clampTourStep(current, totalSteps) + 1, totalSteps);
}

export function getPreviousTourStep(
  current: number,
  totalSteps: number = TOUR_STEPS.length,
): number {
  return clampTourStep(clampTourStep(current, totalSteps) - 1, totalSteps);
}

export function isFirstTourStep(index: number, totalSteps: number = TOUR_STEPS.length): boolean {
  return clampTourStep(index, totalSteps) === 0;
}

export function isLastTourStep(index: number, totalSteps: number = TOUR_STEPS.length): boolean {
  const safeTotal = Number.isFinite(totalSteps) && totalSteps >= 1 ? Math.trunc(totalSteps) : 1;
  return clampTourStep(index, safeTotal) === safeTotal - 1;
}

export function formatTourStepIndicator(
  index: number,
  totalSteps: number = TOUR_STEPS.length,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const safeTotal = Number.isFinite(totalSteps) && totalSteps >= 1 ? Math.trunc(totalSteps) : 1;
  const current = clampTourStep(index, safeTotal) + 1;
  const t = getTranslator(locale, 'tour');
  return t('stepIndicator', { current, total: safeTotal });
}

export function formatTourStepAriaLabel(
  index: number,
  totalSteps: number = TOUR_STEPS.length,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const safeTotal = Number.isFinite(totalSteps) && totalSteps >= 1 ? Math.trunc(totalSteps) : 1;
  const current = clampTourStep(index, safeTotal) + 1;
  const t = getTranslator(locale, 'tour');
  return t('stepAriaLabel', { current, total: safeTotal });
}
