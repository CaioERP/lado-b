import { describe, expect, it } from 'vitest';
import type { DeezerArtistAlbum } from '@/lib/catalog/deezer-types';
import {
  ARTIST_CATALOG_NOT_FOUND_TTL_MS,
  ARTIST_CATALOG_PENDING_RETRY_MS,
  ARTIST_CATALOG_READY_TTL_MS,
  classifyReleaseKind,
  computeViewerArtistHeaderStats,
  filterAndSortArtistDiscography,
  getArtistDiscographyCounts,
  getFriendNamesDisplay,
  getVisibleArtistKindChips,
  inferAlbumKindFromTitle,
  normalizeDiscographyTitle,
  parseDeezerArtistIdParam,
  pickArtistStarterAlbum,
  resolveInitialArtistKind,
  shouldFetchArtistCatalog,
  summarizeArtistFriendAlbums,
  type ArtistCatalogRelease,
  type ArtistDiscographyItem,
  type ArtistFriendAlbumInput,
} from './artist';
import {
  buildArtistCatalogDiscography,
  matchAlbumToCatalogReleases,
  type LocalArtistAlbumRecord,
} from './artist-catalog';

function makeDeezerAlbum(overrides: Partial<DeezerArtistAlbum> = {}): DeezerArtistAlbum {
  return {
    id: 1,
    title: 'Album',
    coverUrl: 'https://cdn.example/cover.jpg',
    genreId: 75,
    fans: 1000,
    year: 1972,
    recordType: 'album',
    ...overrides,
  };
}

function makeRelease(overrides: Partial<ArtistCatalogRelease> = {}): ArtistCatalogRelease {
  return {
    id: 'rg-1',
    title: 'Transa',
    year: 1972,
    primaryType: 'Album',
    secondaryTypes: [],
    ...overrides,
  };
}

function makeLocalAlbum(overrides: Partial<LocalArtistAlbumRecord> = {}): LocalArtistAlbumRecord {
  return {
    id: 'local-1',
    deezerId: 100,
    title: 'Transa',
    coverUrl: 'https://cdn.example/local.jpg',
    originalYear: null,
    deezerYear: 2012,
    hasVisibleReviews: false,
    viewerScore: null,
    inQueue: false,
    ...overrides,
  };
}

function makeDiscoItem(overrides: Partial<ArtistDiscographyItem> = {}): ArtistDiscographyItem {
  return {
    deezerId: 1,
    localAlbumId: null,
    title: 'Transa',
    coverUrl: 'https://cdn.example/cover.jpg',
    year: 1972,
    kind: 'studio',
    fans: 1000,
    viewerScore: null,
    inQueue: false,
    ...overrides,
  };
}

describe('parseDeezerArtistIdParam', () => {
  it('parses valid positive integer strings', () => {
    expect(parseDeezerArtistIdParam('232')).toBe(232);
    expect(parseDeezerArtistIdParam(' 15917 ')).toBe(15917);
  });

  it('rejects zero, negative, non-numeric, decimal, empty, and oversized values', () => {
    expect(parseDeezerArtistIdParam('0')).toBeNull();
    expect(parseDeezerArtistIdParam('-12')).toBeNull();
    expect(parseDeezerArtistIdParam('12.5')).toBeNull();
    expect(parseDeezerArtistIdParam('abc')).toBeNull();
    expect(parseDeezerArtistIdParam('123abc')).toBeNull();
    expect(parseDeezerArtistIdParam('')).toBeNull();
    expect(parseDeezerArtistIdParam('1234567890123456')).toBeNull();
  });
});

