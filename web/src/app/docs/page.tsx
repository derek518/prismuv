import type { Metadata } from 'next';
import { DocsClient } from '@/components/DocsClient';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Integration Docs, REST API & 36 MCP Tools',
  description:
    'Integrate PrismUV in 1 line (/s/{site_id}/prismuv.js) across Next.js, Workers, Vite & Astro. Explore /llms.txt, /llms-full.txt, REST API & 36 MCP tools.',
  alternates: {
    canonical: '/docs',
  },
  openGraph: {
    url: `${base}/docs`,
    type: 'article',
    title: 'PrismUV Integration, REST API & AI MCP Guide',
    description:
      '1-line single JS installation, custom conversion funnels, Creem/Stripe RPV attribution, Fail-Open AdGuard, and 36-tool MCP setup.',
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
      'Step-by-step developer and AI agent documentation for installing PrismUV via /s/{site_id}/prismuv.js, querying /v1 REST API, and attaching the 36-tool prismuv-mcp server.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Docs & AI Integration', item: `${base}/docs` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([techArticleSchema, breadcrumbSchema]).replace(/</g, '\\u003c'),
        }}
      />
      <DocsClient />
    </>
  );
}
