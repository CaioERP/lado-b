import { sanitizeNextPath } from '@/lib/auth/safe-next';

export const TOUR_PATH = '/como-funciona';

export type TourStepId = 'avaliar' | 'grupos' | 'as-cegas' | 'match';

export interface TourStep {
  readonly id: TourStepId;
  readonly title: string;
  readonly body: string;
}

export const TOUR_STEPS: readonly [TourStep, TourStep, TourStep, TourStep] = [
  {
    id: 'avaliar',
    title: 'Dê nota aos seus discos',
    body: 'Busque qualquer disco e dê uma nota de 0 a 10, em passos de meio ponto. Se quiser, escreva o que achou, escolha a faixa favorita e avalie faixa por faixa.',
  },
  {
    id: 'grupos',
    title: 'Ouça junto com seus grupos',
    body: 'Crie um grupo e chame os amigos pelo link de convite. A cada rodada, uma pessoa escolhe o disco e todo mundo ouve e avalia.',
  },
  {
    id: 'as-cegas',
    title: 'Às cegas até a revelação',
    body: 'As notas da rodada ficam escondidas até você publicar a sua, para ninguém influenciar ninguém. Quando a rodada fecha, todas aparecem juntas.',
  },
  {
    id: 'match',
    title: 'Descubra com quem você combina',
    body: 'Compare suas notas com qualquer pessoa e veja o match: onde vocês concordam e onde brigam. Em Descobrir, o Lado B sugere discos fora do óbvio a partir do seu gosto.',
  },
] as const;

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

export function getTourStep(index: number): TourStep {
  return TOUR_STEPS[clampTourStep(index)] ?? TOUR_STEPS[0];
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
): string {
  const safeTotal = Number.isFinite(totalSteps) && totalSteps >= 1 ? Math.trunc(totalSteps) : 1;
  const current = clampTourStep(index, safeTotal) + 1;
  return `${current} de ${safeTotal}`;
}

export function formatTourStepAriaLabel(
  index: number,
  totalSteps: number = TOUR_STEPS.length,
): string {
  return `Passo ${formatTourStepIndicator(index, totalSteps)}`;
}
