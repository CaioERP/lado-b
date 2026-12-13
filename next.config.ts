import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Lets a Cloudflare quick tunnel (random *.trycloudflare.com host) load dev-only assets/HMR
  // when sharing the local dev server. Only affects `next dev`.
  allowedDevOrigins: ['*.trycloudflare.com'],
  images: {
    // Free-tier constraint: avoid Vercel image optimization quota; use plain <img> tags.
    unoptimized: true,
  },
};

export default nextConfig;
