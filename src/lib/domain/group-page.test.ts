import { describe, expect, it } from 'vitest';
import {
  buildGroupTabHref,
  filterIndications,
  isGroupDetailRailPath,
  resolveFeaturedRoundView,
  resolveGroupTab,
  resolveUpcomingPicker,
  topViewerMatches,
} from './group-page';

describe('resolveGroupTab', () => {
  it('defaults to rodadas when the param is missing or empty', () => {
    expect(resolveGroupTab(undefined)).toEqual({ tab: 'rodadas', legacy: false, anchor: null });
    expect(resolveGroupTab('')).toEqual({ tab: 'rodadas', legacy: false, anchor: null });
  });

  it('accepts the four current tabs without marking them legacy', () => {
    expect(resolveGroupTab('rodadas')).toEqual({ tab: 'rodadas', legacy: false, anchor: null });
    expect(resolveGroupTab('indicacoes')).toEqual({
      tab: 'indicacoes',
      legacy: false,
      anchor: null,
    });
    expect(resolveGroupTab('ranking')).toEqual({ tab: 'ranking', legacy: false, anchor: null });
    expect(resolveGroupTab('membros')).toEqual({ tab: 'membros', legacy: false, anchor: null });
  });

  it('maps old links to the new tabs', () => {
    expect(resolveGroupTab('albuns')).toEqual({ tab: 'indicacoes', legacy: true, anchor: null });
    expect(resolveGroupTab('match')).toEqual({ tab: 'ranking', legacy: true, anchor: null });
    expect(resolveGroupTab('premios')).toEqual({
      tab: 'ranking',
      legacy: true,
      anchor: 'premios',
    });
    expect(resolveGroupTab('atividade')).toEqual({ tab: 'rodadas', legacy: true, anchor: null });
  });

  it('ignores case and surrounding spaces', () => {
    expect(resolveGroupTab(' Ranking ')).toEqual({ tab: 'ranking', legacy: false, anchor: null });
    expect(resolveGroupTab('ALBUNS')).toEqual({ tab: 'indicacoes', legacy: true, anchor: null });
  });

  it('uses the first value when the param repeats', () => {
    expect(resolveGroupTab(['membros', 'ranking'])).toEqual({
      tab: 'membros',
      legacy: false,
      anchor: null,
    });
    expect(resolveGroupTab([])).toEqual({ tab: 'rodadas', legacy: false, anchor: null });
  });

  it('falls back to rodadas for unknown values', () => {
    expect(resolveGroupTab('discos')).toEqual({ tab: 'rodadas', legacy: false, anchor: null });
  });
});

describe('buildGroupTabHref', () => {
  const id = 'g1';

  it('omits the param for the default tab', () => {
    expect(buildGroupTabHref(id, 'rodadas')).toBe('/grupos/g1');
  });

  it('adds the tab param for the other tabs', () => {
    expect(buildGroupTabHref(id, 'indicacoes')).toBe('/grupos/g1?aba=indicacoes');
    expect(buildGroupTabHref(id, 'membros')).toBe('/grupos/g1?aba=membros');
  });

  it('keeps the season and the awards anchor', () => {
    expect(buildGroupTabHref(id, 'ranking', { temporada: '2026-Q3', anchor: 'premios' })).toBe(
      '/grupos/g1?aba=ranking&temporada=2026-Q3#premios',
    );
    expect(buildGroupTabHref(id, 'ranking', { temporada: null, anchor: 'premios' })).toBe(
      '/grupos/g1?aba=ranking#premios',
    );
  });

  it('encodes the season value', () => {
    expect(buildGroupTabHref(id, 'ranking', { temporada: 'a b&c' })).toBe(
      '/grupos/g1?aba=ranking&temporada=a+b%26c',
    );
  });
});

describe('filterIndications', () => {
  const albums = [{ albumId: 'a' }, { albumId: 'b' }, { albumId: 'c' }, { albumId: 'd' }];

  it('removes albums that were picked for any round, keeping order', () => {
    expect(filterIndications(albums, ['c', 'a'])).toEqual([{ albumId: 'b' }, { albumId: 'd' }]);
  });

  it('ignores rounds without an album yet', () => {
    expect(filterIndications(albums, [null, undefined, 'b'])).toEqual([
      { albumId: 'a' },
      { albumId: 'c' },
      { albumId: 'd' },
    ]);
  });

  it('keeps every album when there are no rounds', () => {
    expect(filterIndications(albums, [])).toEqual(albums);
  });
});

