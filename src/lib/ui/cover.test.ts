import { describe, expect, it } from 'vitest';
import { COVER_PLACEHOLDER_TONES, getCoverPlaceholderTone } from './cover';

describe('getCoverPlaceholderTone', () => {
  it('returns the same neutral tone for the same seed regardless of case or outer spaces', () => {
    const first = getCoverPlaceholderTone('Clube da Esquina');
    const second = getCoverPlaceholderTone('  clube da esquina  ');

    expect(first).toEqual(second);
    expect(COVER_PLACEHOLDER_TONES).toContain(first);
  });

  it('returns the first tone for empty input', () => {
    expect(getCoverPlaceholderTone('')).toEqual(COVER_PLACEHOLDER_TONES[0]);
    expect(getCoverPlaceholderTone('   ')).toEqual(COVER_PLACEHOLDER_TONES[0]);
  });

  it('distributes across multiple neutral tones for different album names', () => {
    const seeds = [
      'Clube da Esquina',
      'Blonde',
      'Brat',
      'Acabou Chorare',
      'Construção',
      'Sobrevivendo no Inferno',
      'A Tábua de Esmeralda',
      'Transa',
    ];
    const picked = new Set(seeds.map((seed) => getCoverPlaceholderTone(seed).background));

    expect(picked.size).toBeGreaterThan(1);
  });
});
