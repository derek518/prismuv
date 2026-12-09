import type { Metadata } from 'next';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { LiveBoardClient, type LiveBoardPayload } from '@/components/LiveBoardClient';
import { getSiteBaseUrl } from '@/lib/siteUrl';

export const dynamic = 'force-dynamic';

const base = getSiteBaseUrl();

async function fetchPublicBoard(slug: string): Promise<LiveBoardPayload | null> {
  const apiUrl = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  try {
    const res = await fetch(`${apiUrl}/v1/public/live/${encodeURIComponent(slug)}?period=7d`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as LiveBoardPayload;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const board = await fetchPublicBoard(slug);
  const rawName = (board?.site.name || slug).slice(0, 24).trim();
  const title = `${rawName} — Live Verified Traffic Board`;
  const domainText = board?.site.domains?.[0] || `${slug}.com`;
  const description = `Live verified 7d analytics & AI crawler board for ${rawName} (${domainText}): clean human UV, optical purity ratio, top pages & OAI/Claude/Perplexity hits.`;

  if (!board) {
    return {
      title,
      description,
      robots: { index: false, follow: false },
      alternates: {
        canonical: `/live/${encodeURIComponent(slug)}`,
      },
    };
  }

  return {
    title,
    description,
    alternates: {
      canonical: `/live/${encodeURIComponent(slug)}`,
    },
    openGraph: {
      url: `${base}/live/${encodeURIComponent(slug)}`,
      type: 'website',
      title: `${title} · PrismUV`,
      description,
    },
  };
}

export default async function PublicLiveBoardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const board = await fetchPublicBoard(slug);
  const siteName = board?.site.name || slug;
  const canonicalUrl = `${base}/live/${encodeURIComponent(slug)}`;

  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${siteName} Verified Public Telemetry Board`,
    url: canonicalUrl,
    description: `Public real-time clean human visitor analytics and AI crawler audit board for ${siteName}.`,
  };

  const datasetSchema = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: `${siteName} 7-Day Verified Web Telemetry`,
    url: canonicalUrl,
    description: 'Privacy-first clean human UV, optical purity ratio, and AI edge crawler hits measured by PrismUV.',
    license: 'https://creativecommons.org/licenses/by/4.0/',
    isAccessibleForFree: true,
    creator: { '@type': 'Organization', name: 'PrismUV', url: `${base}/` },
    keywords: ['web analytics', 'bot filtering', 'AI crawler telemetry', 'optical purity'],
    distribution: [
      {
        '@type': 'DataDownload',
        encodingFormat: 'application/json',
        contentUrl: `${base}/v1/public/live/${encodeURIComponent(slug)}?period=7d`,
      },
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: `${siteName} Live Board`, item: canonicalUrl },
    ],
  };

  const schemas: Record<string, unknown>[] = board
    ? [webPageSchema, datasetSchema, breadcrumbSchema]
    : [webPageSchema, breadcrumbSchema];

  return (
    <>
      <JsonLdScripts
        idPrefix="live-board"
        schemas={schemas}
      />
      <LiveBoardClient slug={slug} initialBoard={board} />
    </>
  );
}
