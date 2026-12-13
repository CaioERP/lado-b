import { describe, expect, it } from 'vitest';
import {
  buildReleaseGroupQuery,
  normalizeCatalogText,
  parseMusicBrainzYear,
  selectBestMusicBrainzReleaseGroup,
  stripEditionSuffixes,
  type MusicBrainzReleaseGroupCandidate,
} from './musicbrainz-core.mjs';

const RG_1 = '11111111-1111-4111-8111-111111111111';
const RG_2 = '22222222-2222-4222-8222-222222222222';
const RG_3 = '33333333-3333-4333-8333-333333333333';

function makeCandidate(
  overrides: Partial<MusicBrainzReleaseGroupCandidate> = {},
): MusicBrainzReleaseGroupCandidate {
  return {
    id: RG_1,
    score: 100,
    title: 'Clube da Esquina',
    'primary-type': 'Album',
    'secondary-types': [],
    'first-release-date': '1972-03',
    'artist-credit': [
      {
        name: 'Milton Nascimento',
        joinphrase: ' & ',
        artist: { name: 'Milton Nascimento' },
      },
      {
        name: 'Lô Borges',
        joinphrase: '',
        artist: { name: 'Lô Borges' },
      },
    ],
    ...overrides,
  };
}

describe('parseMusicBrainzYear', () => {
  it('parses YYYY, YYYY-MM, and YYYY-MM-DD dates', () => {
    expect(parseMusicBrainzYear('1972')).toBe(1972);
    expect(parseMusicBrainzYear('1972-03')).toBe(1972);
    expect(parseMusicBrainzYear('1972-03-01')).toBe(1972);
  });

  it('rejects empty, malformed, and out-of-range dates', () => {
    expect(parseMusicBrainzYear('')).toBeNull();
    expect(parseMusicBrainzYear(null)).toBeNull();
    expect(parseMusicBrainzYear('????-01-01')).toBeNull();
    expect(parseMusicBrainzYear('1899')).toBeNull();
    expect(parseMusicBrainzYear('2101')).toBeNull();
  });
});

describe('normalizeCatalogText & stripEditionSuffixes', () => {
  it('strips diacritics, apostrophes, and punctuation consistently', () => {
    expect(normalizeCatalogText('A Tábua de Esmeralda')).toBe('a tabua de esmeralda');
    expect(normalizeCatalogText("Racionais MC's")).toBe(normalizeCatalogText('Racionais MC’s'));
    expect(normalizeCatalogText('Tropicália Ou Panis Et Circensis')).toBe(
      'tropicalia ou panis et circensis',
    );
  });

  it('strips reissue/remaster suffixes while preserving real subtitles', () => {
    expect(stripEditionSuffixes('Clube da Esquina (Remastered 2003)')).toBe('Clube da Esquina');
    expect(stripEditionSuffixes('Acabou Chorare - Deluxe Edition')).toBe('Acabou Chorare');
    expect(stripEditionSuffixes('Rumours [Super Deluxe] (2013 Remaster)')).toBe('Rumours');
    expect(stripEditionSuffixes('Tropicália Ou Panis Et Circensis')).toBe(
      'Tropicália Ou Panis Et Circensis',
    );
  });

  it('builds a Lucene query using the cleaned title and artist terms', () => {
    expect(buildReleaseGroupQuery('Milton Nascimento', 'Clube da Esquina (Remastered)')).toBe(
      'releasegroup:"Clube da Esquina" AND artist:(Milton Nascimento)',
    );
  });
});

