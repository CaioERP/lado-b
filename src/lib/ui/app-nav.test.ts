import { describe, expect, it } from 'vitest';
import {
  BOTTOM_NAV_KEYS,
  isMatchRailPath,
  isNavItemActive,
  isRetroRailPath,
  isSearchRailPath,
  resolveRightRail,
  SIDEBAR_NAV_KEYS,
} from './app-nav';

describe('nav items', () => {
  it('lists 6 sidebar items: Início, Grupos, Buscar, Fila, Notificações, Perfil', () => {
    expect(SIDEBAR_NAV_KEYS).toEqual([
      'home',
      'groups',
      'search',
      'queue',
      'notifications',
      'profile',
    ]);
  });

  it('keeps the 5 bottom bar items', () => {
    expect(BOTTOM_NAV_KEYS).toEqual(['home', 'groups', 'search', 'queue', 'profile']);
  });
});

describe('isNavItemActive', () => {
  it('lights Início on the home screen and on the full Descobrir and Em alta pages', () => {
    for (const path of ['/', '/descobrir', '/Descobrir', '/em-alta', '/em-alta/', '/em-alta/x']) {
      expect(isNavItemActive(path, 'home', 'nina')).toBe(true);
    }
    expect(isNavItemActive('/descobrir', 'search', 'nina')).toBe(false);
    expect(isNavItemActive('/em-alta', 'search', 'nina')).toBe(false);
  });

  it('lights Buscar only on /buscar', () => {
    expect(isNavItemActive('/buscar', 'search', 'nina')).toBe(true);
    expect(isNavItemActive('/buscar/x', 'search', 'nina')).toBe(true);
    expect(isNavItemActive('/buscar', 'home', 'nina')).toBe(false);
    expect(isNavItemActive('/buscarx', 'search', 'nina')).toBe(false);
  });

  it('lights Grupos, Fila and Notificações on their pages', () => {
    expect(isNavItemActive('/grupos/abc/rodadas/2', 'groups', 'nina')).toBe(true);
    expect(isNavItemActive('/fila', 'queue', 'nina')).toBe(true);
    expect(isNavItemActive('/notificacoes', 'notifications', 'nina')).toBe(true);
    expect(isNavItemActive('/', 'groups', 'nina')).toBe(false);
  });

  it('lights Perfil on the own profile, settings and the Retrospectiva opened from it', () => {
    expect(isNavItemActive('/u/Nina', 'profile', 'nina')).toBe(true);
    expect(isNavItemActive('/u/nina/seguindo', 'profile', 'nina')).toBe(true);
    expect(isNavItemActive('/perfil/editar', 'profile', 'nina')).toBe(true);
    expect(isNavItemActive('/retrospectiva', 'profile', 'nina')).toBe(true);
    expect(isNavItemActive('/u/rafa', 'profile', 'nina')).toBe(false);
  });
});

describe('resolveRightRail', () => {
  it('shows the home rail (open rounds + who to follow) on Início', () => {
    expect(resolveRightRail('/')).toBe('home');
  });

  it('routes /em-alta to the active reviewers rail ("Quem mais avaliou")', () => {
    expect(resolveRightRail('/em-alta')).toBe('trending-people');
    expect(resolveRightRail('/em-alta/')).toBe('trending-people');
  });

  it('marks album, artist, match, search, group and round pages as a contextual rail (their own content, generic label)', () => {
    expect(resolveRightRail('/album/7c9e6679-7425-40de-944b-e07fc1f90ae7')).toBe('context');
    expect(resolveRightRail('/artista/232')).toBe('context');
    expect(resolveRightRail('/artista/232/')).toBe('context');
    expect(resolveRightRail('/match/rafa')).toBe('context');
    expect(resolveRightRail('/match/Rafa/')).toBe('context');
    expect(isMatchRailPath('/match/rafa')).toBe(true);
    expect(isMatchRailPath('/match')).toBe(false);
    expect(isMatchRailPath('/match/rafa/extra')).toBe(false);
    expect(resolveRightRail('/buscar')).toBe('context');
    expect(resolveRightRail('/buscar/')).toBe('context');
    expect(isSearchRailPath('/buscar')).toBe(true);
    expect(isSearchRailPath('/buscarx')).toBe(false);
    expect(resolveRightRail('/grupos/7c9e6679-7425-40de-944b-e07fc1f90ae7')).toBe('context');
    expect(resolveRightRail('/grupos/7c9e6679-7425-40de-944b-e07fc1f90ae7/rodadas/3')).toBe(
      'context',
    );
    expect(resolveRightRail('/retrospectiva')).toBe('context');
    expect(resolveRightRail('/retrospectiva/')).toBe('context');
    expect(resolveRightRail('/grupos/7c9e6679-7425-40de-944b-e07fc1f90ae7/retrospectiva')).toBe(
      'context',
    );
    expect(isRetroRailPath('/retrospectiva')).toBe(true);
    expect(isRetroRailPath('/grupos/7c9e6679-7425-40de-944b-e07fc1f90ae7/retrospectiva')).toBe(
      true,
    );
    expect(isRetroRailPath('/retrospectiva/extra')).toBe(false);
    expect(isRetroRailPath('/retrospectivax')).toBe(false);
  });

  it('marks /notificacoes as its own notifications rail (Para fazer + Avisos no celular)', () => {
    expect(resolveRightRail('/notificacoes')).toBe('notifications');
    expect(resolveRightRail('/notificacoes/')).toBe('notifications');
    expect(resolveRightRail('/Notificacoes')).toBe('notifications');
  });

  it('marks a profile as its own rail, but not its followers/following lists', () => {
    expect(resolveRightRail('/u/nina')).toBe('profile');
    expect(resolveRightRail('/u/nina/')).toBe('profile');
    expect(resolveRightRail('/u/Nina')).toBe('profile');
    expect(resolveRightRail('/u/nina/seguidores')).toBe('trending');
    expect(resolveRightRail('/u/nina/seguindo')).toBe('trending');
    expect(resolveRightRail('/u')).toBe('trending');
    expect(resolveRightRail('/u/')).toBe('trending');
  });

  it('keeps the trending rail on the other pages', () => {
    expect(resolveRightRail('/descobrir')).toBe('trending');
    expect(resolveRightRail('/grupos')).toBe('trending');
    expect(resolveRightRail('/album/deezer/12345')).toBe('trending');
    expect(resolveRightRail('/em-altaX')).toBe('trending');
    expect(resolveRightRail('/notificacoesX')).toBe('trending');
  });
});
