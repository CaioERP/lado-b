import { describe, expect, it } from 'vitest';
import {
  buildSongSearchAlbumHref,
  matchTrackForHint,
  normalizeTrackTitleForMatch,
  parseTrackHintParams,
} from './track-match';

describe('track-match', () => {
  it('normalizes accents, case, whitespace, and edition/remaster suffixes', () => {
    expect(normalizeTrackTitleForMatch('Tudo Que Você Podia Ser')).toBe('tudo que voce podia ser');
    expect(normalizeTrackTitleForMatch('  Tudo que voce podia ser (Remastered)  ')).toBe(
      'tudo que voce podia ser',
    );
    expect(normalizeTrackTitleForMatch('Nights - 2016 Remaster')).toBe('nights');
  });

  it('prefers deezer id over title or duration', () => {
    const tracks = [
      { id: 't-1', deezerId: 111, title: 'Nights', durationS: 307 },
      { id: 't-2', deezerId: 222, title: 'Solo', durationS: 257 },
    ];

    expect(
      matchTrackForHint(tracks, {
        deezerTrackId: 222,
        title: 'Nights',
        durationS: 307,
      }),
    ).toBe('t-2');
  });

  it('matches "Tudo Que Você Podia Ser" to "Tudo que voce podia ser (Remastered)"', () => {
    const tracks = [
      { id: 't-1', deezerId: null, title: 'Cais', durationS: 165 },
      {
        id: 't-2',
        deezerId: null,
        title: 'Tudo que voce podia ser (Remastered)',
        durationS: 177,
      },
    ];

    expect(
      matchTrackForHint(tracks, {
        deezerTrackId: 9999,
        title: 'Tudo Que Você Podia Ser',
        durationS: 177,
      }),
    ).toBe('t-2');
  });

  it('breaks title ties by closest duration', () => {
    const tracks = [
      { id: 't-short', deezerId: null, title: 'Intro', durationS: 45 },
      { id: 't-long', deezerId: null, title: 'Intro (Remastered)', durationS: 210 },
      { id: 't-mid', deezerId: null, title: 'Intro', durationS: 185 },
    ];

    expect(
      matchTrackForHint(tracks, {
        deezerTrackId: null,
        title: 'Intro',
        durationS: 190,
      }),
    ).toBe('t-mid');
  });

  it('returns null when nothing matches', () => {
    const tracks = [
      { id: 't-1', deezerId: 100, title: 'Cais', durationS: 165 },
      { id: 't-2', deezerId: 101, title: 'Paisagem Da Janela', durationS: 178 },
    ];

    expect(
      matchTrackForHint(tracks, {
        deezerTrackId: 999,
        title: 'Faixa Inexistente',
        durationS: 200,
      }),
    ).toBeNull();
  });

  it('validates track hint query params and builds clean album links', () => {
    expect(
      parseTrackHintParams({
        faixa: '123456',
        t: 'Tudo Que Você Podia Ser',
        d: '177',
      }),
    ).toEqual({
      deezerTrackId: 123456,
      title: 'Tudo Que Você Podia Ser',
      durationS: 177,
    });

    expect(parseTrackHintParams({ faixa: '-5', t: 'a'.repeat(201), d: '9999' })).toBeNull();
    expect(parseTrackHintParams({ faixa: '42', d: '7200' })).toEqual({
      deezerTrackId: 42,
      title: null,
      durationS: 7200,
    });
    expect(parseTrackHintParams({ faixa: '42', d: '7201' })).toEqual({
      deezerTrackId: 42,
      title: null,
      durationS: null,
    });

    expect(
      buildSongSearchAlbumHref({
        albumDeezerId: 104485932,
        deezerTrackId: 1001,
        title: 'Tudo Que Você Podia Ser',
        durationS: 177,
      }),
    ).toBe('/album/deezer/104485932?faixa=1001&t=Tudo%20Que%20Voc%C3%AA%20Podia%20Ser&d=177');
  });
});
