import { describe, expect, it } from 'vitest';
import { resolveAlbumYear } from './album';
import {
  computeGroupFavoriteTrack,
  computeTrackVisibleStats,
  deriveViewerFavoriteTrack,
  formatTrackDisplayTitle,
  summarizeAlbumTrackRatings,
} from './track-rating';

describe('resolveAlbumYear', () => {
  it('prefers original_year over year when present', () => {
    expect(resolveAlbumYear({ original_year: 1972, year: 2003 })).toBe(1972);
    expect(resolveAlbumYear({ originalYear: 1972, year: 2010 })).toBe(1972);
  });

  it('falls back to year when original_year is null or undefined', () => {
    expect(resolveAlbumYear({ original_year: null, year: 2016 })).toBe(2016);
    expect(resolveAlbumYear({ year: 2024 })).toBe(2024);
  });

  it('returns null for missing or out-of-range years', () => {
    expect(resolveAlbumYear(null)).toBeNull();
    expect(resolveAlbumYear(undefined)).toBeNull();
    expect(resolveAlbumYear({ original_year: null, year: null })).toBeNull();
    expect(resolveAlbumYear({ original_year: 1850, year: 1995 })).toBe(1995);
    expect(resolveAlbumYear({ original_year: 2200, year: 1800 })).toBeNull();
  });
});

describe('track-rating aggregation helpers', () => {
  it('summarizes album track ratings separating viewer score from others', () => {
    const summaries = summarizeAlbumTrackRatings(
      [
        { trackId: 't1', userId: 'viewer', score: 9.0 },
        { trackId: 't1', userId: 'friend1', score: 8.0 },
        { trackId: 't2', userId: 'friend1', score: 7.5 },
        { trackId: 't2', userId: 'friend2', score: 9.5 },
      ],
      'viewer',
    );

    expect(summaries['t1']).toEqual({
      trackId: 't1',
      viewerScore: 9,
      averageScore: 8.5,
      ratingCount: 2,
      otherSum: 8,
      otherCount: 1,
    });

    expect(summaries['t2']).toEqual({
      trackId: 't2',
      viewerScore: null,
      averageScore: 8.5,
      ratingCount: 2,
      otherSum: 17,
      otherCount: 2,
    });
  });

  it('recomputes track visible stats accurately on optimistic viewer edit or removal', () => {
    expect(computeTrackVisibleStats(8, 1, 9)).toEqual({ averageScore: 8.5, ratingCount: 2 });
    expect(computeTrackVisibleStats(8, 1, null)).toEqual({ averageScore: 8, ratingCount: 1 });
    expect(computeTrackVisibleStats(0, 0, 9.5)).toEqual({ averageScore: 9.5, ratingCount: 1 });
    expect(computeTrackVisibleStats(0, 0, null)).toEqual({ averageScore: null, ratingCount: 0 });
  });

  it('computes group favorite track requiring at least 2 ratings and deterministic tie-breaking', () => {
    const tracks = [
      { id: 't1', title: 'Faixa 1', discNumber: 1, position: 1 },
      { id: 't2', title: 'Faixa 2', discNumber: 1, position: 2 },
      { id: 't3', title: 'Faixa 3', discNumber: 1, position: 3 },
    ];

    // t1 has 1 rating of 10 (below min 2), t2 has avg 9.0 (2 ratings), t3 has avg 9.0 (3 ratings)
    const fav = computeGroupFavoriteTrack(
      [
        { trackId: 't1', score: 10 },
        { trackId: 't2', score: 9.0 },
        { trackId: 't2', score: 9.0 },
        { trackId: 't3', score: 8.5 },
        { trackId: 't3', score: 9.0 },
        { trackId: 't3', score: 9.5 },
      ],
      tracks,
    );

    expect(fav).toEqual({
      trackId: 't3',
      title: 'Faixa 3',
      discNumber: 1,
      position: 3,
      averageScore: 9,
      ratingCount: 3,
    });

    // Returns null when no track has >= 2 ratings
    expect(computeGroupFavoriteTrack([{ trackId: 't1', score: 10 }], tracks)).toBeNull();
  });

  it('strips trailing remaster/edition suffixes from track display titles while preserving real subtitles', () => {
    expect(formatTrackDisplayTitle('Miserere Nobis (Remastered)')).toBe('Miserere Nobis');
    expect(formatTrackDisplayTitle('Baby (Remastered 2003)')).toBe('Baby');
    expect(formatTrackDisplayTitle('Três Caravelas (Las Tres Carabelas) (Remastered)')).toBe(
      'Três Caravelas (Las Tres Carabelas)',
    );
    expect(formatTrackDisplayTitle('One More Time - Deluxe Edition')).toBe('One More Time');
    expect(formatTrackDisplayTitle('   ')).toBe('');
  });

  it('derives viewer favorite track from highest per-track score with deterministic tie-breaking', () => {
    const tracks = [
      { id: 't1', title: 'Miserere Nobis (Remastered)', discNumber: 1, position: 1 },
      { id: 't2', title: 'Coração Materno (Remastered)', discNumber: 1, position: 2 },
      { id: 't3', title: 'Baby (Remastered)', discNumber: 1, position: 3 },
    ];

    expect(deriveViewerFavoriteTrack(tracks, {})).toBeNull();
    expect(deriveViewerFavoriteTrack(tracks, { t1: null, t2: undefined })).toBeNull();

    expect(deriveViewerFavoriteTrack(tracks, { t1: 8.5, t2: 9.5, t3: 9.5 })).toEqual({
      trackId: 't2',
      title: 'Coração Materno',
      score: 9.5,
      discNumber: 1,
      position: 2,
    });
  });
});
