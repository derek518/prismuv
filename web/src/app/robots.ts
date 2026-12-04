import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '@/lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  const base = getSiteBaseUrl();
  const publicAllow = [
    '/',
    '/geo-audit',
    '/llms-txt-generator',
    '/robots-txt-ai-checker',
    '/ai-visibility',
    '/adguard',
    '/vs/',
    '/docs',
    '/press',
    '/press/',
    '/privacy',
    '/terms',
    '/llms.txt',
    '/llms-full.txt',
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
        userAgent: ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'GPTBot'],
        allow: publicAllow,
        disallow: privateDisallow,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
