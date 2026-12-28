import { describe, expect, it } from 'vitest';
import {
  buildGroupTabHref,
  buildPickerOrder,
  filterIndications,
  isGroupDetailRailPath,
  resolveFeaturedRoundView,
  resolveGroupTab,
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

describe('buildPickerOrder', () => {
  const nina = { userId: 'u1', displayName: 'Nina', rotationOrder: 1 };
  const leo = { userId: 'u2', displayName: 'Léo', rotationOrder: 2 };
  const bia = { userId: 'u3', displayName: 'Bia', rotationOrder: 3 };

  it('marks picking and next when the current round is awaiting_pick', () => {
    expect(
      buildPickerOrder([nina, leo, bia], {
        state: 'awaiting_pick',
        pickerId: 'u1',
        pickerRotationOrder: 1,
      }),
    ).toEqual([
      { member: nina, position: 1, status: 'picking' },
      { member: leo, position: 2, status: 'next' },
      { member: bia, position: 3, status: null },
    ]);
  });

  it('marks picked and next when the current round is open', () => {
    expect(
      buildPickerOrder([nina, leo, bia], {
        state: 'open',
        pickerId: 'u2',
        pickerRotationOrder: 2,
      }),
    ).toEqual([
      { member: nina, position: 1, status: null },
      { member: leo, position: 2, status: 'picked' },
      { member: bia, position: 3, status: 'next' },
    ]);
  });

  it('marks only next when the latest round is closed', () => {
    expect(
      buildPickerOrder([nina, leo, bia], {
        state: 'closed',
        pickerId: 'u1',
        pickerRotationOrder: 1,
      }),
    ).toEqual([
      { member: nina, position: 1, status: null },
      { member: leo, position: 2, status: 'next' },
      { member: bia, position: 3, status: null },
    ]);
  });

  it('wraps next around to the first member when the current picker is last', () => {
    expect(
      buildPickerOrder([nina, leo, bia], {
        state: 'open',
        pickerId: 'u3',
        pickerRotationOrder: 3,
      }),
    ).toEqual([
      { member: nina, position: 1, status: 'next' },
      { member: leo, position: 2, status: null },
      { member: bia, position: 3, status: 'picked' },
    ]);
  });

  it('uses pickerRotationOrder to find next when the current picker left the group', () => {
    expect(
      buildPickerOrder([nina, bia], {
        state: 'open',
        pickerId: 'u2',
        pickerRotationOrder: 2,
      }),
    ).toEqual([
      { member: nina, position: 1, status: null },
      { member: bia, position: 2, status: 'next' },
    ]);

    expect(
      buildPickerOrder([nina, leo], {
        state: 'awaiting_pick',
        pickerId: 'u3',
        pickerRotationOrder: 3,
      }),
    ).toEqual([
      { member: nina, position: 1, status: 'next' },
      { member: leo, position: 2, status: null },
    ]);
  });

  it('sorts members by rotationOrder even when provided out of order', () => {
    const rafa = { userId: 'u4', displayName: 'Rafa', rotationOrder: 2 };
    expect(
      buildPickerOrder([bia, rafa, nina], {
        state: 'open',
        pickerId: 'u1',
        pickerRotationOrder: 1,
      }),
    ).toEqual([
      { member: nina, position: 1, status: 'picked' },
      { member: rafa, position: 2, status: 'next' },
      { member: bia, position: 3, status: null },
    ]);
  });

  it('marks nobody as next when there is only one member', () => {
    expect(buildPickerOrder([nina], null)).toEqual([{ member: nina, position: 1, status: null }]);
    expect(
      buildPickerOrder([nina], {
        state: 'awaiting_pick',
        pickerId: 'u1',
        pickerRotationOrder: 1,
      }),
    ).toEqual([{ member: nina, position: 1, status: 'picking' }]);
  });

  it('marks the first member as next when there is no round yet and 2+ members', () => {
    expect(buildPickerOrder([bia, nina, leo], null)).toEqual([
      { member: nina, position: 1, status: 'next' },
      { member: leo, position: 2, status: null },
      { member: bia, position: 3, status: null },
    ]);
  });
});
