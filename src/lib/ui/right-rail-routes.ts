export type RightRailKind =
  'home' | 'context' | 'notifications' | 'profile' | 'trending-people' | 'people';

export type RightRailContent = 'home' | 'album' | 'slot' | 'people';

export interface RightRailRoute {
  kind: RightRailKind;
  content: RightRailContent;
}

interface RightRailRouteEntry {
  pattern: RegExp;
  kind: RightRailKind;
  content: RightRailContent;
}

const RIGHT_RAIL_ROUTES: readonly RightRailRouteEntry[] = [
  { pattern: /^\/$/, kind: 'home', content: 'home' },
  { pattern: /^\/em-alta\/?$/, kind: 'trending-people', content: 'slot' },
  { pattern: /^\/notificacoes\/?$/, kind: 'notifications', content: 'slot' },
  // `/u/<username>` only: `/u/<username>/seguidores` and `/seguindo` keep the default rail.
  { pattern: /^\/u\/[^/]+\/?$/, kind: 'profile', content: 'slot' },
  {
    pattern: /^\/album\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    kind: 'context',
    content: 'album',
  },
  // Non-UUID `/album/<slug>` (except `/album/deezer/...`) keeps the context label with who-to-follow.
  { pattern: /^\/album\/(?!deezer(?:\/|$))[^/]+\/?$/, kind: 'context', content: 'people' },
  { pattern: /^\/artista\/\d+\/?$/, kind: 'context', content: 'slot' },
  { pattern: /^\/match\/[^/]+\/?$/, kind: 'context', content: 'slot' },
  { pattern: /^\/buscar\/?$/, kind: 'context', content: 'slot' },
  { pattern: /^\/grupos\/[^/]+\/?$/, kind: 'context', content: 'slot' },
  { pattern: /^\/grupos\/[^/]+\/rodadas\/[1-9]\d*\/?$/, kind: 'context', content: 'slot' },
  // Invalid round number on `/grupos/<id>/rodadas/<other>` keeps context label with who-to-follow.
  { pattern: /^\/grupos\/[^/]+\/rodadas\/[^/]+\/?$/, kind: 'context', content: 'people' },
  {
    pattern: /^\/(?:retrospectiva|grupos\/[^/]+\/retrospectiva)\/?$/,
    kind: 'context',
    content: 'slot',
  },
];

const DEFAULT_RIGHT_RAIL_ROUTE: RightRailRoute = { kind: 'people', content: 'people' };

/**
 * Resolves the desktop right rail (xl+) label kind and content slot for a pathname.
 * First matching entry wins; unknown routes fall back to the who-to-follow rail (`people`).
 */
export function resolveRightRailRoute(pathname: string | null | undefined): RightRailRoute {
  const path = (pathname || '/').toLowerCase();
  for (const entry of RIGHT_RAIL_ROUTES) {
    if (entry.pattern.test(path)) {
      return { kind: entry.kind, content: entry.content };
    }
  }
  return DEFAULT_RIGHT_RAIL_ROUTE;
}
