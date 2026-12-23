import type { RankedDiscoveryItem } from './discovery';

export const SEED_LOVE_MIN_SCORE = 9;

export interface DiscoverySeedShelf {
  kind: 'seed';
  key: string;
  seedArtistId: number;
  seedAlbumTitle: string;
  seedScore: number;
  loved: boolean;
  items: RankedDiscoveryItem[];
}

export interface DiscoveryFriendShelf {
  kind: 'friend';
  key: string;
  friendId: string;
  friendDisplayName: string;
  friendUsername: string;
  items: RankedDiscoveryItem[];
}

export type DiscoveryShelf = DiscoverySeedShelf | DiscoveryFriendShelf;

export interface DiscoveryView {
  featured: RankedDiscoveryItem | null;
  shelves: DiscoveryShelf[];
  rest: RankedDiscoveryItem[];
}

export interface BuildDiscoveryViewOptions {
  answeredIds?: ReadonlySet<number>;
  featuredId?: number | null;
}

function getGroupKey(item: RankedDiscoveryItem): string {
  const c = item.candidate;
  if (c.source === 'friend') {
    return `friend:${c.reason.friendId}`;
  }
  return `seed:${c.seedArtistId}:${c.reason.seedAlbumTitle}`;
}

/**
 * Splits ranked discovery items into the featured top pick, reason-grouped shelves (2+ items),
 * and a flat fallback list (`rest`) for single-item groups, preserving ranking order.
 */
export function buildDiscoveryView(
  items: readonly RankedDiscoveryItem[],
  options: BuildDiscoveryViewOptions = {},
): DiscoveryView {
  const { answeredIds = new Set<number>(), featuredId = null } = options;

  const available = items.filter((item) => !answeredIds.has(item.candidate.deezerAlbumId));
  if (available.length === 0) {
    return { featured: null, shelves: [], rest: [] };
  }

  const requestedFeatured =
    featuredId !== null && featuredId !== undefined
      ? available.find((item) => item.candidate.deezerAlbumId === featuredId)
      : undefined;
  const featured = requestedFeatured ?? available[0]!;

  const remainder = available.filter(
    (item) => item.candidate.deezerAlbumId !== featured.candidate.deezerAlbumId,
  );
  if (remainder.length === 0) {
    return { featured, shelves: [], rest: [] };
  }

  const groups = new Map<string, DiscoveryShelf>();
  for (const item of remainder) {
    const key = getGroupKey(item);
    const existing = groups.get(key);
    if (existing) {
      existing.items.push(item);
      continue;
    }

    const c = item.candidate;
    if (c.source === 'friend') {
      groups.set(key, {
        kind: 'friend',
        key,
        friendId: c.reason.friendId,
        friendDisplayName: c.reason.friendDisplayName,
        friendUsername: c.reason.friendUsername,
        items: [item],
      });
    } else {
      groups.set(key, {
        kind: 'seed',
        key,
        seedArtistId: c.seedArtistId,
        seedAlbumTitle: c.reason.seedAlbumTitle,
        seedScore: c.reason.seedScore,
        loved: c.reason.seedScore >= SEED_LOVE_MIN_SCORE,
        items: [item],
      });
    }
  }

  const shelves: DiscoveryShelf[] = [];
  for (const group of groups.values()) {
    if (group.items.length >= 2) {
      shelves.push(group);
    }
  }

  const rest = remainder.filter((item) => {
    const group = groups.get(getGroupKey(item));
    return group !== undefined && group.items.length < 2;
  });

  return { featured, shelves, rest };
}