describe('resolveFeaturedRoundView', () => {
  it('asks the picker to pick the album, as the primary action', () => {
    expect(
      resolveFeaturedRoundView({
        state: 'awaiting_pick',
        isViewerPicker: true,
        viewerHasReviewed: false,
      }),
    ).toEqual({ status: 'your_pick', cta: 'pick', ctaIsPrimary: true });
  });

  it('shows no button while another member picks', () => {
    expect(
      resolveFeaturedRoundView({
        state: 'awaiting_pick',
        isViewerPicker: false,
        viewerHasReviewed: false,
      }),
    ).toEqual({ status: 'other_pick', cta: null, ctaIsPrimary: false });
  });

  it('asks to rate an open round the viewer has not rated', () => {
    expect(
      resolveFeaturedRoundView({ state: 'open', isViewerPicker: false, viewerHasReviewed: false }),
    ).toEqual({ status: 'your_rating', cta: 'rate', ctaIsPrimary: true });
  });

  it('offers a neutral progress view once the viewer rated', () => {
    expect(
      resolveFeaturedRoundView({ state: 'open', isViewerPicker: true, viewerHasReviewed: true }),
    ).toEqual({ status: 'rated', cta: 'view_progress', ctaIsPrimary: false });
  });

  it('offers the reveal for a closed round', () => {
    expect(
      resolveFeaturedRoundView({ state: 'closed', isViewerPicker: false, viewerHasReviewed: true }),
    ).toEqual({ status: 'closed', cta: 'view_reveal', ctaIsPrimary: false });
  });
});

describe('topViewerMatches', () => {
  const pair = (a: string, b: string, finalMatch: number) => ({
    userA: { id: a },
    userB: { id: b },
    finalMatch,
  });

  it('keeps only pairs with the viewer, highest match first, at most three', () => {
    const pairs = [
      pair('me', 'x', 60),
      pair('y', 'z', 99),
      pair('w', 'me', 90),
      pair('me', 'v', 75),
      pair('u', 'me', 40),
    ];
    expect(topViewerMatches(pairs, 'me')).toEqual([
      pair('w', 'me', 90),
      pair('me', 'v', 75),
      pair('me', 'x', 60),
    ]);
  });

  it('respects a custom limit', () => {
    expect(topViewerMatches([pair('me', 'x', 60), pair('me', 'y', 70)], 'me', 1)).toEqual([
      pair('me', 'y', 70),
    ]);
  });

  it('returns nothing when the viewer has no pairs', () => {
    expect(topViewerMatches([pair('a', 'b', 80)], 'me')).toEqual([]);
  });
});

describe('resolveUpcomingPicker', () => {
  const member = (userId: string, rotationOrder: number, joinedAt = '2026-12-01T00:00:00Z') => ({
    userId,
    displayName: userId,
    rotationOrder,
    joinedAt,
  });
  const nina = member('nina', 1);
  const rafa = member('rafa', 2);
  const bia = member('bia', 3);
  const members = [nina, rafa, bia];
  const resolve = (
    pickerId: string | null,
    pickerRotationOrder: number | null,
    overrides: Partial<Parameters<typeof resolveUpcomingPicker<typeof nina>>[0]> = {},
  ) =>
    resolveUpcomingPicker({
      roundsEnabled: true,
      round: { pickerId, pickerRotationOrder },
      members,
      ...overrides,
    });

  it('returns the member after the current picker and wraps to the first', () => {
    expect(resolve('nina', 1)).toBe(rafa);
    expect(resolve('rafa', 2)).toBe(bia);
    expect(resolve('bia', 3)).toBe(nina);
  });

  it('follows the rotation when members arrive in another order, without reordering them', () => {
    const byRole = [bia, nina, rafa];
    expect(resolve('nina', 1, { members: byRole })).toBe(rafa);
    expect(byRole).toEqual([bia, nina, rafa]);
  });

  it('breaks rotation ties by join date', () => {
    const early = member('zeca', 2, '2026-12-01T00:00:00Z');
    const late = member('ana', 2, '2026-12-05T00:00:00Z');
    expect(resolve('nina', 1, { members: [late, early, nina] })).toBe(early);
  });

  it('uses the saved place in the rotation when the picker left the group', () => {
    expect(resolve('rafa', 2, { members: [nina, bia] })).toBe(bia);
    expect(resolve(null, 2, { members: [nina, bia] })).toBe(bia);
  });

  it('returns null when rounds are disabled or there is no round', () => {
    expect(resolve('nina', 1, { roundsEnabled: false })).toBeNull();
    expect(resolve('nina', 1, { round: null })).toBeNull();
  });

  it('returns null when nobody else would pick next', () => {
    expect(resolve('nina', 1, { members: [nina] })).toBeNull();
    // Rafa left and rejoined at the end of the rotation while their round was open.
    expect(resolve('rafa', 2, { members: [nina, member('rafa', 3)] })).toBeNull();
  });
});

describe('isGroupDetailRailPath', () => {
  it('matches only the group detail page route', () => {
    expect(isGroupDetailRailPath('/grupos/550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isGroupDetailRailPath('/grupos/abc/')).toBe(true);
  });

  it('does not match group subpages or other routes', () => {
    expect(isGroupDetailRailPath('/grupos')).toBe(false);
    expect(isGroupDetailRailPath('/grupos/')).toBe(false);
    expect(isGroupDetailRailPath('/grupos/abc/rodadas/1')).toBe(false);
    expect(isGroupDetailRailPath('/grupos/abc/configuracoes')).toBe(false);
    expect(isGroupDetailRailPath('/grupos/abc/retrospectiva')).toBe(false);
    expect(isGroupDetailRailPath('/')).toBe(false);
    expect(isGroupDetailRailPath('/em-alta')).toBe(false);
    expect(isGroupDetailRailPath(null)).toBe(false);
    expect(isGroupDetailRailPath(undefined)).toBe(false);
  });
});
