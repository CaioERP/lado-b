import { afterEach, describe, expect, it } from 'vitest';
import robots from './robots';

const ORIGINAL_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;
const ORIGINAL_VERCEL_URL = process.env.VERCEL_URL;

afterEach(() => {
  if (ORIGINAL_SITE_URL === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL_SITE_URL;
  }
  if (ORIGINAL_VERCEL_URL === undefined) {
    delete process.env.VERCEL_URL;
  } else {
    process.env.VERCEL_URL = ORIGINAL_VERCEL_URL;
  }
});

describe('robots()', () => {
  it('allows root, /conheca, and /u/ while disallowing all other paths', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://lado-b-app.vercel.app';

    const result = robots();
    expect(result).toEqual({
      rules: {
        userAgent: '*',
        allow: ['/$', '/conheca', '/u/'],
        disallow: ['/'],
      },
      sitemap: 'https://lado-b-app.vercel.app/sitemap.xml',
    });
  });
});
