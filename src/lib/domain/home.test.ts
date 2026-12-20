import { describe, expect, it } from 'vitest';
import {
  HOME_MAX_OPEN_ROUNDS,
  homeFeedPageHref,
  homeFilterHref,
  homeTabHref,
  parseHomeView,
  splitOpenRounds,
} from './home';

describe('parseHomeView', () => {
  it('opens Amigos with the Tudo filter by default', () => {
    expect(parseHomeView(undefined)).toEqual({ tab: 'amigos', filter: 'tudo' });
    expect(parseHomeView('')).toEqual({ tab: 'amigos', filter: 'tudo' });
  });

  it('opens the Descobrir tab for aba=descobrir, ignoring case and spaces', () => {
    expect(parseHomeView('descobrir')).toEqual({ tab: 'descobrir', filter: 'tudo' });
    expect(parseHomeView(' DESCOBRIR ')).toEqual({ tab: 'descobrir', filter: 'tudo' });
  });

  it('keeps the old feed filter links on the Amigos tab', () => {
    expect(parseHomeView('grupos')).toEqual({ tab: 'amigos', filter: 'grupos' });
    expect(parseHomeView('seguindo')).toEqual({ tab: 'amigos', filter: 'seguindo' });
    expect(parseHomeView('tudo')).toEqual({ tab: 'amigos', filter: 'tudo' });
  });

  it('falls back to Amigos and Tudo for unknown values', () => {
    expect(parseHomeView('qualquer')).toEqual({ tab: 'amigos', filter: 'tudo' });
  });

  it('uses the first value when aba is repeated', () => {
    expect(parseHomeView(['descobrir', 'grupos'])).toEqual({ tab: 'descobrir', filter: 'tudo' });
    expect(parseHomeView(['seguindo', 'descobrir'])).toEqual({
      tab: 'amigos',
      filter: 'seguindo',
    });
  });
});

describe('home hrefs', () => {
  it('links each tab', () => {
    expect(homeTabHref('amigos')).toBe('/');
    expect(homeTabHref('descobrir')).toBe('/?aba=descobrir');
  });

  it('links each feed filter, keeping the old aba values', () => {
    expect(homeFilterHref('tudo')).toBe('/');
    expect(homeFilterHref('grupos')).toBe('/?aba=grupos');
    expect(homeFilterHref('seguindo')).toBe('/?aba=seguindo');
  });

  it('pages the feed with an encoded cursor', () => {
    expect(homeFeedPageHref('grupos', 'a b/c')).toBe('/?aba=grupos&cursor=a%20b%2Fc');
    expect(homeFeedPageHref('tudo', 'x')).toBe('/?aba=tudo&cursor=x');
  });
});

describe('splitOpenRounds', () => {
  it('shows up to 3 rounds', () => {
    expect(HOME_MAX_OPEN_ROUNDS).toBe(3);
    expect(splitOpenRounds([])).toEqual({ visible: [], hiddenCount: 0 });
    expect(splitOpenRounds([1, 2, 3])).toEqual({ visible: [1, 2, 3], hiddenCount: 0 });
  });

  it('counts the rounds left out past the limit', () => {
    expect(splitOpenRounds([1, 2, 3, 4])).toEqual({ visible: [1, 2, 3], hiddenCount: 1 });
    expect(splitOpenRounds([1, 2, 3, 4, 5, 6], 2)).toEqual({ visible: [1, 2], hiddenCount: 4 });
  });
});
