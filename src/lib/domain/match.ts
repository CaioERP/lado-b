import { formatScore, isValidScore, MAX_SCORE, MIN_SCORE } from '@/lib/domain/score';

export type MatchConfidence = 'preliminar' | 'confiavel' | 'solido';
export type HomeFeedTab = 'tudo' | 'grupos' | 'seguindo';

export const MATCH_MIN_COMMON_ALBUMS = 3;
export const MATCH_MIN_REVIEWS_FOR_GENRE = 3;

const CONFIDENCE_LABELS: Record<MatchConfidence, string> = {
  preliminar: 'Preliminar',
  confiavel: 'Confiável',
  solido: 'Sólido',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMatchConfidence(raw: string | null | undefined): MatchConfidence | null {
  if (raw === 'preliminar' || raw === 'confiavel' || raw === 'solido') {
    return raw;
  }
  return null;
}

export function formatConfidenceLabel(confidence: MatchConfidence): string {
  return CONFIDENCE_LABELS[confidence];
}

export function formatCommonAlbumsCount(count: number): string {
  const safe = Math.max(0, Math.trunc(count));
  return safe === 1 ? '1 disco em comum' : `${safe} discos em comum`;
}

/**
 * Formats a 0..100 match or genre-affinity value as an integer percentage (e.g. "84%"),
 * or "–" when unavailable.
 */
export function formatMatchPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '–';
  }
  const clamped = Math.min(100, Math.max(0, value));
  return `${Math.round(clamped)}%`;
}

export function formatMatchAriaLabel(
  value: number | null,
  mode: 'match' | 'genre' = 'match',
): string {
  if (value === null || !Number.isFinite(value)) {
    return mode === 'genre' ? 'Sem afinidade de gênero ainda' : 'Sem match ainda';
  }
  const rounded = Math.round(Math.min(100, Math.max(0, value)));
  return mode === 'genre' ? `Afinidade de gênero de ${rounded}%` : `Match de ${rounded}%`;
}

/**
 * Formats a non-negative decimal in pt-BR with one decimal place and a comma (e.g. "0,8", "1,2").
 */
export function formatDecimalPtBr(value: number): string {
  const safe = Number.isFinite(value) ? Math.abs(value) : 0;
  const rounded = Math.round(safe * 10) / 10;
  return (rounded === 0 ? 0 : rounded).toFixed(1).replace('.', ',');
}

/**
 * Formats the mean absolute rating difference in pt-BR prose:
 * "diferença média de 0,8 ponto" (< 2 uses singular "ponto"; >= 2 uses plural "pontos").
 */
export function formatMeanAbsDiffPtBr(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) {
    return null;
  }

  const rounded = Math.round(value * 10) / 10;
  const normalized = rounded === 0 ? 0 : rounded;
  const formatted = normalized.toFixed(1).replace('.', ',');
  const unit = normalized < 2 ? 'ponto' : 'pontos';

  return `diferença média de ${formatted} ${unit}`;
}

/**
 * Formats the group score standard deviation in pt-BR prose (e.g. "as notas variam ±1,2").
 */
export function formatStdDevPtBr(value: number | null): string | null {
  if (value === null || !Number.isFinite(value) || value < 0) {
    return null;
  }

  return `as notas variam ±${formatDecimalPtBr(value)}`;
}

export interface DotPlotInputPoint {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  score: number;
  isViewer: boolean;
}

export interface DotPlotPositionedPoint extends DotPlotInputPoint {
  /** Horizontal position along the 0..10 axis as a percentage (0..100). */
  xPercent: number;
  /** Vertical stack index (0 = closest to the axis) when multiple members share the same score. */
  stackIndex: number;
  /** Total number of dots stacked at this exact score. */
  stackSize: number;
}

export interface DotPlotLayout {
  points: DotPlotPositionedPoint[];
  meanPercent: number | null;
  maxStack: number;
  summaryText: string;
}

/**
 * Converts a 0..10 score into a horizontal percentage along the dot plot axis.
 */
