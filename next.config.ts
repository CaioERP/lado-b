import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    // Free-tier constraint: avoid Vercel image optimization quota; use plain <img> tags.
    unoptimized: true,
  },
};

export default nextConfig;
