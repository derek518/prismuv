import type { Metadata } from 'next';
import { GuidesIndexClient } from '@/components/GuidesIndexClient';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { ENGINEERING_GUIDES } from '@/lib/guides-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Technical GEO Playbooks, llms.txt & AdSense IVT Guides',
  description:
    'Engineering playbooks on ranking in ChatGPT Search and Perplexity, structuring <=8KB llms.txt, configuring AI robots.txt + Cloudflare WAF, and protecting Google AdSense.',
  alternates: {
    canonical: '/guides',
  },
  openGraph: {
    url: `${base}/guides`,
    type: 'website',
    title: 'PrismUV Technical GEO & Analytics Engineering Guides',
    description:
      'Actionable guides on ChatGPT Search GEO, llms.txt budgets, AI crawler robots.txt policies, and 300ms Fail-Open AdSense protection.',
  },
};

export default function GuidesIndexPage() {
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'PrismUV Technical GEO & Analytics Engineering Playbooks',
    url: `${base}/guides`,
    description:
      'Field-tested engineering guides covering ChatGPT Search ranking, llms.txt size budgets, OAI-SearchBot robots.txt rules, and AdSense IVT defense.',
  };

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: ENGINEERING_GUIDES.map((g, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: g.title,
      url: `${base}/guides/${g.slug}`,
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Engineering Playbooks', item: `${base}/guides` },
    ],
  };

  const summaries = ENGINEERING_GUIDES.map((g) => ({
    slug: g.slug,
    badge: g.badge,
    title: g.title,
    summary: g.verdictSummary,
    readingTime: g.readingTime,
  }));

  return (
    <>
      <JsonLdScripts idPrefix="guides-idx" schemas={[collectionSchema, itemListSchema, breadcrumbSchema]} />
      <GuidesIndexClient guides={summaries} />
    </>
  );
}
