import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  listRightRailSlotPages,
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

function collectRailPages(rootDir: string, currentDir = rootDir): string[] {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const pages: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      pages.push(...collectRailPages(rootDir, fullPath));
    } else if (entry.isFile() && entry.name === 'page.tsx') {
      const relativeFolder = path.relative(rootDir, currentDir).split(path.sep).join('/');
      if (relativeFolder.length > 0) {
        pages.push(relativeFolder);
      }
    }
  }

  return pages.sort();
}

describe('listRightRailSlotPages', () => {
  it('has a @rail page for every slot route and a slot route for every @rail page', () => {
    const railDir = path.resolve(process.cwd(), 'src/app/(app)/@rail');
    const diskPages = new Set(collectRailPages(railDir));
    const tablePages = new Set(listRightRailSlotPages());

    const onlyOnDisk = [...diskPages].filter((page) => !tablePages.has(page)).sort();
    const onlyInTable = [...tablePages].filter((page) => !diskPages.has(page)).sort();

    if (onlyOnDisk.length > 0 || onlyInTable.length > 0) {
      expect.fail(
        `@rail e RIGHT_RAIL_ROUTES divergiram — só em @rail: [${onlyOnDisk.join(', ')}]; só na tabela: [${onlyInTable.join(', ')}]`,
      );
    }
  });

  it('resolves a sample path of every slot page to the slot content', () => {
    for (const page of listRightRailSlotPages()) {
      const sample =
        '/' +
        page.replaceAll('[id]', '123').replaceAll('[number]', '1').replaceAll('[username]', 'nina');
      expect(resolveRightRailRoute(sample).content, `Expected ${sample} to resolve to slot`).toBe(
        'slot',
      );
    }
  });
});
