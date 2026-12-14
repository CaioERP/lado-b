import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo/site-url';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: {
      userAgent: '*',
      allow: ['/$', '/conheca', '/u/'],
      disallow: ['/'],
    },
    sitemap: new URL('/sitemap.xml', siteUrl).toString(),
  };
}