describe('selectBestMusicBrainzReleaseGroup', () => {
  it('matches collaborative album credits when Deezer lists the primary artist', () => {
    const match = selectBestMusicBrainzReleaseGroup(
      { artist: 'Milton Nascimento', title: 'Clube Da Esquina' },
      [makeCandidate()],
    );

    expect(match).toEqual({
      releaseGroupId: RG_1,
      originalYear: 1972,
    });
  });

  it('matches diacritic differences and multi-word artist name aliases (Jorge Ben Jor ↔ Jorge Ben)', () => {
    const match = selectBestMusicBrainzReleaseGroup(
      { artist: 'Jorge Ben Jor', title: 'A Tabua De Esmeralda' },
      [
        makeCandidate({
          id: RG_2,
          title: 'A Tábua de Esmeralda',
          'first-release-date': '1974',
          'artist-credit': [{ name: 'Jorge Ben', artist: { name: 'Jorge Ben' } }],
        }),
      ],
    );

    expect(match).toEqual({
      releaseGroupId: RG_2,
      originalYear: 1974,
    });
  });

  it('matches reissue titles from Deezer to the original studio release group', () => {
    const match = selectBestMusicBrainzReleaseGroup(
      { artist: 'Fleetwood Mac', title: 'Rumours (Deluxe Edition)' },
      [
        makeCandidate({
          id: RG_1,
          title: 'Rumours',
          'first-release-date': '1977-02-04',
          'artist-credit': [{ name: 'Fleetwood Mac', artist: { name: 'Fleetwood Mac' } }],
        }),
      ],
    );

    expect(match).toEqual({
      releaseGroupId: RG_1,
      originalYear: 1977,
    });
  });

  it('prefers primary-type Album over Single, EP, Live, and Compilation', () => {
    const candidates: MusicBrainzReleaseGroupCandidate[] = [
      makeCandidate({
        id: RG_1,
        score: 100,
        title: 'Acabou Chorare',
        'primary-type': 'Single',
        'first-release-date': '1972',
        'artist-credit': [{ name: 'Novos Baianos', artist: { name: 'Novos Baianos' } }],
      }),
      makeCandidate({
        id: RG_2,
        score: 98,
        title: 'Acabou Chorare',
        'primary-type': 'Album',
        'secondary-types': ['Live'],
        'first-release-date': '2017',
        'artist-credit': [{ name: 'Novos Baianos', artist: { name: 'Novos Baianos' } }],
      }),
      makeCandidate({
        id: RG_3,
        score: 95,
        title: 'Acabou Chorare',
        'primary-type': 'Album',
        'secondary-types': [],
        'first-release-date': '1972',
        'artist-credit': [{ name: 'Novos Baianos', artist: { name: 'Novos Baianos' } }],
      }),
    ];

    const match = selectBestMusicBrainzReleaseGroup(
      { artist: 'Novos Baianos', title: 'Acabou Chorare' },
      candidates,
    );

    expect(match).toEqual({
      releaseGroupId: RG_3,
      originalYear: 1972,
    });
  });

  it('rejects candidates when artist or title does not match', () => {
    expect(
      selectBestMusicBrainzReleaseGroup(
        { artist: 'Daft Punk', title: 'Discovery' },
        [
          makeCandidate({
            id: RG_1,
            title: 'Discovery',
            'first-release-date': '1979',
            'artist-credit': [
              { name: 'Electric Light Orchestra', artist: { name: 'Electric Light Orchestra' } },
            ],
          }),
          makeCandidate({
            id: RG_2,
            title: 'Homework',
            'first-release-date': '1997',
            'artist-credit': [{ name: 'Daft Punk', artist: { name: 'Daft Punk' } }],
          }),
        ],
      ),
    ).toBeNull();
  });

  it('skips when top studio albums are ambiguous with different release years', () => {
    const ambiguous: MusicBrainzReleaseGroupCandidate[] = [
      makeCandidate({
        id: RG_1,
        score: 100,
        title: 'Self Titled',
        'first-release-date': '1980',
        'artist-credit': [{ name: 'Same Artist', artist: { name: 'Same Artist' } }],
      }),
      makeCandidate({
        id: RG_2,
        score: 96,
        title: 'Self Titled',
        'first-release-date': '1995',
        'artist-credit': [{ name: 'Same Artist', artist: { name: 'Same Artist' } }],
      }),
    ];

    expect(
      selectBestMusicBrainzReleaseGroup({ artist: 'Same Artist', title: 'Self Titled' }, ambiguous),
    ).toBeNull();
  });

  it('accepts when multiple matching studio candidates agree on the same year', () => {
    const agreed: MusicBrainzReleaseGroupCandidate[] = [
      makeCandidate({
        id: RG_1,
        score: 100,
        title: 'Blonde',
        'first-release-date': '2016-08-20',
        'artist-credit': [{ name: 'Frank Ocean', artist: { name: 'Frank Ocean' } }],
      }),
      makeCandidate({
        id: RG_2,
        score: 94,
        title: 'Blonde (Deluxe)',
        'first-release-date': '2016-08-20',
        'artist-credit': [{ name: 'Frank Ocean', artist: { name: 'Frank Ocean' } }],
      }),
    ];

    expect(
      selectBestMusicBrainzReleaseGroup({ artist: 'Frank Ocean', title: 'Blonde' }, agreed),
    ).toEqual({
      releaseGroupId: RG_1,
      originalYear: 2016,
    });
  });

  it('skips candidates without a valid first-release-date or with only Single primary-type', () => {
    expect(
      selectBestMusicBrainzReleaseGroup(
        { artist: 'Frank Ocean', title: 'Blonde' },
        [
          makeCandidate({
            id: RG_1,
            title: 'Blonde',
            'first-release-date': '',
            'artist-credit': [{ name: 'Frank Ocean', artist: { name: 'Frank Ocean' } }],
          }),
          makeCandidate({
            id: RG_2,
            title: 'Blonde',
            'primary-type': 'Single',
            'first-release-date': '2016',
            'artist-credit': [{ name: 'Frank Ocean', artist: { name: 'Frank Ocean' } }],
          }),
        ],
      ),
    ).toBeNull();
  });
});
