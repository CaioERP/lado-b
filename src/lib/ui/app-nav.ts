export type NavKey = 'home' | 'groups' | 'search' | 'queue' | 'notifications' | 'profile';

/** Desktop sidebar: the same map as the phone, plus Notificações (the phone has the bell on top). */
export const SIDEBAR_NAV_KEYS: readonly NavKey[] = [
  'home',
  'groups',
  'search',
  'queue',
  'notifications',
  'profile',
];

export const BOTTOM_NAV_KEYS: readonly NavKey[] = ['home', 'groups', 'search', 'queue', 'profile'];

function isUnder(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

export function isNavItemActive(pathname: string, key: NavKey, username: string): boolean {
  const path = pathname.toLowerCase();

  switch (key) {
    case 'home':
      // /descobrir and /em-alta are opened from the home Descobrir tab.
      return path === '/' || isUnder(path, '/descobrir') || isUnder(path, '/em-alta');
    case 'groups':
      return isUnder(path, '/grupos');
    case 'search':
      return isUnder(path, '/buscar');
    case 'queue':
      return isUnder(path, '/fila');
    case 'notifications':
      return isUnder(path, '/notificacoes');
    case 'profile':
      // The Retrospectiva is opened from the viewer's own profile.
      return (
        isUnder(path, '/perfil') ||
        isUnder(path, `/u/${username.toLowerCase()}`) ||
        isUnder(path, '/retrospectiva')
      );
  }
}

export type RightRailKind =
  'home' | 'context' | 'notifications' | 'profile' | 'trending-people' | 'people';

/** `/album/<id>` (not `/album/deezer/<id>`), `/grupos/<id>` and `/grupos/<id>/rodadas/<n>`. */
const CONTEXT_RAIL_PATH_RE =
  /^\/(?:album\/(?!deezer(?:\/|$))[^/]+|grupos\/[^/]+(?:\/rodadas\/[^/]+)?)\/?$/;

const NOTIFICATIONS_RAIL_PATH_RE = /^\/notificacoes\/?$/;

/** `/u/<username>` only: `/u/<username>/seguidores` and `/seguindo` keep the default rail. */
const PROFILE_RAIL_PATH_RE = /^\/u\/[^/]+\/?$/;

const ARTIST_RAIL_PATH_RE = /^\/artista\/\d+\/?$/;

const MATCH_RAIL_PATH_RE = /^\/match\/[^/]+\/?$/;

const SEARCH_RAIL_PATH_RE = /^\/buscar\/?$/;

const TRENDING_RAIL_PATH_RE = /^\/em-alta\/?$/;

const RETRO_RAIL_PATH_RE = /^\/(?:retrospectiva|grupos\/[^/]+\/retrospectiva)\/?$/;

export function isProfileRailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && PROFILE_RAIL_PATH_RE.test((pathname ?? '').toLowerCase());
}

export function isArtistRailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && ARTIST_RAIL_PATH_RE.test((pathname ?? '').toLowerCase());
}

export function isMatchRailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && MATCH_RAIL_PATH_RE.test((pathname ?? '').toLowerCase());
}

export function isSearchRailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && SEARCH_RAIL_PATH_RE.test((pathname ?? '').toLowerCase());
}

export function isTrendingRailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && TRENDING_RAIL_PATH_RE.test((pathname ?? '').toLowerCase());
}

export function isRetroRailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname) && RETRO_RAIL_PATH_RE.test((pathname ?? '').toLowerCase());
}

/**
 * Which desktop right rail (xl+) a route shows. `context` routes render their own rail (album
 * tracks, artist friends, match suggestions/genres, search rail, group, round, or retrospective
 * details) inside the same shell, so the shell gets a generic label; `/notificacoes` renders its
 * own rail (to-do tasks + phone alerts), `/u/<username>` renders the profile rail, `/em-alta`
 * renders the active reviewers list ("Quem mais avaliou"), and the remaining routes show who to
 * follow ("Quem seguir").
 */
export function resolveRightRail(pathname: string): RightRailKind {
  const path = pathname.toLowerCase();
  if (path === '/') {
    return 'home';
  }
  if (TRENDING_RAIL_PATH_RE.test(path)) {
    return 'trending-people';
  }
  if (NOTIFICATIONS_RAIL_PATH_RE.test(path)) {
    return 'notifications';
  }
  if (PROFILE_RAIL_PATH_RE.test(path)) {
    return 'profile';
  }
  if (
    CONTEXT_RAIL_PATH_RE.test(path) ||
    ARTIST_RAIL_PATH_RE.test(path) ||
    MATCH_RAIL_PATH_RE.test(path) ||
    SEARCH_RAIL_PATH_RE.test(path) ||
    RETRO_RAIL_PATH_RE.test(path)
  ) {
    return 'context';
  }
  return 'people';
}
