import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Lets a Cloudflare quick tunnel (random *.trycloudflare.com host) and Playwright (which uses
  // 127.0.0.1) load dev-only assets/HMR from a dev server started on localhost. Only affects
  // `next dev`; Next 16 allows a single dev server per project directory, so e2e reuses it.
  allowedDevOrigins: ['*.trycloudflare.com', '127.0.0.1'],
  images: {
    // Free-tier constraint: avoid Vercel image optimization quota; use plain <img> tags.
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self'",
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
