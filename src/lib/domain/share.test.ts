import { describe, expect, it } from 'vitest';
import {
  buildShareTextWithLink,
  resolveShareAppUrl,
  stripReviewMentionsToPlainText,
} from './share';

describe('resolveShareAppUrl', () => {
  it('prefers the configured site URL and keeps only the origin', () => {
    expect(resolveShareAppUrl('https://lado-b-app.vercel.app/', 'http://localhost:3000')).toBe(
      'https://lado-b-app.vercel.app',
    );
    expect(resolveShareAppUrl('https://lado-b-app.vercel.app/conheca?x=1', null)).toBe(
      'https://lado-b-app.vercel.app',
    );
  });

  it('falls back to the current origin when the configured URL is missing or invalid', () => {
    expect(resolveShareAppUrl(undefined, 'http://localhost:3000')).toBe('http://localhost:3000');
    expect(resolveShareAppUrl('  ', 'http://localhost:3000')).toBe('http://localhost:3000');
    expect(resolveShareAppUrl('not a url', 'http://localhost:3000')).toBe('http://localhost:3000');
    expect(resolveShareAppUrl('javascript:alert(1)', 'http://localhost:3000')).toBe(
      'http://localhost:3000',
    );
  });

  it('returns null when nothing usable is available', () => {
    expect(resolveShareAppUrl(null, null)).toBeNull();
    expect(resolveShareAppUrl('ftp://example.com', '')).toBeNull();
  });
});

describe('buildShareTextWithLink', () => {
  it('puts the app link on its own line after the text', () => {
    expect(
      buildShareTextWithLink('Avaliei Blonde no Lado B', 'https://lado-b-app.vercel.app'),
    ).toBe('Avaliei Blonde no Lado B\nhttps://lado-b-app.vercel.app');
  });

  it('keeps the text unchanged without a link and returns only the link without text', () => {
    expect(buildShareTextWithLink(' Avaliei Blonde ', null)).toBe('Avaliei Blonde');
    expect(buildShareTextWithLink('', 'https://lado-b-app.vercel.app')).toBe(
      'https://lado-b-app.vercel.app',
    );
  });
});

describe('stripReviewMentionsToPlainText (share cards)', () => {
  it('strips user and album mention markup down to clean readable titles and names', () => {
    const raw =
      'Acho que @[Nina](user:11111111-1111-4111-8111-111111111111) vai amar; lembrou #[Rodeo](deezer:302127) e #[Blonde](album:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa)!';
    expect(stripReviewMentionsToPlainText(raw)).toBe(
      'Acho que Nina vai amar; lembrou Rodeo e Blonde!',
    );
  });
});