describe('normalizeDiscographyTitle', () => {
  it('is case- and diacritics-insensitive and strips edition suffixes', () => {
    expect(normalizeDiscographyTitle('Tropicália')).toBe('tropicalia');
    expect(normalizeDiscographyTitle('Abbey Road (Remastered)')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Abbey Road - 2011 Remastered')).toBe('abbey road');
    expect(normalizeDiscographyTitle('Caetano Veloso (1968)')).toBe('caetano veloso (1968)');
  });
});

describe('shouldFetchArtistCatalog', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');

  it('returns true when there is no catalog row', () => {
    expect(shouldFetchArtistCatalog(null, now)).toBe(true);
  });

  it('retries pending rows only after 10 minutes', () => {
    expect(
      shouldFetchArtistCatalog(
        {
          status: 'pending',
          attemptedAt: new Date(now - ARTIST_CATALOG_PENDING_RETRY_MS + 1000).toISOString(),
          fetchedAt: null,
        },
        now,
      ),
    ).toBe(false);

    expect(
      shouldFetchArtistCatalog(
        {
          status: 'pending',
          attemptedAt: new Date(now - ARTIST_CATALOG_PENDING_RETRY_MS - 1000).toISOString(),
          fetchedAt: null,
        },
        now,
      ),
    ).toBe(true);
  });

  it('refreshes ready rows only after 30 days', () => {
    expect(
      shouldFetchArtistCatalog(
        {
          status: 'ready',
          attemptedAt: new Date(now - ARTIST_CATALOG_READY_TTL_MS + 60_000).toISOString(),
          fetchedAt: new Date(now - ARTIST_CATALOG_READY_TTL_MS + 60_000).toISOString(),
        },
        now,
      ),
    ).toBe(false);

    expect(
      shouldFetchArtistCatalog(
        {
          status: 'ready',
          attemptedAt: new Date(now - ARTIST_CATALOG_READY_TTL_MS - 60_000).toISOString(),
          fetchedAt: new Date(now - ARTIST_CATALOG_READY_TTL_MS - 60_000).toISOString(),
        },
        now,
      ),
    ).toBe(true);
  });

  it('refreshes not_found rows only after 7 days', () => {
    expect(
      shouldFetchArtistCatalog(
        {
          status: 'not_found',
          attemptedAt: new Date(now - ARTIST_CATALOG_NOT_FOUND_TTL_MS + 60_000).toISOString(),
          fetchedAt: new Date(now - ARTIST_CATALOG_NOT_FOUND_TTL_MS + 60_000).toISOString(),
        },
        now,
      ),
    ).toBe(false);

    expect(
      shouldFetchArtistCatalog(
        {
          status: 'not_found',
          attemptedAt: new Date(now - ARTIST_CATALOG_NOT_FOUND_TTL_MS - 60_000).toISOString(),
          fetchedAt: new Date(now - ARTIST_CATALOG_NOT_FOUND_TTL_MS - 60_000).toISOString(),
        },
        now,
      ),
    ).toBe(true);
  });
});

describe('classifyReleaseKind & inferAlbumKindFromTitle', () => {
  it('classifies Live, Compilation, Studio Album, and Other releases accurately', () => {
    expect(classifyReleaseKind({ primaryType: 'Album', secondaryTypes: [] })).toBe('studio');
    expect(classifyReleaseKind({ primaryType: 'Album', secondaryTypes: ['Live'] })).toBe('live');
    expect(classifyReleaseKind({ primaryType: 'Album', secondaryTypes: ['Compilation'] })).toBe(
      'compilation',
    );
    expect(
      classifyReleaseKind({ primaryType: 'Album', secondaryTypes: ['Live', 'Compilation'] }),
    ).toBe('live');
    expect(classifyReleaseKind({ primaryType: 'Album', secondaryTypes: ['Soundtrack'] })).toBe(
      'other',
    );
    expect(classifyReleaseKind({ primaryType: 'Album', secondaryTypes: ['Remix'] })).toBe('other');
    expect(classifyReleaseKind({ primaryType: 'EP', secondaryTypes: [] })).toBe('other');
  });

  it('infers live or compilation from titles when catalog is missing', () => {
    expect(inferAlbumKindFromTitle('Prenda Minha (Ao Vivo)')).toBe('live');
    expect(inferAlbumKindFromTitle('Acústico MTV')).toBe('live');
    expect(inferAlbumKindFromTitle('Unplugged in Rio')).toBe('live');
    expect(inferAlbumKindFromTitle('Greatest Hits')).toBe('compilation');
    expect(inferAlbumKindFromTitle('O Melhor de Caetano')).toBe('compilation');
    expect(inferAlbumKindFromTitle('Qualquer Coisa')).toBe('other');
  });
});

