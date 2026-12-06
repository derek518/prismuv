import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '@/lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  const base = getSiteBaseUrl();
  const publicAllow = [
    '/',
    '/geo-audit',
    '/llms-txt-generator',
    '/robots-txt-ai-checker',
    '/schema-checker',
    '/utm-builder',
    '/og-preview',
    '/bots',
    '/bots/',
    '/integrations',
    '/integrations/',
    '/mcp',
    '/revenue-attribution',
    '/guides',
    '/guides/',
    '/ai-visibility',
    '/answer-engine-optimization',
    '/adguard',
    '/vs/',
    '/docs',
    '/press',
    '/press/',
    '/privacy',
    '/terms',
    '/llms.txt',
    '/llms-full.txt',
    '/pricing.md',
    '/.well-known/mcp.json',
    '/.well-known/mcp/server-card.json',
    '/indexnow-key.txt',
    '/docs/',
    '/live/',
    '/openapi.json',
    '/s/',
    '/prismuv.js',
    '/p/',
    '/f.js',
  ];
  const privateDisallow = ['/app/', '/login', '/auth/', '/v1/', '/t/'];

  return {
    rules: [
      {
        userAgent: '*',
        allow: publicAllow,
        disallow: privateDisallow,
      },
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'ClaudeBot',
          'Claude-SearchBot',
          'PerplexityBot',
          'GPTBot',
          'Google-Extended',
          'Applebot-Extended',
        ],
        allow: publicAllow,
        disallow: privateDisallow,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
