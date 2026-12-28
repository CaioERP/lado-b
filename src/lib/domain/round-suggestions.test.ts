import { describe, expect, it } from 'vitest';
import {
  buildRoundSuggestions,
  ROUND_SUGGESTIONS_MAX,
  ROUND_SUGGESTIONS_VISIBLE,
  type RoundIndicationCandidate,
  type RoundSuggestion,
} from './round-suggestions';

function makeSuggestion(id: string, overrides: Partial<RoundSuggestion> = {}): RoundSuggestion {
  return {
    albumId: id,
    deezerId: Number(id.replace(/\D/g, '') || 100),
    title: `Album ${id}`,
    artist: `Artist ${id}`,
    year: 2020,
    coverUrl: null,
    viewerScore: null,
    suggestedBy: null,
    ...overrides,
  };
}

function makeIndication(
  id: string,
  ratedCount: number,
  addedAt: string,
  overrides: Partial<RoundIndicationCandidate> = {},
): RoundIndicationCandidate {
  return {
    ...makeSuggestion(id),
    ratedCount,
    addedAt,
    ...overrides,
  };
}

describe('buildRoundSuggestions', () => {
  it('exposes the configured visible and max limits', () => {
    expect(ROUND_SUGGESTIONS_VISIBLE).toBe(5);
    expect(ROUND_SUGGESTIONS_MAX).toBe(30);
  });

  it('removes albums already played in a round from both lists', () => {
    const result = buildRoundSuggestions({
      queue: [makeSuggestion('a1'), makeSuggestion('a2'), makeSuggestion('a3')],
      indications: [
        makeIndication('a2', 0, '2026-12-20T12:00:00Z'),
        makeIndication('a4', 1, '2026-12-21T12:00:00Z'),
        makeIndication('a5', 0, '2026-12-22T12:00:00Z'),
      ],
      playedAlbumIds: new Set(['a2', 'a4']),
    });

    expect(result.queue.map((item) => item.albumId)).toEqual(['a1', 'a3']);
    expect(result.indications.map((item) => item.albumId)).toEqual(['a5']);
  });

  it('keeps an album present in both lists only in queue', () => {
    const result = buildRoundSuggestions({
      queue: [makeSuggestion('a1'), makeSuggestion('a2')],
      indications: [
        makeIndication('a2', 0, '2026-12-25T12:00:00Z'),
        makeIndication('a3', 2, '2026-12-24T12:00:00Z'),
      ],
      playedAlbumIds: new Set(),
    });

    expect(result.queue.map((item) => item.albumId)).toEqual(['a1', 'a2']);
    expect(result.indications.map((item) => item.albumId)).toEqual(['a3']);
  });

  it('preserves queue order as received', () => {
    const result = buildRoundSuggestions({
      queue: [makeSuggestion('q3'), makeSuggestion('q1'), makeSuggestion('q2')],
      indications: [],
      playedAlbumIds: new Set(),
    });

    expect(result.queue.map((item) => item.albumId)).toEqual(['q3', 'q1', 'q2']);
  });

  it('sorts indications by ratedCount ascending and addedAt descending on ties', () => {
    const result = buildRoundSuggestions({
      queue: [],
      indications: [
        makeIndication('i-2-old', 2, '2026-12-01T10:00:00Z'),
        makeIndication('i-0-old', 0, '2026-12-10T10:00:00Z'),
        makeIndication('i-1-mid', 1, '2026-12-15T10:00:00Z'),
        makeIndication('i-0-new', 0, '2026-12-20T10:00:00Z'),
        makeIndication('i-1-new', 1, '2026-12-22T10:00:00Z'),
      ],
      playedAlbumIds: new Set(),
    });

    expect(result.indications.map((item) => item.albumId)).toEqual([
      'i-0-new',
      'i-0-old',
      'i-1-new',
      'i-1-mid',
      'i-2-old',
    ]);
  });

  it('caps both queue and indications at 30 items', () => {
    const queue = Array.from({ length: 35 }, (_, idx) => makeSuggestion(`q-${idx + 1}`));
    const indications = Array.from({ length: 35 }, (_, idx) =>
      makeIndication(`i-${idx + 1}`, idx, '2026-12-20T10:00:00Z'),
    );

    const result = buildRoundSuggestions({
      queue,
      indications,
      playedAlbumIds: new Set(),
    });

    expect(result.queue.map((item) => item.albumId)).toEqual(
      queue.slice(0, 30).map((item) => item.albumId),
    );
    expect(result.indications.map((item) => item.albumId)).toEqual(
      indications.slice(0, 30).map((item) => item.albumId),
    );
  });

  it('returns empty lists for empty inputs', () => {
    const result = buildRoundSuggestions({
      queue: [],
      indications: [],
      playedAlbumIds: new Set(['x1']),
    });

    expect(result.queue.map((item) => item.albumId)).toEqual([]);
    expect(result.indications.map((item) => item.albumId)).toEqual([]);
  });

  it('does not mutate the input arrays', () => {
    const queue = Object.freeze([makeSuggestion('q2'), makeSuggestion('q1')]);
    const indications = Object.freeze([
      makeIndication('i2', 2, '2026-12-10T10:00:00Z'),
      makeIndication('i1', 0, '2026-12-20T10:00:00Z'),
    ]);

    const result = buildRoundSuggestions({
      queue,
      indications,
      playedAlbumIds: new Set(),
    });

    expect(queue.map((item) => item.albumId)).toEqual(['q2', 'q1']);
    expect(indications.map((item) => item.albumId)).toEqual(['i2', 'i1']);
    expect(result.queue.map((item) => item.albumId)).toEqual(['q2', 'q1']);
    expect(result.indications.map((item) => item.albumId)).toEqual(['i1', 'i2']);
  });
});