describe('matchAlbumToCatalogReleases', () => {
  it('matches a single candidate ignoring edition suffixes and never uses Deezer year', () => {
    const releases = [makeRelease({ id: 'rg-qc', title: 'Qualquer Coisa', year: 1975 })];
    expect(
      matchAlbumToCatalogReleases(
        { title: 'Qualquer Coisa (Remastered 2024)', deezerYear: 2024, localOriginalYear: null },
        releases,
      ),
    ).toEqual({
      matchedReleaseId: 'rg-qc',
      year: 1975,
      kind: 'studio',
    });
  });

  it('disambiguates homonyms when Deezer year matches exactly one candidate', () => {
    const releases = [
      makeRelease({ id: 'rg-68', title: 'Caetano Veloso', year: 1968 }),
      makeRelease({ id: 'rg-69', title: 'Caetano Veloso', year: 1969 }),
      makeRelease({ id: 'rg-71', title: 'Caetano Veloso', year: 1971 }),
    ];

    expect(
      matchAlbumToCatalogReleases({ title: 'Caetano Veloso', deezerYear: 1969 }, releases),
    ).toEqual({
      matchedReleaseId: 'rg-69',
      year: 1969,
      kind: 'studio',
    });
  });

  it('returns null year and agreed kind when homonyms cannot be disambiguated', () => {
    const releases = [
      makeRelease({ id: 'rg-68', title: 'Caetano Veloso', year: 1968 }),
      makeRelease({ id: 'rg-71', title: 'Caetano Veloso', year: 1971 }),
    ];

    expect(
      matchAlbumToCatalogReleases({ title: 'Caetano Veloso', deezerYear: 2022 }, releases),
    ).toEqual({
      matchedReleaseId: null,
      year: null,
      kind: 'studio',
    });
  });

  it('returns null year and other kind when homonyms disagree on type and title gives no clue', () => {
    const releases = [
      makeRelease({ id: 'rg-1', title: 'Caetano', year: 1970, secondaryTypes: [] }),
      makeRelease({ id: 'rg-2', title: 'Caetano', year: 2005, secondaryTypes: ['Live'] }),
    ];

    expect(matchAlbumToCatalogReleases({ title: 'Caetano', deezerYear: 2022 }, releases)).toEqual({
      matchedReleaseId: null,
      year: null,
      kind: 'other',
    });
  });

  it('uses local original_year when no MB candidate exists and never uses Deezer year', () => {
    expect(
      matchAlbumToCatalogReleases(
        { title: 'Disco Raro', deezerYear: 2024, localOriginalYear: 1978 },
        [],
      ),
    ).toEqual({
      matchedReleaseId: null,
      year: 1978,
      kind: 'other',
    });

    expect(
      matchAlbumToCatalogReleases(
        { title: 'Disco Raro Ao Vivo', deezerYear: 2024, localOriginalYear: null },
        null,
      ),
    ).toEqual({
      matchedReleaseId: null,
      year: null,
      kind: 'live',
    });
  });
});

describe('buildArtistCatalogDiscography', () => {
  it('keeps homonyms when their Deezer years match different MB candidates, while collapsing remasters', () => {
    const releases = [
      makeRelease({ id: 'rg-68', title: 'Caetano Veloso', year: 1968 }),
      makeRelease({ id: 'rg-71', title: 'Caetano Veloso', year: 1971 }),
      makeRelease({ id: 'rg-tr', title: 'Transa', year: 1972 }),
    ];

    const deezerAlbums = [
      makeDeezerAlbum({ id: 1, title: 'Caetano Veloso', year: 1968, fans: 5000 }),
      makeDeezerAlbum({ id: 2, title: 'Caetano Veloso', year: 1971, fans: 4000 }),
      makeDeezerAlbum({ id: 3, title: 'Transa', year: 1972, fans: 12000 }),
      makeDeezerAlbum({ id: 4, title: 'Transa (Remastered)', year: 2012, fans: 15000 }),
      makeDeezerAlbum({ id: 5, title: 'Single', recordType: 'single', year: 2024 }),
    ];

    const result = buildArtistCatalogDiscography(deezerAlbums, [], releases);

    expect(result.map((item) => ({ title: item.title, year: item.year, fans: item.fans }))).toEqual(
      [
        { title: 'Caetano Veloso', year: 1968, fans: 5000 },
        { title: 'Caetano Veloso', year: 1971, fans: 4000 },
        { title: 'Transa', year: 1972, fans: 15000 },
      ],
    );
  });

  it('prefers an evaluated local edition with the same title and appends local-only albums', () => {
    const releases = [makeRelease({ id: 'rg-tr', title: 'Transa', year: 1972 })];
    const deezerAlbums = [makeDeezerAlbum({ id: 10, title: 'Transa', year: 2022, fans: 9000 })];
    const localAlbums: LocalArtistAlbumRecord[] = [
      makeLocalAlbum({
        id: 'uuid-transa-remaster',
        deezerId: 999,
        title: 'Transa (Remastered)',
        originalYear: 1972,
        hasVisibleReviews: true,
        viewerScore: 9.5,
      }),
      makeLocalAlbum({
        id: 'uuid-local-only',
        deezerId: 888,
        title: 'Disco Exclusivo Local',
        originalYear: 1981,
        deezerYear: 2023,
        hasVisibleReviews: false,
        inQueue: true,
      }),
    ];

    const result = buildArtistCatalogDiscography(deezerAlbums, localAlbums, releases);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      localAlbumId: 'uuid-transa-remaster',
      year: 1972,
      kind: 'studio',
      viewerScore: 9.5,
    });
    expect(result[1]).toMatchObject({
      deezerId: 888,
      localAlbumId: 'uuid-local-only',
      title: 'Disco Exclusivo Local',
      year: 1981,
      inQueue: true,
    });
  });
});

