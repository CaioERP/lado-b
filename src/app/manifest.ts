import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Lado B',
    short_name: 'Lado B',
    description:
      'Avalie álbuns com amigos, forme grupos privados, compare notas e descubra matches de gosto.',
    lang: 'pt-BR',
    start_url: '/',
    display: 'standalone',
    background_color: '#0F0F0E',
    theme_color: '#0F0F0E',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
