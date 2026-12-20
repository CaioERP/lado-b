import { parseHomeFeedTab, type HomeFeedTab } from '@/lib/domain/match';

/** Top-level tabs of the home screen ("Início"). */
export type HomeTab = 'amigos' | 'descobrir';

export interface HomeView {
  tab: HomeTab;
  filter: HomeFeedTab;
}

/** At most this many open rounds get their own row on the home screen; the rest link to Grupos. */
export const HOME_MAX_OPEN_ROUNDS = 3;

/**
 * Reads `?aba=`. `descobrir` opens the Descobrir tab; any other value opens Amigos with that feed
 * filter, so the old `/?aba=grupos` and `/?aba=seguindo` links keep working.
 */
export function parseHomeView(raw: string | string[] | undefined): HomeView {
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  if (value === 'descobrir') {
    return { tab: 'descobrir', filter: 'tudo' };
  }
  return { tab: 'amigos', filter: parseHomeFeedTab(value) };
}

export function homeTabHref(tab: HomeTab): string {
  return tab === 'descobrir' ? '/?aba=descobrir' : '/';
}

export function homeFilterHref(filter: HomeFeedTab): string {
  return filter === 'tudo' ? '/' : `/?aba=${filter}`;
}

export function homeFeedPageHref(filter: HomeFeedTab, cursor: string): string {
  return `/?aba=${filter}&cursor=${encodeURIComponent(cursor)}`;
}

export function splitOpenRounds<T>(
  rounds: readonly T[],
  max: number = HOME_MAX_OPEN_ROUNDS,
): { visible: T[]; hiddenCount: number } {
  return {
    visible: rounds.slice(0, max),
    hiddenCount: Math.max(0, rounds.length - max),
  };
}