describe('discography counts, chips, initial kind, and sorting', () => {
  const sample: ArtistDiscographyItem[] = [
    makeDiscoItem({ deezerId: 1, title: 'Bicho', year: 1977, kind: 'studio', fans: 500 }),
    makeDiscoItem({ deezerId: 2, title: 'Sem Ano', year: null, kind: 'studio', fans: 900 }),
    makeDiscoItem({ deezerId: 3, title: 'Transa', year: 1972, kind: 'studio', fans: 1500 }),
    makeDiscoItem({ deezerId: 4, title: 'Prenda Minha', year: 1998, kind: 'live', fans: 2000 }),
    makeDiscoItem({ deezerId: 5, title: 'EP Raro', year: 1967, kind: 'other', fans: 100 }),
  ];

  it('computes counts, omits zero chips, and resolves initial kind', () => {
    const counts = getArtistDiscographyCounts(sample);
    expect(counts).toEqual({ studio: 3, live: 1, compilation: 0, other: 1 });
    expect(getVisibleArtistKindChips(counts)).toEqual(['studio', 'live', 'other']);
    expect(resolveInitialArtistKind(counts)).toBe('studio');
    expect(resolveInitialArtistKind({ studio: 0, live: 2, compilation: 3, other: 0 })).toBe('live');
  });

  it('sorts studio albums with nulls last for both newest and oldest, and sorts all by popularity when catalog is absent', () => {
    expect(
      filterAndSortArtistDiscography(sample, {
        kind: 'studio',
        sort: 'newest',
        hasCatalogTypes: true,
      }).map((a) => a.title),
    ).toEqual(['Bicho', 'Transa', 'Sem Ano']);

    expect(
      filterAndSortArtistDiscography(sample, {
        kind: 'studio',
        sort: 'oldest',
        hasCatalogTypes: true,
      }).map((a) => a.title),
    ).toEqual(['Transa', 'Bicho', 'Sem Ano']);

    expect(
      filterAndSortArtistDiscography(sample, {
        kind: 'studio',
        sort: 'popular',
        hasCatalogTypes: true,
      }).map((a) => a.title),
    ).toEqual(['Transa', 'Sem Ano', 'Bicho']);

    expect(
      filterAndSortArtistDiscography(sample, {
        kind: 'studio',
        sort: 'newest',
        hasCatalogTypes: false,
      }).map((a) => a.title),
    ).toEqual(['Prenda Minha', 'Transa', 'Sem Ano', 'Bicho', 'EP Raro']);
  });
});

