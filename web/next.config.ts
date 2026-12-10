import type { NextConfig } from 'next';

const internalApi = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:18210').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  output: 'standalone',
  async rewrites() {
    return [
      { source: '/v1/:path*', destination: `${internalApi}/v1/:path*` },
      { source: '/auth/:path*', destination: `${internalApi}/auth/:path*` },
      { source: '/t/:path*', destination: `${internalApi}/t/:path*` },
      { source: '/prismuv.js', destination: `${internalApi}/prismuv.js` },
      { source: '/s/:path*', destination: `${internalApi}/s/:path*` },
      { source: '/f.js', destination: `${internalApi}/f.js` },
      { source: '/p/:path*', destination: `${internalApi}/p/:path*` },
      { source: '/llms.txt', destination: `${internalApi}/llms.txt` },
      { source: '/llms-full.txt', destination: `${internalApi}/llms-full.txt` },
      { source: '/openapi.json', destination: `${internalApi}/openapi.json` },
      { source: '/docs/api.md', destination: `${internalApi}/docs/api.md` },
      { source: '/docs/ai-integration.md', destination: `${internalApi}/docs/ai-integration.md` },
      { source: '/docs/prismuv-skill.md', destination: `${internalApi}/docs/prismuv-skill.md` },
    ];
  },
};

export default nextConfig;
