import { describe, expect, it } from 'vitest';
import { coverSrcSet } from './cover-image';

const HASH = 'https://cdn-images.dzcdn.net/images/cover/abc123';

describe('coverSrcSet', () => {
  it('lists every width for a 1000px Deezer cover', () => {
    expect(coverSrcSet(`${HASH}/1000x1000-000000-80-0-0.jpg`)).toBe(
      [120, 160, 250, 400, 600, 1000]
        .map((w) => `${HASH}/${w}x${w}-000000-80-0-0.jpg ${w}w`)
        .join(', '),
    );
  });

  it('accepts the short file name, artist images and other dzcdn hosts', () => {
    expect(coverSrcSet(`${HASH}/1000x1000.jpg`)).toContain(`${HASH}/250x250.jpg 250w`);
    expect(coverSrcSet('https://e-cdns-images.dzcdn.net/images/artist/x/1000x1000.jpg')).toContain(
      '/images/artist/x/120x120.jpg 120w',
    );
  });

  it('never goes above the original size', () => {
    expect(coverSrcSet(`${HASH}/500x500.jpg`)).toBe(
      [120, 160, 250, 400, 500].map((w) => `${HASH}/${w}x${w}.jpg ${w}w`).join(', '),
    );
  });

  it.each([
    '',
    'http://cdn-images.dzcdn.net/images/cover/abc/1000x1000.jpg',
    'https://example.com/images/cover/abc/1000x1000.jpg',
    'https://dzcdn.net.evil.com/images/cover/abc/1000x1000.jpg',
    'https://cdn-images.dzcdn.net/images/cover/abc/cover.jpg',
    'https://cdn-images.dzcdn.net/images/cover/abc/1000x500.jpg',
  ])('returns undefined for %s', (url) => expect(coverSrcSet(url)).toBeUndefined());
});
