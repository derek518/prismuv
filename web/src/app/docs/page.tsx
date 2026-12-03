import type { Metadata } from 'next';
import { DocsClient } from '@/components/DocsClient';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Docs — 1-Line Single-JS Integration, REST API & AI MCP Guide',
  description:
    'Integrate PrismUV analytics in 1 line (<script defer src="/s/SITE_ID/prismuv.js">) across HTML, Next.js, Cloudflare Workers, Vite, Astro, and WordPress. Explore /llms.txt, SKILL.md, and 26 MCP tools.',
  alternates: {
    canonical: '/docs',
  },
  openGraph: {
    url: `${base}/docs`,
    type: 'article',
    title: 'PrismUV Integration, API & AI Agent Guide',
    description:
      '1-line single JS installation, custom conversion funnels, Fail-Open AdGuard, and 26-tool MCP setup for Claude Code, Cursor, and Codex.',
  },
};

export default function DocsPortalPage() {
  const techArticleSchema = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: 'PrismUV 1-Line Single-JS Integration, Open REST API & AI Agent Guide',
    url: `${base}/docs`,
    author: { '@type': 'Organization', name: 'PrismUV' },
    description:
      'Step-by-step developer and AI agent documentation for installing PrismUV via /s/{site_id}/prismuv.js, querying /v1 REST API, and attaching the 26-tool prismuv-mcp server.',
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(techArticleSchema).replace(/</g, '\\u003c'),
        }}
      />
      <DocsClient />
    </>
  );
}
