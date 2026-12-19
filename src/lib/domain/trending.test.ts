import { describe, expect, it } from 'vitest';
import {
  parseTrendingSort,
  pickTrendingReviewers,
  rankTrendingAlbums,
  TRENDING_MIN_REVIEWS_FOR_SCORE,
  type TrendingAlbumSummary,
  type TrendingAuthor,
  type TrendingReviewInput,
} from './trending';

function makeAuthor(id: string, username: string, displayName = username): TrendingAuthor {
  return {
    id,
    username,
    displayName,
    avatarUrl: null,
    avatarColor: '#E5A93B',
  };
}

function makeAlbum(id: string, title: string, artist = 'Artist'): TrendingAlbumSummary {
  return {
    id,
    title,
    artist,
    year: 1972,
    coverUrl: null,
  };
}

function makeReview(
  overrides: Partial<TrendingReviewInput> & {
    id: string;
    album: TrendingAlbumSummary;
    author: TrendingAuthor;
    score: number;
    createdAt: string;
  },
): TrendingReviewInput {
  return {
    id: overrides.id,
    userId: overrides.userId ?? overrides.author.id,
    albumId: overrides.albumId ?? overrides.album.id,
    score: overrides.score,
    body: overrides.body ?? null,
    createdAt: overrides.createdAt,
    album: overrides.album,
    author: overrides.author,
  };
}

describe('parseTrendingSort', () => {
  it('defaults to avaliados for missing, empty, or unknown params', () => {
    expect(parseTrendingSort(undefined)).toBe('avaliados');
    expect(parseTrendingSort(null)).toBe('avaliados');
    expect(parseTrendingSort('')).toBe('avaliados');
    expect(parseTrendingSort('avaliados')).toBe('avaliados');
    expect(parseTrendingSort('random')).toBe('avaliados');
  });

  it('parses nota case-insensitively and from arrays', () => {
    expect(parseTrendingSort('nota')).toBe('nota');
    expect(parseTrendingSort('  NOTA  ')).toBe('nota');
    expect(parseTrendingSort(['nota', 'avaliados'])).toBe('nota');
    expect(parseTrendingSort(['avaliados', 'nota'])).toBe('avaliados');
  });
});

