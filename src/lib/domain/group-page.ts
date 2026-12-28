import { findNextPickerInRotation, type RoundState } from './round';

/** Tabs of the group page (`/grupos/[id]?aba=`). `rodadas` is the default and has no param. */
export type GroupTab = 'rodadas' | 'indicacoes' | 'ranking' | 'membros';

/** In-page section a tab link can point to (the awards section inside Ranking). */
export type GroupTabAnchor = 'premios';

export interface ResolvedGroupTab {
  tab: GroupTab;
  /** True for values from before the rework, which should redirect to their new address. */
  legacy: boolean;
  anchor: GroupTabAnchor | null;
}

const CURRENT_TABS: readonly GroupTab[] = ['rodadas', 'indicacoes', 'ranking', 'membros'];

const LEGACY_TABS: Record<string, { tab: GroupTab; anchor: GroupTabAnchor | null }> = {
  albuns: { tab: 'indicacoes', anchor: null },
  match: { tab: 'ranking', anchor: null },
  premios: { tab: 'ranking', anchor: 'premios' },
  atividade: { tab: 'rodadas', anchor: null },
};

/**
 * Reads `?aba=`, keeping old links working: albuns → indicacoes, match/premios → ranking
 * (premios points at the awards section), atividade → rodadas. Unknown values fall back to rodadas.
 */
export function resolveGroupTab(raw: string | string[] | undefined): ResolvedGroupTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const normalized = (value ?? '').trim().toLowerCase();

  if ((CURRENT_TABS as readonly string[]).includes(normalized)) {
    return { tab: normalized as GroupTab, legacy: false, anchor: null };
  }

  const legacy = Object.hasOwn(LEGACY_TABS, normalized) ? LEGACY_TABS[normalized] : undefined;
  if (legacy) {
    return { tab: legacy.tab, legacy: true, anchor: legacy.anchor };
  }

  return { tab: 'rodadas', legacy: false, anchor: null };
}

export function buildGroupTabHref(
  groupId: string,
  tab: GroupTab,
  options?: { temporada?: string | null; anchor?: GroupTabAnchor | null },
): string {
  const params = new URLSearchParams();
  if (tab !== 'rodadas') {
    params.set('aba', tab);
  }
  if (options?.temporada) {
    params.set('temporada', options.temporada);
  }
  const query = params.toString();
  const hash = options?.anchor ? `#${options.anchor}` : '';
  return `/grupos/${groupId}${query ? `?${query}` : ''}${hash}`;
}

/**
 * Indicações lists only albums recommended outside rounds: an album that became any round's
 * album (open or closed) is shown in Rodadas instead.
 */
export function filterIndications<T extends { albumId: string }>(
  albums: readonly T[],
  roundAlbumIds: Iterable<string | null | undefined>,
): T[] {
  const excluded = new Set<string>();
  for (const id of roundAlbumIds) {
    if (id) {
      excluded.add(id);
    }
  }
  return albums.filter((album) => !excluded.has(album.albumId));
}

export type FeaturedRoundStatus = 'your_pick' | 'other_pick' | 'your_rating' | 'rated' | 'closed';
export type FeaturedRoundCta = 'rate' | 'pick' | 'view_progress' | 'view_reveal' | null;

export interface FeaturedRoundView {
  status: FeaturedRoundStatus;
  cta: FeaturedRoundCta;
  /** Only "Avaliar" and "Escolher o disco" use the lime (Agulha) button. */
  ctaIsPrimary: boolean;
}

/** Title status and the single button of the group page's round card. */
export function resolveFeaturedRoundView(input: {
  state: RoundState;
  isViewerPicker: boolean;
  viewerHasReviewed: boolean;
}): FeaturedRoundView {
  switch (input.state) {
    case 'awaiting_pick':
      return input.isViewerPicker
        ? { status: 'your_pick', cta: 'pick', ctaIsPrimary: true }
        : { status: 'other_pick', cta: null, ctaIsPrimary: false };
    case 'open':
      return input.viewerHasReviewed
        ? { status: 'rated', cta: 'view_progress', ctaIsPrimary: false }
        : { status: 'your_rating', cta: 'rate', ctaIsPrimary: true };
    case 'closed':
      return { status: 'closed', cta: 'view_reveal', ctaIsPrimary: false };
  }
}

/** The viewer's best matches in the group, highest first. */
export function topViewerMatches<
  T extends { userA: { id: string }; userB: { id: string }; finalMatch: number },
>(pairs: readonly T[], viewerId: string, limit = 3): T[] {
  return pairs
    .filter((pair) => pair.userA.id === viewerId || pair.userB.id === viewerId)
    .sort((a, b) => b.finalMatch - a.finalMatch)
    .slice(0, limit);
}

const GROUP_DETAIL_RAIL_PATH_RE = /^\/grupos\/[^/]+\/?$/;

/** True only on `/grupos/[id]` (not `/grupos` or nested routes like `/rodadas/[n]`). */
export function isGroupDetailRailPath(pathname: string | null | undefined): boolean {
  if (!pathname) {
    return false;
  }
  return GROUP_DETAIL_RAIL_PATH_RE.test(pathname);
}

export type PickerOrderStatus = 'picking' | 'picked' | 'next' | null;

export interface PickerOrderEntry<
  T extends { userId: string; displayName: string; rotationOrder: number },
> {
  member: T;
  position: number;
  status: PickerOrderStatus;
}

/**
 * Builds the group's round-picking rotation order with each member's position and role in the
 * current cycle (`picking`, `picked`, `next`, or `null`).
 */
export function buildPickerOrder<
  T extends { userId: string; displayName: string; rotationOrder: number },
>(
  members: readonly T[],
  current: {
    state: RoundState;
    pickerId: string | null;
    pickerRotationOrder: number | null;
  } | null,
): Array<PickerOrderEntry<T>> {
  if (members.length === 0) {
    return [];
  }

  const sorted = [...members].sort((a, b) => a.rotationOrder - b.rotationOrder);
  const nextMember =
    sorted.length >= 2
      ? current
        ? findNextPickerInRotation(sorted, current.pickerId, current.pickerRotationOrder)
        : sorted[0]!
      : null;

  return sorted.map((member, index) => {
    let status: PickerOrderStatus = null;
    if (
      current &&
      (current.state === 'awaiting_pick' || current.state === 'open') &&
      current.pickerId === member.userId
    ) {
      status = current.state === 'awaiting_pick' ? 'picking' : 'picked';
    } else if (nextMember && member.userId === nextMember.userId) {
      status = 'next';
    }

    return {
      member,
      position: index + 1,
      status,
    };
  });
}