describe('summarizeArtistFriendAlbums, getFriendNamesDisplay & computeViewerArtistHeaderStats', () => {
  const viewerId = 'user-viewer';

  it('excludes viewer score from friend average and sorts by avg desc, count desc, title asc', () => {
    const inputs: ArtistFriendAlbumInput[] = [
      {
        albumId: 'a1',
        deezerId: 101,
        title: 'Transa',
        coverUrl: null,
        year: 1972,
        fans: 1000,
        inQueue: false,
        viewerScore: 5.0,
        reviews: [
          {
            id: viewerId,
            username: 'eu',
            displayName: 'Eu',
            avatarUrl: null,
            avatarColor: '#D7F75B',
            score: 5.0,
            createdAt: '2026-12-20T10:00:00Z',
          },
          {
            id: 'u2',
            username: 'nina',
            displayName: 'Nina',
            avatarUrl: null,
            avatarColor: '#B9A6FF',
            score: 9.0,
            createdAt: '2026-12-19T10:00:00Z',
          },
        ],
      },
      {
        albumId: 'a2',
        deezerId: 102,
        title: 'Tropicália',
        coverUrl: null,
        year: 1968,
        fans: 2000,
        inQueue: false,
        viewerScore: null,
        reviews: [
          {
            id: 'u2',
            username: 'nina',
            displayName: 'Nina',
            avatarUrl: null,
            avatarColor: '#B9A6FF',
            score: 9.0,
            createdAt: '2026-12-18T10:00:00Z',
          },
          {
            id: 'u3',
            username: 'leo',
            displayName: 'Léo',
            avatarUrl: null,
            avatarColor: '#7FB8FF',
            score: 9.0,
            createdAt: '2026-12-19T10:00:00Z',
          },
        ],
      },
      {
        albumId: 'a3',
        deezerId: 103,
        title: 'Só Meu',
        coverUrl: null,
        year: 1973,
        fans: 300,
        inQueue: false,
        viewerScore: 8.0,
        reviews: [
          {
            id: viewerId,
            username: 'eu',
            displayName: 'Eu',
            avatarUrl: null,
            avatarColor: '#D7F75B',
            score: 8.0,
            createdAt: '2026-12-20T10:00:00Z',
          },
        ],
      },
    ];

    const summary = summarizeArtistFriendAlbums(inputs, viewerId);
    expect(summary).toHaveLength(2);
    // Both have 9.0 friend average; Tropicália has 2 friend reviews vs 1 for Transa.
    expect(summary[0]!.albumId).toBe('a2');
    expect(summary[0]!.friendAverage).toBe(9.0);
    expect(summary[0]!.friends.map((f) => f.displayName)).toEqual(['Léo', 'Nina']);
    expect(summary[1]!.albumId).toBe('a1');
    expect(summary[1]!.friendAverage).toBe(9.0);
    expect(summary[1]!.viewerScore).toBe(5.0);
  });

  it('formats friend name lists for 1, 2, 3, and 4+ friends', () => {
    expect(getFriendNamesDisplay([])).toBeNull();
    expect(getFriendNamesDisplay(['Nina'])).toEqual({ kind: 'one', first: 'Nina' });
    expect(getFriendNamesDisplay(['Nina', 'Léo'])).toEqual({
      kind: 'two',
      first: 'Nina',
      second: 'Léo',
    });
    expect(getFriendNamesDisplay(['Nina', 'Léo', 'Bia'])).toEqual({
      kind: 'three',
      first: 'Nina',
      second: 'Léo',
      third: 'Bia',
    });
    expect(getFriendNamesDisplay(['Nina', 'Léo', 'Bia', 'Caio', 'Ana', 'Rafa'])).toEqual({
      kind: 'many',
      first: 'Nina',
      second: 'Léo',
      restCount: 4,
    });
  });

  it('computes viewer header stats or null when unrated', () => {
    expect(computeViewerArtistHeaderStats([null, undefined])).toBeNull();
    expect(computeViewerArtistHeaderStats([8.0, null, 9.5])).toEqual({
      ratedCount: 2,
      averageScore: 8.75,
    });
  });
});