export function scoreToAxisPercent(score: number): number {
  if (!Number.isFinite(score)) {
    return 0;
  }
  const clamped = Math.min(MAX_SCORE, Math.max(MIN_SCORE, score));
  return ((clamped - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * 100;
}

/**
 * Computes deterministic dot-plot coordinates and vertical stacking for colliding scores,
 * plus a screen-reader summary in pt-BR.
 */
export function computeDotPlotLayout(
  inputPoints: readonly DotPlotInputPoint[],
  mean: number | null,
  stdDev: number | null = null,
): DotPlotLayout {
  const validPoints = inputPoints.filter((point) => isValidScore(point.score));

  // Group by exact 0.5-step score so identical scores stack vertically without overlapping.
  // Viewer dot is placed at stackIndex 0 (closest to the axis) for immediate visibility.
  const groupsByScore = new Map<number, DotPlotInputPoint[]>();
  for (const point of validPoints) {
    const existing = groupsByScore.get(point.score);
    if (existing) {
      existing.push(point);
    } else {
      groupsByScore.set(point.score, [point]);
    }
  }

  const sortedScores = Array.from(groupsByScore.keys()).sort((a, b) => a - b);
  const points: DotPlotPositionedPoint[] = [];
  let maxStack = 0;

  for (const score of sortedScores) {
    const group = groupsByScore.get(score) ?? [];
    group.sort((a, b) => {
      if (a.isViewer !== b.isViewer) {
        return a.isViewer ? -1 : 1;
      }
      return a.displayName.localeCompare(b.displayName, 'pt-BR');
    });

    const xPercent = scoreToAxisPercent(score);
    const stackSize = group.length;
    if (stackSize > maxStack) {
      maxStack = stackSize;
    }

    for (let stackIndex = 0; stackIndex < group.length; stackIndex += 1) {
      const point = group[stackIndex]!;
      points.push({
        ...point,
        xPercent,
        stackIndex,
        stackSize,
      });
    }
  }

  const meanPercent =
    mean !== null && Number.isFinite(mean) ? scoreToAxisPercent(mean) : null;

  let summaryText: string;
  if (points.length === 0) {
    summaryText = 'Nenhuma nota registrada neste grupo ainda.';
  } else {
    const sortedByScoreDesc = [...points].sort(
      (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName, 'pt-BR'),
    );
    const parts = sortedByScoreDesc.map((point) => {
      const scorePtBr = formatScore(point.score).replace('.', ',');
      const label = point.isViewer ? `${point.displayName} (você)` : point.displayName;
      return `${label}: ${scorePtBr}`;
    });

    const headerParts: string[] = [];
    if (mean !== null && Number.isFinite(mean)) {
      headerParts.push(`Média do grupo ${formatDecimalPtBr(mean)}`);
    }
    if (stdDev !== null && Number.isFinite(stdDev) && points.length >= 2) {
      const stdText = formatStdDevPtBr(stdDev);
      if (stdText) {
        headerParts.push(stdText);
      }
    }

    const prefix = headerParts.length > 0 ? `${headerParts.join(', ')}. ` : '';
    summaryText = `${prefix}Notas: ${parts.join('; ')}.`;
  }

  return {
    points,
    meanPercent,
    maxStack,
    summaryText,
  };
}

export function parseHomeFeedTab(raw: string | string[] | undefined): HomeFeedTab {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  if (value === 'grupos' || value === 'seguindo') {
    return value;
  }
  return 'tudo';
}

export interface FeedCursor {
  createdAt: string;
  id: string;
}

export function encodeFeedCursor(cursor: FeedCursor): string {
  return `${cursor.createdAt}|${cursor.id}`;
}

export function decodeFeedCursor(raw: string | string[] | undefined): FeedCursor | null {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (!value) {
    return null;
  }

  const separatorIndex = value.lastIndexOf('|');
  if (separatorIndex <= 0) {
    return null;
  }

  const createdAt = value.slice(0, separatorIndex);
  const id = value.slice(separatorIndex + 1);

  if (!UUID_REGEX.test(id)) {
    return null;
  }

  const parsedDate = Date.parse(createdAt);
  if (Number.isNaN(parsedDate)) {
    return null;
  }

  return { createdAt: new Date(parsedDate).toISOString(), id };
}
