import type { MetadataRoute } from 'next';
import { AI_BOTS } from '@/lib/bots-data';
import { INTEGRATION_GUIDES } from '@/lib/integrations-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';
import { VS_COMPARISONS } from '@/lib/vs-data';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteBaseUrl();
  const now = new Date('2026-12-06T00:00:00Z');

  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${base}/demo`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/geo-audit`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/adsense-ivt-checker`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/llms-txt-generator`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/robots-txt-ai-checker`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/schema-checker`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/utm-builder`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/og-preview`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/mcp`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/revenue-attribution`, lastModified: now, changeFrequency: 'weekly', priority: 0.95 },
    { url: `${base}/bots`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    ...AI_BOTS.map((bot) => ({
      url: `${base}/bots/${bot.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
    { url: `${base}/integrations`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    ...INTEGRATION_GUIDES.map((guide) => ({
      url: `${base}/integrations/${guide.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
    { url: `${base}/guides`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/guides/chatgpt-search-geo-playbook`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/guides/llms-txt-specification-guide`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/guides/ai-crawler-robots-txt-cloudflare-guide`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/guides/adsense-ivt-bot-protection-guide`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/ai-visibility`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/answer-engine-optimization`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/adguard`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/vs/plausible`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/vs/ga4`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    ...VS_COMPARISONS.map((cmp) => ({
      url: `${base}/vs/${cmp.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
    { url: `${base}/docs`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/press`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/live/lokadrop`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/llms.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/llms-full.txt`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/docs/api.md`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/docs/ai-integration.md`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/docs/prismuv-skill.md`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
  ];
}
