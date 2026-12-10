import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Code2, Download, Terminal } from 'lucide-react';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, SafeAtText } from '@/components/PublicDarkShell';
import { INTEGRATION_GUIDES, INTEGRATION_GUIDES_BY_SLUG } from '@/lib/integrations-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const dynamicParams = false;

export function generateStaticParams() {
  return INTEGRATION_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = INTEGRATION_GUIDES_BY_SLUG[slug];
  if (!guide) {
    return { title: 'Integration Not Found' };
  }
  return {
    title: guide.metaTitle,
    description: guide.metaDescription,
    alternates: { canonical: `/integrations/${guide.slug}` },
    openGraph: {
      url: `${base}/integrations/${guide.slug}`,
      type: 'article',
      title: `${guide.metaTitle} · PrismUV`,
      description: guide.metaDescription,
    },
  };
}

export default async function IntegrationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = INTEGRATION_GUIDES_BY_SLUG[slug];
  if (!guide) {
    notFound();
  }

  const techArticleSchema = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: guide.h1Title,
    description: guide.metaDescription,
    dateModified: '2026-12-10',
    datePublished: '2026-12-06',
    mainEntityOfPage: `${base}/integrations/${guide.slug}`,
    author: { '@type': 'Organization', name: 'PrismUV' },
    publisher: { '@type': 'Organization', name: 'PrismUV', url: `${base}/` },
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: `How to integrate PrismUV with ${guide.frameworkName}`,
    step: guide.steps.map((step) => ({
      '@type': 'HowToStep',
      name: step.title,
      text: step.detail,
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Integrations', item: `${base}/integrations` },
      { '@type': 'ListItem', position: 3, name: guide.frameworkName, item: `${base}/integrations/${guide.slug}` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: guide.faqs.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts idPrefix={`int-${guide.slug}`} schemas={[techArticleSchema, howToSchema, breadcrumbSchema, faqSchema]} />
      <PublicDarkShell activePath={`/integrations/${guide.slug}`} ctaSource={`integration_${guide.slug}`}>
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-[#8FB0BA]">
            <Link href="/integrations" className="inline-flex items-center gap-1 font-semibold text-[#10F5A0] hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" />
              All Integrations
            </Link>
            <span>/</span>
            <span className="font-mono text-[#22D3EE]">{guide.badge}</span>
            <span>·</span>
            <span>Setup time: {guide.setupTime}</span>
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(1.95rem,3.8vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {guide.h1Title}
          </h1>

          <div className="panel border-l-4 border-l-[#10F5A0] bg-[#071422] p-5 space-y-3">
            <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-[#10F5A0]">
              <Code2 className="h-3.5 w-3.5" />
              <span>Architecture Summary</span>
            </div>
            <p className="max-w-[78ch] text-[15px] leading-relaxed text-[#E3F2F1]">
              <SafeAtText text={guide.executiveSummary} />
            </p>
            <div className="grid gap-2 pt-1 sm:grid-cols-2">
              {guide.capabilities.map((cap) => (
                <div key={cap} className="flex items-start gap-2 text-[13px] text-[#CFE0E5]">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10F5A0]" />
                  <span><SafeAtText text={cap} /></span>
                </div>
              ))}
            </div>
            {guide.downloadUrl && (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={guide.downloadUrl}
                  download
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#10F5A0] px-5 py-2.5 text-[13.5px] font-bold text-[#031510] hover:opacity-90"
                >
                  <Download className="h-4 w-4" />
                  <span>{guide.downloadLabel || 'Download Official Package'}</span>
                </a>
                <Link
                  href="/adsense-ivt-checker"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10"
                >
                  <span>Run Free AdSense &amp; IVT Check →</span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Ordered Setup Steps */}
        <article className="space-y-6">
          {guide.steps.map((step) => (
            <section key={step.title} className="panel min-w-0 space-y-3 border border-[#172C46] bg-[#071222] p-6 [overflow-wrap:anywhere]">
              <h2 className="font-display text-[1.35rem] font-bold text-white">{step.title}</h2>
              <p className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
                <SafeAtText text={step.detail} />
              </p>
              <div className="min-w-0 overflow-hidden rounded-lg border border-[#1E3A58] bg-[#040914] p-4">
                <div className="mb-2 font-mono text-[11.5px] font-semibold text-[#22D3EE]">{step.codeLabel}</div>
                <pre className="overflow-x-auto font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
                  {step.code}
                </pre>
              </div>
            </section>
          ))}
        </article>

        {/* Pitfalls + Quick Verify */}
        <section className="grid gap-5 md:grid-cols-2">
          <div className="panel min-w-0 border border-[#172C46] bg-[#071222] p-6 space-y-3 [overflow-wrap:anywhere]">
            <h2 className="flex items-center gap-2 font-display text-[1.15rem] font-bold text-[#FBBF24]">
              <AlertCircle className="h-5 w-5" />
              <span>Common Production Pitfalls to Avoid</span>
            </h2>
            <ul className="space-y-2 text-[13.5px] leading-relaxed text-[#B4CAD1]">
              {guide.pitfalls.map((pit) => (
                <li key={pit} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]" />
                  <span className="min-w-0 [overflow-wrap:anywhere]"><SafeAtText text={pit} /></span>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel min-w-0 border border-emerald-400/30 bg-[#061820] p-6 space-y-3 [overflow-wrap:anywhere]">
            <h2 className="flex items-center gap-2 font-display text-[1.15rem] font-bold text-[#10F5A0]">
              <Terminal className="h-5 w-5" />
              <span>Instant Verification Check</span>
            </h2>
            <p className="text-[13.5px] text-[#CFE0E5]">
              Verify live header delivery and crawler visibility right after deploying:
            </p>
            <pre className="overflow-x-auto rounded-md border border-white/10 bg-[#040914] p-3 font-mono text-[12px] text-[#D8EAE7]">
              {guide.verifyCommand}
            </pre>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link href="/bots" className="btn-secondary text-[12.5px]">
                Inspect AI Bots Directory -&gt;
              </Link>
              <Link href="/app/sites/new" className="btn-emerald text-[12.5px]">
                Create Free Site ID <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        <PublicFaqSection heading={`${guide.frameworkName} Integration FAQ`} faqs={guide.faqs} />
      </PublicDarkShell>
    </>
  );
}
