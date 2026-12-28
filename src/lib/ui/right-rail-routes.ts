export type RightRailKind =
  'home' | 'context' | 'notifications' | 'profile' | 'trending-people' | 'people';

export type RightRailContent = 'home' | 'album' | 'slot' | 'people';

export interface RightRailRoute {
  kind: RightRailKind;
  content: RightRailContent;
}

type RightRailRouteEntry =
  | {
      pattern: RegExp;
      kind: RightRailKind;
      content: 'slot';
      railPages: readonly [string, ...string[]];
    }
  | {
      pattern: RegExp;
      kind: RightRailKind;
      content: Exclude<RightRailContent, 'slot'>;
    };

const RIGHT_RAIL_ROUTES: readonly RightRailRouteEntry[] = [
  { pattern: /^\/$/, kind: 'home', content: 'home' },
  {
    pattern: /^\/em-alta\/?$/,
    kind: 'trending-people',
    content: 'slot',
    railPages: ['em-alta'],
  },
  {
    pattern: /^\/notificacoes\/?$/,
    kind: 'notifications',
    content: 'slot',
    railPages: ['notificacoes'],
  },
  // `/u/<username>` only: `/u/<username>/seguidores` and `/seguindo` keep the default rail.
  { pattern: /^\/u\/[^/]+\/?$/, kind: 'profile', content: 'slot', railPages: ['u/[username]'] },
  {
    pattern: /^\/album\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    kind: 'context',
    content: 'album',
  },
  // Non-UUID `/album/<slug>` (except `/album/deezer/...`) keeps the context label with who-to-follow.
  { pattern: /^\/album\/(?!deezer(?:\/|$))[^/]+\/?$/, kind: 'context', content: 'people' },
  { pattern: /^\/artista\/\d+\/?$/, kind: 'context', content: 'slot', railPages: ['artista/[id]'] },
  {
    pattern: /^\/match\/[^/]+\/?$/,
    kind: 'context',
    content: 'slot',
    railPages: ['match/[username]'],
  },
  { pattern: /^\/buscar\/?$/, kind: 'context', content: 'slot', railPages: ['buscar'] },
  { pattern: /^\/grupos\/[^/]+\/?$/, kind: 'context', content: 'slot', railPages: ['grupos/[id]'] },
  {
    pattern: /^\/grupos\/[^/]+\/rodadas\/[1-9]\d*\/?$/,
    kind: 'context',
    content: 'slot',
    railPages: ['grupos/[id]/rodadas/[number]'],
  },
  // Invalid round number on `/grupos/<id>/rodadas/<other>` keeps context label with who-to-follow.
  { pattern: /^\/grupos\/[^/]+\/rodadas\/[^/]+\/?$/, kind: 'context', content: 'people' },
  {
    pattern: /^\/(?:retrospectiva|grupos\/[^/]+\/retrospectiva)\/?$/,
    kind: 'context',
    content: 'slot',
    railPages: ['retrospectiva', 'grupos/[id]/retrospectiva'],
  },
];

export function listRightRailSlotPages(): readonly string[] {
  return RIGHT_RAIL_ROUTES.flatMap((entry) => (entry.content === 'slot' ? entry.railPages : []));
}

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
