import { describe, expect, it } from 'vitest';
import {
  resolveRightRailRoute,
  type RightRailContent,
  type RightRailKind,
} from './right-rail-routes';

const CASES: Array<[string, RightRailKind, RightRailContent]> = [
  ['/', 'home', 'home'],
  ['/em-alta', 'trending-people', 'slot'],
  ['/em-alta/', 'trending-people', 'slot'],
  ['/em-altax', 'people', 'people'],
  ['/notificacoes', 'notifications', 'slot'],
  ['/Notificacoes', 'notifications', 'slot'],
  ['/notificacoes/extra', 'people', 'people'],
  ['/u/nina', 'profile', 'slot'],
  ['/u/Nina/', 'profile', 'slot'],
  ['/u/nina/seguidores', 'people', 'people'],
  ['/u', 'people', 'people'],
  ['/album/123e4567-e89b-12d3-a456-426614174000', 'context', 'album'],
  ['/album/123E4567-E89B-12D3-A456-426614174000', 'context', 'album'],
  ['/album/not-a-uuid', 'context', 'people'],
  ['/album/deezer/12345', 'people', 'people'],
  ['/artista/232', 'context', 'slot'],
  ['/artista/abc', 'people', 'people'],
  ['/match/rafa', 'context', 'slot'],
  ['/match/rafa/extra', 'people', 'people'],
  ['/buscar', 'context', 'slot'],
  ['/buscarx', 'people', 'people'],
  ['/grupos', 'people', 'people'],
  ['/grupos/abc', 'context', 'slot'],
  ['/grupos/abc/', 'context', 'slot'],
  ['/grupos/abc/rodadas/3', 'context', 'slot'],
  ['/grupos/abc/rodadas/0', 'context', 'people'],
  ['/grupos/abc/rodadas/foo', 'context', 'people'],
  ['/grupos/abc/rodadas/1/extra', 'people', 'people'],
  ['/grupos/abc/configuracoes', 'people', 'people'],
  ['/grupos/abc/retrospectiva', 'context', 'slot'],
  ['/retrospectiva', 'context', 'slot'],
  ['/retrospectiva/extra', 'people', 'people'],
  ['/descobrir', 'people', 'people'],
  ['/fila', 'people', 'people'],
  ['/album/123e4567-e89b-12d3-a456-426614174000/', 'context', 'people'],
  ['/album/x/algo', 'people', 'people'],
  ['/album/deezer', 'people', 'people'],
  ['/artista/1/', 'context', 'slot'],
  ['/match/x/', 'context', 'slot'],
  ['/buscar/', 'context', 'slot'],
  ['/grupos/x/retrospectiva/', 'context', 'slot'],
  ['/grupos/x/rodadas/1/', 'context', 'slot'],
  ['/u/', 'people', 'people'],
  ['/u/x/seguindo', 'people', 'people'],
];

describe('resolveRightRailRoute', () => {
  it.each(CASES)('resolves %s to { kind: %s, content: %s }', (path, kind, content) => {
    expect(resolveRightRailRoute(path)).toEqual({ kind, content });
  });

  it('treats null, undefined, and empty string as home', () => {
    expect(resolveRightRailRoute(null)).toEqual({ kind: 'home', content: 'home' });
    expect(resolveRightRailRoute(undefined)).toEqual({ kind: 'home', content: 'home' });
    expect(resolveRightRailRoute('')).toEqual({ kind: 'home', content: 'home' });
  });
});