describe('rankTrendingAlbums', () => {
  const nina = makeAuthor('u-nina', 'nina', 'Nina');
  const leo = makeAuthor('u-leo', 'leo', 'Léo');
  const rafa = makeAuthor('u-rafa', 'rafa', 'Rafa');
  const theo = makeAuthor('u-theo', 'theo', 'Theo');
  const bia = makeAuthor('u-bia', 'bia', 'Bia');
  const caio = makeAuthor('u-caio', 'caio', 'Caio');

  const albumA = makeAlbum('a-1', 'Clube da Esquina', 'Milton Nascimento');
  const albumB = makeAlbum('a-2', 'Acabou Chorare', 'Novos Baianos');
  const albumC = makeAlbum('a-3', 'Discovery', 'Daft Punk');
  const albumD = makeAlbum('a-4', 'Tropicália', 'Caetano Veloso');

  it('ranks by review count desc, then average desc, then latest review desc in avaliados mode', () => {
    const rows: TrendingReviewInput[] = [
      // albumA: 3 reviews, avg 8.0
      makeReview({
        id: 'r1',
        album: albumA,
        author: nina,
        score: 8,
        createdAt: '2026-12-18T10:00:00Z',
      }),
      makeReview({
        id: 'r2',
        album: albumA,
        author: leo,
        score: 8,
        createdAt: '2026-12-18T11:00:00Z',
      }),
      makeReview({
        id: 'r3',
        album: albumA,
        author: rafa,
        score: 8,
        createdAt: '2026-12-18T12:00:00Z',
      }),
      // albumB: 2 reviews, avg 9.0, older
      makeReview({
        id: 'r4',
        album: albumB,
        author: nina,
        score: 9,
        createdAt: '2026-12-17T10:00:00Z',
      }),
      makeReview({
        id: 'r5',
        album: albumB,
        author: leo,
        score: 9,
        createdAt: '2026-12-17T11:00:00Z',
      }),
      // albumC: 2 reviews, avg 9.0, newer (wins tie against albumB)
      makeReview({
        id: 'r6',
        album: albumC,
        author: nina,
        score: 9,
        createdAt: '2026-12-18T15:00:00Z',
      }),
      makeReview({
        id: 'r7',
        album: albumC,
        author: rafa,
        score: 9,
        createdAt: '2026-12-18T16:00:00Z',
      }),
      // albumD: 2 reviews, avg 7.5
      makeReview({
        id: 'r8',
        album: albumD,
        author: theo,
        score: 7.5,
        createdAt: '2026-12-19T00:00:00Z',
      }),
      makeReview({
        id: 'r9',
        album: albumD,
        author: bia,
        score: 7.5,
        createdAt: '2026-12-19T01:00:00Z',
      }),
    ];

    const ranked = rankTrendingAlbums(rows, { sort: 'avaliados' });
    expect(ranked.map((item) => item.album.id)).toEqual(['a-1', 'a-3', 'a-2', 'a-4']);
    expect(ranked[0]?.reviewCount).toBe(3);
    expect(ranked[0]?.averageScore).toBe(8);
    expect(ranked[0]?.formattedAverage).toBe('8.0');
  });

  it('enforces minimum review count and sorts by average desc, count desc, latest desc in nota mode', () => {
    expect(TRENDING_MIN_REVIEWS_FOR_SCORE).toBe(2);

    const rows: TrendingReviewInput[] = [
      // Single 10.0 review -> excluded in nota mode
      makeReview({
        id: 'r1',
        album: albumD,
        author: nina,
        score: 10,
        createdAt: '2026-12-19T10:00:00Z',
      }),
      // albumA: 2 reviews, avg 9.0 (older)
      makeReview({
        id: 'r2',
        album: albumA,
        author: nina,
        score: 9,
        createdAt: '2026-12-17T10:00:00Z',
      }),
      makeReview({
        id: 'r3',
        album: albumA,
        author: leo,
        score: 9,
        createdAt: '2026-12-17T12:00:00Z',
      }),
      // albumB: 3 reviews, avg 9.0 (wins tie on avg via higher review count)
      makeReview({
        id: 'r4',
        album: albumB,
        author: nina,
        score: 9,
        createdAt: '2026-12-16T10:00:00Z',
      }),
      makeReview({
        id: 'r5',
        album: albumB,
        author: leo,
        score: 9,
        createdAt: '2026-12-16T11:00:00Z',
      }),
      makeReview({
        id: 'r6',
        album: albumB,
        author: rafa,
        score: 9,
        createdAt: '2026-12-16T12:00:00Z',
      }),
      // albumC: 2 reviews, avg 9.5 (highest avg)
      makeReview({
        id: 'r7',
        album: albumC,
        author: theo,
        score: 9.5,
        createdAt: '2026-12-15T10:00:00Z',
      }),
      makeReview({
        id: 'r8',
        album: albumC,
        author: bia,
        score: 9.5,
        createdAt: '2026-12-15T11:00:00Z',
      }),
    ];

    const ranked = rankTrendingAlbums(rows, { sort: 'nota' });
    expect(ranked.map((item) => item.album.id)).toEqual(['a-3', 'a-2', 'a-1']);
    expect(ranked[0]?.averageScore).toBe(9.5);
    expect(ranked[1]?.reviewCount).toBe(3);
  });

  it('caps distinct reviewers at 5 ordered most recent first', () => {
    const rows: TrendingReviewInput[] = [
      makeReview({
        id: 'r1',
        album: albumA,
        author: nina,
        score: 8,
        createdAt: '2026-12-13T10:00:00Z',
      }),
      makeReview({
        id: 'r2',
        album: albumA,
        author: leo,
        score: 8.5,
        createdAt: '2026-12-14T10:00:00Z',
      }),
      makeReview({
        id: 'r3',
        album: albumA,
        author: rafa,
        score: 9,
        createdAt: '2026-12-15T10:00:00Z',
      }),
      makeReview({
        id: 'r4',
        album: albumA,
        author: theo,
        score: 7.5,
        createdAt: '2026-12-16T10:00:00Z',
      }),
      // Duplicate author (defensive)
      makeReview({
        id: 'r5',
        album: albumA,
        author: bia,
        score: 9.5,
        createdAt: '2026-12-17T10:00:00Z',
      }),
      makeReview({
        id: 'r6',
        album: albumA,
        author: bia,
        score: 9.5,
        createdAt: '2026-12-18T10:00:00Z',
      }),
      makeReview({
        id: 'r7',
        album: albumA,
        author: caio,
        score: 10,
        createdAt: '2026-12-19T10:00:00Z',
      }),
    ];

    const ranked = rankTrendingAlbums(rows);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.reviewers.map((r) => r.username)).toEqual([
      'caio',
      'bia',
      'theo',
      'rafa',
      'leo',
    ]);
  });

  it('selects featuredReview preferring >=20 chars, then other users over viewer, then most recent', () => {
    const rows: TrendingReviewInput[] = [
      // Viewer wrote a long, newest review
      makeReview({
        id: 'r-viewer-long',
        album: albumA,
        author: nina,
        score: 9,
        body: '   Esse disco muda completamente quando você escuta no fone de noite.   ',
        createdAt: '2026-12-19T12:00:00Z',
      }),
      // Other user wrote a long review slightly older -> preferred over viewer
      makeReview({
        id: 'r-leo-long',
        album: albumA,
        author: leo,
        score: 8.5,
        body: 'Arranjos absurdos do início ao fim, clássico atemporal.',
        createdAt: '2026-12-19T10:00:00Z',
      }),
      // Another other user wrote an even older long review
      makeReview({
        id: 'r-rafa-long',
        album: albumA,
        author: rafa,
        score: 8,
        body: 'Um dos melhores discos brasileiros que já ouvi na vida.',
        createdAt: '2026-12-18T10:00:00Z',
      }),
      // Other user wrote a very short review, newest of all
      makeReview({
        id: 'r-theo-short',
        album: albumA,
        author: theo,
        score: 9.5,
        body: 'Bom demais!',
        createdAt: '2026-12-19T15:00:00Z',
      }),
    ];

    const ranked = rankTrendingAlbums(rows, { viewerId: nina.id });
    expect(ranked[0]?.featuredReview).toEqual({
      reviewId: 'r-leo-long',
      author: leo,
      score: 8.5,
      body: 'Arranjos absurdos do início ao fim, clássico atemporal.',
    });
  });

  it('falls back to short non-empty body and viewer review when no better option exists', () => {
    const shortRows: TrendingReviewInput[] = [
      makeReview({
        id: 'r-empty',
        album: albumA,
        author: leo,
        score: 8,
        body: '    ',
        createdAt: '2026-12-19T12:00:00Z',
      }),
      makeReview({
        id: 'r-viewer-short',
        album: albumA,
        author: nina,
        score: 9,
        body: 'Clássico!',
        createdAt: '2026-12-19T11:00:00Z',
      }),
      makeReview({
        id: 'r-other-short',
        album: albumA,
        author: rafa,
        score: 8.5,
        body: 'Obra-prima',
        createdAt: '2026-12-19T10:00:00Z',
      }),
    ];

    const withOtherShort = rankTrendingAlbums(shortRows, { viewerId: nina.id });
    expect(withOtherShort[0]?.featuredReview?.reviewId).toBe('r-other-short');

    const onlyViewer = rankTrendingAlbums(shortRows.slice(0, 2), { viewerId: nina.id });
    expect(onlyViewer[0]?.featuredReview?.reviewId).toBe('r-viewer-short');

    const onlyEmpty = rankTrendingAlbums([shortRows[0]!], { viewerId: nina.id });
    expect(onlyEmpty[0]?.featuredReview).toBeNull();
  });

  it('respects the limit option and rounds average scores to 1 decimal place', () => {
    const rows: TrendingReviewInput[] = [
      makeReview({
        id: 'r1',
        album: albumA,
        author: nina,
        score: 9,
        createdAt: '2026-12-19T10:00:00Z',
      }),
      makeReview({
        id: 'r2',
        album: albumA,
        author: leo,
        score: 9,
        createdAt: '2026-12-19T11:00:00Z',
      }),
      makeReview({
        id: 'r3',
        album: albumA,
        author: rafa,
        score: 8,
        createdAt: '2026-12-19T12:00:00Z',
      }),
      makeReview({
        id: 'r4',
        album: albumB,
        author: nina,
        score: 10,
        createdAt: '2026-12-19T09:00:00Z',
      }),
    ];

    const top1 = rankTrendingAlbums(rows, { limit: 1 });
    expect(top1).toHaveLength(1);
    expect(top1[0]?.album.id).toBe('a-1');
    expect(top1[0]?.averageScore).toBe(8.7);
    expect(top1[0]?.formattedAverage).toBe('8.7');
  });
});

