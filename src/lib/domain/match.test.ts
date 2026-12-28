import { describe, expect, it } from 'vitest';
import {
  buildGroupDetailRows,
  computeDotPlotLayout,
  decodeFeedCursor,
  encodeFeedCursor,
  formatCommonAlbumsCount,
  formatConfidenceLabel,
  formatMatchAriaLabel,
  formatMatchPercent,
  formatMeanAbsDiff,
  formatStdDev,
  getMatchPhraseKey,
  getSuggestionTone,
  groupHomeFeedItems,
  parseHomeFeedTab,
  parseMatchConfidence,
  pickMatchHighlight,
  scoreToAxisPercent,
  splitMatchGenres,
  summarizeTrackItems,
  type DotPlotInputPoint,
} from './match';

describe('match domain helpers', () => {
  it('parses and formats confidence labels in pt-BR', () => {
    expect(parseMatchConfidence('preliminar')).toBe('preliminar');
    expect(parseMatchConfidence('confiavel')).toBe('confiavel');
    expect(parseMatchConfidence('solido')).toBe('solido');
    expect(parseMatchConfidence('unknown')).toBeNull();
    expect(parseMatchConfidence(null)).toBeNull();

    expect(formatConfidenceLabel('preliminar')).toBe('Preliminar');
    expect(formatConfidenceLabel('confiavel')).toBe('Confiável');
    expect(formatConfidenceLabel('solido')).toBe('Sólido');
  });

  it('formats common album counts with proper singular and plural', () => {
    expect(formatCommonAlbumsCount(0)).toBe('0 discos em comum');
    expect(formatCommonAlbumsCount(1)).toBe('1 disco em comum');
    expect(formatCommonAlbumsCount(8)).toBe('8 discos em comum');
  });

  it('formats match percentage and accessible aria labels', () => {
    expect(formatMatchPercent(null)).toBe('–');
    expect(formatMatchPercent(Number.NaN)).toBe('–');
    expect(formatMatchPercent(84.4)).toBe('84%');
    expect(formatMatchPercent(84.6)).toBe('85%');
    expect(formatMatchPercent(105)).toBe('100%');
    expect(formatMatchPercent(-5)).toBe('0%');

    expect(formatMatchAriaLabel(null)).toBe('Sem match ainda');
    expect(formatMatchAriaLabel(null, 'genre')).toBe('Sem afinidade de gênero ainda');
    expect(formatMatchAriaLabel(83.7)).toBe('Match de 84%');
    expect(formatMatchAriaLabel(77.2, 'genre')).toBe('Afinidade de gênero de 77%');
  });

  it('formats mean absolute difference with decimal point and singular/plural ponto', () => {
    expect(formatMeanAbsDiff(null)).toBeNull();
    expect(formatMeanAbsDiff(-1)).toBeNull();
    expect(formatMeanAbsDiff(0)).toBe('diferença média de 0.0 ponto');
    expect(formatMeanAbsDiff(0.8)).toBe('diferença média de 0.8 ponto');
    expect(formatMeanAbsDiff(1.0)).toBe('diferença média de 1.0 ponto');
    expect(formatMeanAbsDiff(1.94)).toBe('diferença média de 1.9 ponto');
    expect(formatMeanAbsDiff(1.96)).toBe('diferença média de 2.0 pontos');
    expect(formatMeanAbsDiff(2.45)).toBe('diferença média de 2.5 pontos');
  });

  it('formats standard deviation into human dispersion labels using the polêmica threshold', () => {
    expect(formatStdDev(null, 2)).toBeNull();
    expect(formatStdDev(-0.5, 2)).toBeNull();
    expect(formatStdDev(0.5, 1)).toBeNull();
    expect(formatStdDev(0, 2)).toBe('notas parecidas');
    expect(formatStdDev(0.85, 2)).toBe('notas parecidas');
    expect(formatStdDev(1.0, 2)).toBe('notas variadas');
    expect(formatStdDev(1.6, 2)).toBe('notas variadas');
    expect(formatStdDev(1.7999999999999998, 2)).toBe('grupo dividido');
    expect(formatStdDev(1.8, 2)).toBe('grupo dividido');
    expect(formatStdDev(2.5, 2)).toBe('grupo dividido');
  });

  it('maps scores to 0..100 axis percentages and stacks colliding dots cleanly', () => {
    expect(scoreToAxisPercent(0)).toBe(0);
    expect(scoreToAxisPercent(5)).toBe(50);
    expect(scoreToAxisPercent(9.5)).toBe(95);
    expect(scoreToAxisPercent(10)).toBe(100);
    expect(scoreToAxisPercent(12)).toBe(100);
    expect(scoreToAxisPercent(-2)).toBe(0);

    const inputs: DotPlotInputPoint[] = [
      {
        id: 'r1',
        userId: 'u-rafa',
        username: 'rafa',
        displayName: 'Rafa',
        avatarUrl: null,
        avatarColor: '#7FB8FF',
        score: 9.5,
        isViewer: false,
      },
      {
        id: 'r2',
        userId: 'u-nina',
        username: 'nina',
        displayName: 'Nina',
        avatarUrl: null,
        avatarColor: '#B9A6FF',
        score: 9.5,
        isViewer: true,
      },
      {
        id: 'r3',
        userId: 'u-leo',
        username: 'leo',
        displayName: 'Léo',
        avatarUrl: null,
        avatarColor: '#FFB86B',
        score: 4.0,
        isViewer: false,
      },
    ];

    const layout = computeDotPlotLayout(inputs, 7.67, 2.59);
    expect(layout.maxStack).toBe(2);
    expect(layout.meanPercent).toBeCloseTo(76.7, 1);

    const leo = layout.points.find((p) => p.username === 'leo');
    const nina = layout.points.find((p) => p.username === 'nina');
    const rafa = layout.points.find((p) => p.username === 'rafa');

    expect(leo?.xPercent).toBe(40);
    expect(leo?.stackIndex).toBe(0);
    expect(leo?.stackSize).toBe(1);

    // Viewer gets stackIndex 0 at colliding score 9.5
    expect(nina?.xPercent).toBe(95);
    expect(nina?.stackIndex).toBe(0);
    expect(nina?.stackSize).toBe(2);

    expect(rafa?.xPercent).toBe(95);
    expect(rafa?.stackIndex).toBe(1);
    expect(rafa?.stackSize).toBe(2);

    expect(layout.summaryText).toContain('Média do grupo 7.7');
    expect(layout.summaryText).toContain('grupo dividido');
    expect(layout.summaryText).toContain('Nina (você): 9.5');
    expect(layout.summaryText).toContain('Léo: 4.0');

    const enLayout = computeDotPlotLayout(inputs, 7.67, 2.59, 'en');
    expect(enLayout.summaryText).toContain('Group average 7.7');
    expect(enLayout.summaryText).toContain('divided group');
    expect(enLayout.summaryText).toContain('Nina (you): 9.5');
    expect(enLayout.summaryText).toContain('Léo: 4.0');
  });

  it('formats match labels and prose in English when locale is en', () => {
    expect(formatConfidenceLabel('preliminar', 'en')).toBe('Preliminary');
    expect(formatConfidenceLabel('confiavel', 'en')).toBe('Reliable');
    expect(formatConfidenceLabel('solido', 'en')).toBe('Solid');

    expect(formatCommonAlbumsCount(0, 'en')).toBe('0 albums in common');
    expect(formatCommonAlbumsCount(1, 'en')).toBe('1 album in common');
    expect(formatCommonAlbumsCount(5, 'en')).toBe('5 albums in common');

    expect(formatMatchAriaLabel(null, 'match', 'en')).toBe('No match yet');
    expect(formatMatchAriaLabel(null, 'genre', 'en')).toBe('No genre affinity yet');
    expect(formatMatchAriaLabel(83.7, 'match', 'en')).toBe('84% match');
    expect(formatMatchAriaLabel(77.2, 'genre', 'en')).toBe('77% genre affinity');

    expect(formatMeanAbsDiff(0.8, 'en')).toBe('avg. difference of 0.8 points');
    expect(formatMeanAbsDiff(1.0, 'en')).toBe('avg. difference of 1.0 point');
    expect(formatMeanAbsDiff(2.45, 'en')).toBe('avg. difference of 2.5 points');

    expect(formatStdDev(0.5, 2, 'en')).toBe('similar scores');
    expect(formatStdDev(1.2, 2, 'en')).toBe('mixed scores');
    expect(formatStdDev(2.0, 2, 'en')).toBe('divided group');
  });

  it('parses home feed tabs and encodes/decodes cursors safely', () => {
    expect(parseHomeFeedTab(undefined)).toBe('tudo');
    expect(parseHomeFeedTab('grupos')).toBe('grupos');
    expect(parseHomeFeedTab('SEGUINDO')).toBe('seguindo');
    expect(parseHomeFeedTab('invalid')).toBe('tudo');

    const encoded = encodeFeedCursor({
      createdAt: '2026-12-13T10:30:00.000Z',
      id: '11111111-2222-3333-4444-555555555555',
    });
    expect(decodeFeedCursor(encoded)).toEqual({
      createdAt: '2026-12-13T10:30:00.000Z',
      id: '11111111-2222-3333-4444-555555555555',
    });

    expect(decodeFeedCursor('bad-cursor')).toBeNull();
    expect(decodeFeedCursor('not-a-date|11111111-2222-3333-4444-555555555555')).toBeNull();
    expect(decodeFeedCursor('2026-12-13T10:30:00.000Z|not-a-uuid')).toBeNull();
  });

  it('groups home feed items by album across different days and groups while preserving album order and singletons', () => {
    const items = [
      {
        reviewId: 'r1',
        score: 8.5,
        createdAt: '2026-12-13T18:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        reviewId: 'r2',
        score: 9.0,
        createdAt: '2026-12-13T14:00:00.000Z', // different group on alb-1
        album: { id: 'alb-1' },
        group: { id: 'grp-2' },
      },
      {
        reviewId: 'r-other',
        score: 8.0,
        createdAt: '2026-12-13T12:00:00.000Z', // different album singleton
        album: { id: 'alb-2' },
        group: { id: 'grp-1' },
      },
      {
        reviewId: 'r3',
        score: 7.5,
        createdAt: '2026-12-11T20:00:00.000Z', // different day and solo on alb-1
        album: { id: 'alb-1' },
        group: null,
      },
    ];

    const entries = groupHomeFeedItems(items);
    expect(entries).toHaveLength(2);

    expect(entries[0]).toEqual({
      kind: 'group',
      key: 'alb-1',
      latestCreatedAt: '2026-12-13T18:00:00.000Z',
      items: [items[0], items[1], items[3]],
      tracks: [],
    });

    expect(entries[1]?.kind).toBe('single');
    if (entries[1]?.kind === 'single') {
      expect(entries[1].item.reviewId).toBe('r-other');
    }
  });

  it('merges reviews and track items for the same album and merges multiple track items without reviews', () => {
    const items = [
      {
        kind: 'tracks' as const,
        id: 'trk-1',
        createdAt: '2026-12-15T19:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
        trackCount: 3,
        topTrack: { title: 'Tudo Que Você Podia Ser', score: 9.5 },
      },
      {
        kind: 'tracks' as const,
        id: 'trk-only-a',
        createdAt: '2026-12-15T18:30:00.000Z',
        album: { id: 'alb-2' },
        group: null,
        trackCount: 2,
        topTrack: { title: 'One More Time', score: 9.0 },
      },
      {
        kind: 'review' as const,
        reviewId: 'r1',
        score: 9.0,
        createdAt: '2026-12-15T18:00:00.000Z',
        album: { id: 'alb-1' },
        group: { id: 'grp-1' },
      },
      {
        kind: 'tracks' as const,
        id: 'trk-solo',
        createdAt: '2026-12-15T17:00:00.000Z',
        album: { id: 'alb-3' },
        group: null,
        trackCount: 1,
        topTrack: { title: 'Nights', score: 10 },
      },
      {
        kind: 'tracks' as const,
        id: 'trk-only-b',
        createdAt: '2026-12-14T15:00:00.000Z',
        album: { id: 'alb-2' },
        group: { id: 'grp-2' },
        trackCount: 1,
        topTrack: { title: 'Aerodynamic', score: 8.5 },
      },
    ];

    const entries = groupHomeFeedItems(items);
    expect(entries).toHaveLength(3);

    // alb-1: 1 review + 1 track item -> group, latestCreatedAt comes from tracks (19:00)
    expect(entries[0]).toEqual({
      kind: 'group',
      key: 'alb-1',
      latestCreatedAt: '2026-12-15T19:00:00.000Z',
      items: [items[2]],
      tracks: [items[0]],
    });

    // alb-2: 2 track items without reviews -> group
    expect(entries[1]).toEqual({
      kind: 'group',
      key: 'alb-2',
      latestCreatedAt: '2026-12-15T18:30:00.000Z',
      items: [],
      tracks: [items[1], items[4]],
    });

    // alb-3: 1 track item and 0 reviews -> tracks
    expect(entries[2]).toEqual({
      kind: 'tracks',
      key: 'tracks|trk-solo',
      item: items[3],
    });
  });

  it('picks the latest createdAt across reviews and tracks even when feed order is non-monotonic', () => {
    const items = [
      {
        kind: 'review' as const,
        reviewId: 'r-older',
        score: 8.0,
        createdAt: '2026-12-14T10:00:00.000Z',
        album: { id: 'alb-1' },
        group: null,
      },
      {
        kind: 'tracks' as const,
        id: 'trk-newer',
        createdAt: '2026-12-15T12:00:00.000Z',
        album: { id: 'alb-1' },
        group: null,
        trackCount: 2,
        topTrack: { title: 'Cais', score: 9.0 },
      },
    ];

    const entries = groupHomeFeedItems(items);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.kind).toBe('group');
    if (entries[0]?.kind === 'group') {
      expect(entries[0].latestCreatedAt).toBe('2026-12-15T12:00:00.000Z');
    }
  });

  it('picks match phrase keys across score rounding and clash boundaries', () => {
    expect(getMatchPhraseKey(null, null)).toBeNull();
    expect(getMatchPhraseKey(Number.NaN, 2.5)).toBeNull();

    // Score boundaries (rounded): < 50, 50..69, 70..84, >= 85
    expect(getMatchPhraseKey(49, null)).toBe('phraseVeryDifferentNone');
    expect(getMatchPhraseKey(49.4, null)).toBe('phraseVeryDifferentNone');
    expect(getMatchPhraseKey(49.5, null)).toBe('phraseDifferentNone');
    expect(getMatchPhraseKey(50, null)).toBe('phraseDifferentNone');
    expect(getMatchPhraseKey(69, null)).toBe('phraseDifferentNone');
    expect(getMatchPhraseKey(69.4, null)).toBe('phraseDifferentNone');
    expect(getMatchPhraseKey(69.5, null)).toBe('phraseSimilarNone');
    expect(getMatchPhraseKey(70, null)).toBe('phraseSimilarNone');
    expect(getMatchPhraseKey(84, null)).toBe('phraseSimilarNone');
    expect(getMatchPhraseKey(84.4, null)).toBe('phraseSimilarNone');
    expect(getMatchPhraseKey(84.5, null)).toBe('phraseAlmostSameNone');
    expect(getMatchPhraseKey(85, null)).toBe('phraseAlmostSameNone');

    // Clash boundaries: null / < 1.5 -> None, 1.5..<2.5 -> SmallClash, >= 2.5 -> BigClash
    expect(getMatchPhraseKey(73, undefined)).toBe('phraseSimilarNone');
    expect(getMatchPhraseKey(73, 1.49)).toBe('phraseSimilarNone');
    expect(getMatchPhraseKey(73, 1.5)).toBe('phraseSimilarSmallClash');
    expect(getMatchPhraseKey(73, 2.49)).toBe('phraseSimilarSmallClash');
    expect(getMatchPhraseKey(73, 2.5)).toBe('phraseSimilarBigClash');
    expect(getMatchPhraseKey(90, 2.5)).toBe('phraseAlmostSameBigClash');
    expect(getMatchPhraseKey(40, 1.5)).toBe('phraseVeryDifferentSmallClash');
    expect(getMatchPhraseKey(55, 3.0)).toBe('phraseDifferentBigClash');
  });

  it('picks the biggest clash as highlight, or falls back to the highest shared >= 8 album without duplicating it', () => {
    const agreements = [
      { albumId: 'a1', title: 'Clube Da Esquina', scoreU: 10, scoreV: 9.5, absDiff: 0.5 },
      { albumId: 'a2', title: 'Acabou Chorare', scoreU: 9.5, scoreV: 9.0, absDiff: 0.5 },
      { albumId: 'a3', title: 'Blonde', scoreU: 9.5, scoreV: 10, absDiff: 0.5 },
    ];
    const clashes = [
      { albumId: 'c1', title: 'BRAT', scoreU: 7.5, scoreV: 5.0, absDiff: 2.5 },
      { albumId: 'c2', title: 'Kind Of Blue', scoreU: 8.5, scoreV: 10, absDiff: 1.5 },
    ];

    const withClash = pickMatchHighlight(agreements, clashes);
    expect(withClash.kind).toBe('clash');
    expect(withClash.item?.albumId).toBe('c1');
    expect(withClash.clashes.map((c) => c.albumId)).toEqual(['c2']);
    expect(withClash.agreements.map((a) => a.albumId)).toEqual(['a1', 'a2', 'a3']);

    // The same album can come back as a clash and as an agreement: it only shows as a clash
    const overlapping = pickMatchHighlight([...agreements, clashes[0]!, clashes[1]!], clashes);
    expect(overlapping.agreements.map((a) => a.albumId)).toEqual(['a1', 'a2', 'a3']);

    // No clashes: picks largest sum (19.5), tie-broken alphabetically ('Blonde' before 'Clube Da Esquina')
    const shared = pickMatchHighlight(agreements, []);
    expect(shared.kind).toBe('shared');
    expect(shared.item?.albumId).toBe('a3');
    expect(shared.agreements.map((a) => a.albumId)).toEqual(['a1', 'a2']);
    expect(shared.clashes).toEqual([]);

    // Tie-break by smallest absDiff when sum is equal (9 + 9 = 18 vs 10 + 8 = 18)
    const tieDiff = pickMatchHighlight(
      [
        { albumId: 't1', title: 'Album A', scoreU: 10, scoreV: 8, absDiff: 2 },
        { albumId: 't2', title: 'Album B', scoreU: 9, scoreV: 9, absDiff: 0 },
      ],
      [],
    );
    expect(tieDiff.kind).toBe('shared');
    expect(tieDiff.item?.albumId).toBe('t2');

    // No album where both gave >= 8
    const belowEight = pickMatchHighlight(
      [{ albumId: 'b1', title: 'Meh', scoreU: 8.0, scoreV: 7.5, absDiff: 0.5 }],
      [],
    );
    expect(belowEight.kind).toBeNull();
    expect(belowEight.item).toBeNull();
    expect(belowEight.agreements).toHaveLength(1);
  });

  it('splits match genres into both, moreYou, and moreOther, and derives suggestion tone', () => {
    const split = splitMatchGenres(
      [{ genreId: 'g1', name: 'MPB' }],
      [
        { genreId: 'g2', name: 'Neo-soul', affinityU: 2.5, affinityV: -1.0 },
        { genreId: 'g3', name: 'Hyperpop', affinityU: -1.5, affinityV: 3.0 },
      ],
    );

    expect(split.both.map((g) => g.genreId)).toEqual(['g1']);
    expect(split.moreYou.map((g) => g.genreId)).toEqual(['g2']);
    expect(split.moreOther.map((g) => g.genreId)).toEqual(['g3']);

    expect(getSuggestionTone([9.5, 9.0, 10])).toBe('loved');
    expect(getSuggestionTone([9.0])).toBe('loved');
    expect(getSuggestionTone([9.5, 8.5])).toBe('liked');
    expect(getSuggestionTone([8.0])).toBe('liked');
    expect(getSuggestionTone([])).toBe('liked');
  });
});

