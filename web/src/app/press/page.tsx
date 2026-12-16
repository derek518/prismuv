import type { Metadata } from 'next';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PressPageClient } from '@/components/PressPageClient';
import {
  PRISMUV_PRESS_FACTS,
  PRISMUV_SCREENSHOTS,
  buildImageObjectSchema,
} from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Press Kit, Architecture & Official Screenshots',
  description: PRISMUV_PRESS_FACTS.seoDescription,
  alternates: {
    canonical: '/press',
  },
  openGraph: {
    url: `${base}/press`,
    type: 'website',
    title: PRISMUV_PRESS_FACTS.seoTitle,
    description: PRISMUV_PRESS_FACTS.seoDescription,
    images: [
      {
        url: '/press/prismuv-landing.png',
        width: 1280,
        height: 720,
        alt: PRISMUV_PRESS_FACTS.heading,
      },
    ],
  },
};

export default function PressPage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: PRISMUV_PRESS_FACTS.heading,
    url: `${base}/press`,
    description: PRISMUV_PRESS_FACTS.seoDescription,
  };

  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'PrismUV',
    url: `${base}/`,
    email: 'hello@prismuv.com',
    logo: `${base}/icon-512.png`,
    sameAs: [
      'https://github.com/derek518/prismuv',
      'https://www.npmjs.com/package/prismuv-mcp',
      'https://glama.ai/mcp/servers/derek518/prismuv',
      'https://peerlist.io/derek518/project/prismuv',
      'https://mcprush.com/derek518/prismuv-mcp',
      'https://www.saashub.com/prismuv',
    ],
    description: PRISMUV_PRESS_FACTS.fullSummary,
  };

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Linux, Docker, Web',
    url: `${base}/`,
    offers: [
      { '@type': 'Offer', name: 'Self-Hosted Core (MIT)', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Cloud Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Fleet Pro Studio', price: '19', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'AutoSite Network', price: '79', priceCurrency: 'USD' },
    ],
  };

  const imageSchemas = PRISMUV_SCREENSHOTS.map((shot) => buildImageObjectSchema(shot, base));

  return (
    <>
      <JsonLdScripts
        idPrefix="press"
        schemas={[webPageSchema, orgSchema, softwareSchema, ...imageSchemas]}
      />
      <PressPageClient />
    </>
  );
}