describe('pickArtistStarterAlbum', () => {
  it('picks the highest-rated friend album not rated or queued by the viewer, breaking ties by count, fans, title', () => {
    const disco = [
      makeDiscoItem({ deezerId: 10, localAlbumId: 'a1', title: 'Alpha', fans: 500 }),
      makeDiscoItem({ deezerId: 20, localAlbumId: 'a2', title: 'Beta', fans: 2000 }),
      makeDiscoItem({
        deezerId: 30,
        localAlbumId: 'a3',
        title: 'Rated Top',
        fans: 9000,
        viewerScore: 10,
      }),
      makeDiscoItem({
        deezerId: 40,
        localAlbumId: 'a4',
        title: 'Queued Top',
        fans: 9000,
        inQueue: true,
      }),
    ];

    const friends = summarizeArtistFriendAlbums(
      [
        {
          albumId: 'a1',
          deezerId: 10,
          title: 'Alpha',
          coverUrl: null,
          year: 1972,
          fans: 500,
          inQueue: false,
          viewerScore: null,
          reviews: [
            {
              id: 'u1',
              username: 'nina',
              displayName: 'Nina',
              avatarUrl: null,
              avatarColor: '#B9A6FF',
              score: 9.0,
              createdAt: '2026-12-20T10:00:00Z',
            },
          ],
        },
        {
          albumId: 'a2',
          deezerId: 20,
          title: 'Beta',
          coverUrl: null,
          year: 1975,
          fans: 2000,
          inQueue: false,
          viewerScore: null,
          reviews: [
            {
              id: 'u1',
              username: 'nina',
              displayName: 'Nina',
              avatarUrl: null,
              avatarColor: '#B9A6FF',
              score: 9.0,
              createdAt: '2026-12-20T10:00:00Z',
            },
          ],
        },
        {
          albumId: 'a3',
          deezerId: 30,
          title: 'Rated Top',
          coverUrl: null,
          year: 1970,
          fans: 9000,
          inQueue: false,
          viewerScore: 10,
          reviews: [
            {
              id: 'u1',
              username: 'nina',
              displayName: 'Nina',
              avatarUrl: null,
              avatarColor: '#B9A6FF',
              score: 10,
              createdAt: '2026-12-20T10:00:00Z',
            },
          ],
        },
        {
          albumId: 'a4',
          deezerId: 40,
          title: 'Queued Top',
          coverUrl: null,
          year: 1971,
          fans: 9000,
          inQueue: true,
          viewerScore: null,
          reviews: [
            {
              id: 'u1',
              username: 'nina',
              displayName: 'Nina',
              avatarUrl: null,
              avatarColor: '#B9A6FF',
              score: 10,
              createdAt: '2026-12-20T10:00:00Z',
            },
          ],
        },
      ],
      'viewer',
    );

    const pick = pickArtistStarterAlbum({
      discography: disco,
      friendAlbums: friends,
      hasCatalogTypes: true,
    });

    expect(pick?.title).toBe('Beta');
    expect(pick?.friendAverage).toBe(9.0);
  });

  it('falls back to most popular studio album when catalog types are known', () => {
    const disco = [
      makeDiscoItem({ deezerId: 1, title: 'Live Popular', kind: 'live', fans: 99_000 }),
      makeDiscoItem({ deezerId: 2, title: 'Greatest Hits', kind: 'compilation', fans: 88_000 }),
      makeDiscoItem({
        deezerId: 3,
        title: 'Studio Rated',
        kind: 'studio',
        fans: 77_000,
        viewerScore: 8.5,
      }),
      makeDiscoItem({ deezerId: 4, title: 'Studio Pick', kind: 'studio', fans: 12_000 }),
    ];

    const pick = pickArtistStarterAlbum({
      discography: disco,
      friendAlbums: [],
      hasCatalogTypes: true,
    });

    expect(pick?.title).toBe('Studio Pick');
    expect(pick?.friendCount).toBe(0);
    expect(pick?.friendAverage).toBeNull();
  });

  it('excludes title-denounced live/compilation albums when catalog types are unknown, and returns null if none left', () => {
    const disco = [
      makeDiscoItem({ deezerId: 1, title: 'Prenda Minha (Ao Vivo)', kind: 'live', fans: 99_000 }),
      makeDiscoItem({ deezerId: 2, title: 'Best Of', kind: 'compilation', fans: 88_000 }),
      makeDiscoItem({ deezerId: 3, title: 'Transa', kind: 'other', fans: 12_000 }),
    ];

    const pick = pickArtistStarterAlbum({
      discography: disco,
      friendAlbums: [],
      hasCatalogTypes: false,
    });

    expect(pick?.title).toBe('Transa');

    expect(
      pickArtistStarterAlbum({
        discography: [
          makeDiscoItem({ deezerId: 1, title: 'Ao Vivo', kind: 'live', inQueue: false }),
        ],
        friendAlbums: [],
        hasCatalogTypes: false,
      }),
    ).toBeNull();
  });
});