describe('pickTrendingReviewers', () => {
  const nina = makeAuthor('u-nina', 'nina', 'Nina');
  const leo = makeAuthor('u-leo', 'leo', 'Léo');
  const rafa = makeAuthor('u-rafa', 'rafa', 'Rafa');
  const theo = makeAuthor('u-theo', 'theo', 'Theo');

  const albumA = makeAlbum('a-1', 'Clube da Esquina');
  const albumB = makeAlbum('a-2', 'Acabou Chorare');
  const albumC = makeAlbum('a-3', 'Discovery');

  it('excludes the viewer, counts distinct albums, and tie-breaks by most recent', () => {
    const rows: TrendingReviewInput[] = [
      // Viewer reviewed 3 albums -> must be excluded
      makeReview({
        id: 'r1',
        album: albumA,
        author: nina,
        score: 9,
        createdAt: '2026-12-19T10:00:00Z',
      }),
      makeReview({
        id: 'r2',
        album: albumB,
        author: nina,
        score: 8,
        createdAt: '2026-12-19T11:00:00Z',
      }),
      makeReview({
        id: 'r3',
        album: albumC,
        author: nina,
        score: 7,
        createdAt: '2026-12-19T12:00:00Z',
      }),
      // Rafa reviewed 2 distinct albums (plus a duplicate of albumA that shouldn't double-count)
      makeReview({
        id: 'r4',
        album: albumA,
        author: rafa,
        score: 8,
        createdAt: '2026-12-17T10:00:00Z',
      }),
      makeReview({
        id: 'r5',
        album: albumA,
        author: rafa,
        score: 8.5,
        createdAt: '2026-12-18T10:00:00Z',
      }),
      makeReview({
        id: 'r6',
        album: albumB,
        author: rafa,
        score: 9,
        createdAt: '2026-12-18T12:00:00Z',
      }),
      // Leo reviewed 1 album (newer than Theo)
      makeReview({
        id: 'r7',
        album: albumC,
        author: leo,
        score: 9.5,
        createdAt: '2026-12-19T09:00:00Z',
      }),
      // Theo reviewed 1 album (older than Leo)
      makeReview({
        id: 'r8',
        album: albumA,
        author: theo,
        score: 7.5,
        createdAt: '2026-12-16T09:00:00Z',
      }),
    ];

    const reviewers = pickTrendingReviewers(rows, nina.id, 6);
    expect(reviewers).toEqual([
      {
        author: rafa,
        albumCount: 2,
        latestAlbumTitle: 'Acabou Chorare',
        latestReviewAt: '2026-12-18T12:00:00Z',
      },
      {
        author: leo,
        albumCount: 1,
        latestAlbumTitle: 'Discovery',
        latestReviewAt: '2026-12-19T09:00:00Z',
      },
      {
        author: theo,
        albumCount: 1,
        latestAlbumTitle: 'Clube da Esquina',
        latestReviewAt: '2026-12-16T09:00:00Z',
      },
    ]);
  });

  it('respects the limit parameter', () => {
    const rows: TrendingReviewInput[] = [
      makeReview({
        id: 'r1',
        album: albumA,
        author: rafa,
        score: 8,
        createdAt: '2026-12-18T10:00:00Z',
      }),
      makeReview({
        id: 'r2',
        album: albumB,
        author: leo,
        score: 8,
        createdAt: '2026-12-19T10:00:00Z',
      }),
      makeReview({
        id: 'r3',
        album: albumC,
        author: theo,
        score: 8,
        createdAt: '2026-12-17T10:00:00Z',
      }),
    ];

    const top2 = pickTrendingReviewers(rows, nina.id, 2);
    expect(top2.map((r) => r.author.username)).toEqual(['leo', 'rafa']);
  });
});