describe('buildGroupDetailRows', () => {
  const base = { album: { id: 'alb-1' }, group: null };
  const review = (reviewId: string, author: string, createdAt: string) => ({
    ...base,
    reviewId,
    score: 8,
    createdAt,
    author: { id: author },
  });
  const tracks = (id: string, author: string, createdAt: string, trackCount = 1, score = 9) => ({
    ...base,
    kind: 'tracks' as const,
    id,
    createdAt,
    trackCount,
    topTrack: { title: 'Faixa', score },
    author: { id: author },
  });

  it('shows someone with a score and rated tracks once, and keeps tracks-only people', () => {
    const rows = buildGroupDetailRows(
      [
        review('r-ana', 'ana', '2026-12-10T10:00:00Z'),
        review('r-bia', 'bia', '2026-12-12T10:00:00Z'),
      ],
      [
        tracks('t-ana', 'ana', '2026-12-13T10:00:00Z'),
        tracks('t-caio', 'caio', '2026-12-11T10:00:00Z'),
      ],
    );
    expect(rows.map((row) => row.key)).toEqual(['r-ana', 'r-bia', 'tracks-t-caio']);
    expect(rows[0]?.tracks.map((item) => item.id)).toEqual(['t-ana']);
    expect(rows[1]?.tracks).toEqual([]);
    expect(rows[2]?.review).toBeNull();
    expect(rows[2]?.author.id).toBe('caio');
  });

  it('merges tracks rated on different days into one row and sums them', () => {
    const rows = buildGroupDetailRows(
      [],
      [
        tracks('t-2', 'caio', '2026-12-12T10:00:00Z', 2, 7.5),
        tracks('t-1', 'caio', '2026-12-11T10:00:00Z', 3, 9.5),
      ],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.latestMs).toBe(Date.parse('2026-12-12T10:00:00Z'));
    expect(summarizeTrackItems(rows[0]!.tracks)).toEqual({ trackCount: 5, topScore: 9.5 });
  });
});
