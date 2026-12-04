import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PrismUV — Optical Web Analytics & GEO Radar',
    short_name: 'PrismUV',
    description:
      'Privacy-first web analytics (<4KB JS), 3-layer AdSense IVT protection, AI crawler telemetry, Sitemap GEO audits & 36 MCP tools.',
    start_url: '/app',
    display: 'standalone',
    background_color: '#050914',
    theme_color: '#050914',
    icons: [
      {
        src: '/favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/favicon.ico',
        sizes: '32x32',
        type: 'image/x-icon',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
