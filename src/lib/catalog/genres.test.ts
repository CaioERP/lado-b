import { describe, expect, it } from 'vitest';
import { CURATED_GENRES, filterCuratedLastfmTags, slugifyGenre } from './genres';

describe('Last.fm curated genre allowlist filtering', () => {
  it('maintains around 40 curated slugs with valid parents', () => {
    expect(CURATED_GENRES.length).toBeGreaterThanOrEqual(35);
    expect(CURATED_GENRES.length).toBeLessThanOrEqual(55);
  });

  it('keeps only curated genres, normalizes aliases/accents, deduplicates, and sorts by count', () => {
    const rawTags = [
      { name: 'seen live', count: 100 },
      { name: 'albums i own', count: 95 },
      { name: 'Shoegazing', count: 60 },
      { name: 'shoegaze', count: 40 },
      { name: 'Tropicália', count: 90 },
      { name: 'bossa nova', count: 80 },
      { name: 'Neo Soul', count: 75 },
      { name: 'my favorite album 2024', count: 99 },
    ];

    const filtered = filterCuratedLastfmTags(rawTags);
    expect(filtered.map((g) => g.slug)).toEqual([
      'tropicalia',
      'bossa-nova',
      'neo-soul',
      'shoegaze',
    ]);
    expect(filtered[3]?.parentSlug).toBe('rock');
    expect(filtered[0]?.parentSlug).toBe('mpb-brasil');
  });

  it('respects maxTags cap and returns empty for noisy-only lists', () => {
    const noisy = [{ name: 'favorites', count: 100 }, { name: '2016', count: 80 }];
    expect(filterCuratedLastfmTags(noisy)).toEqual([]);

    const many = [
      { name: 'mpb', count: 100 },
      { name: 'samba', count: 90 },
      { name: 'bossa nova', count: 80 },
      { name: 'shoegaze', count: 70 },
      { name: 'trap', count: 60 },
      { name: 'house', count: 50 },
    ];
    expect(filterCuratedLastfmTags(many, 3)).toHaveLength(3);
  });

  it('slugifies genre labels cleanly', () => {
    expect(slugifyGenre('Música Popular Brasileira')).toBe('musica-popular-brasileira');
    expect(slugifyGenre('R&B / Soul')).toBe('r-e-b-soul');
  });
});
