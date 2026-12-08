import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CheckCircle2, MinusCircle, Terminal } from 'lucide-react';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, SafeAtText } from '@/components/PublicDarkShell';
import { VS_COMPARISONS, VS_COMPARISONS_BY_SLUG } from '@/lib/vs-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const dynamicParams = false;

export function generateStaticParams() {
  return VS_COMPARISONS.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const spec = VS_COMPARISONS_BY_SLUG[slug];
  if (!spec) {
    return { title: 'Comparison Not Found' };
  }
  return {
    title: spec.metaTitle,
    description: spec.metaDescription,
    alternates: { canonical: `/vs/${spec.slug}` },
    openGraph: {
      url: `${base}/vs/${spec.slug}`,
      type: 'article',
      title: `${spec.metaTitle} · PrismUV`,
      description: spec.metaDescription,
    },
  };
}

export default async function VsComparisonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const spec = VS_COMPARISONS_BY_SLUG[slug];
  if (!spec) {
    notFound();
  }

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: spec.h1Title,
    description: spec.metaDescription,
    dateModified: '2026-12-06',
    datePublished: '2026-12-06',
    mainEntityOfPage: `${base}/vs/${spec.slug}`,
    author: { '@type': 'Organization', name: 'PrismUV' },
    publisher: { '@type': 'Organization', name: 'PrismUV', url: `${base}/` },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: `vs ${spec.competitorName}`, item: `${base}/vs/${spec.slug}` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: spec.faqs.map((item) => ({
      '@type': 'Question',
      name: item.qEn.replace(/`/g, ''),
      acceptedAnswer: { '@type': 'Answer', text: item.aEn.replace(/`/g, '') },
    })),
  };

  const otherComparisons = [
    { href: '/vs/plausible', label: 'vs Plausible' },
    { href: '/vs/ga4', label: 'vs GA4' },
    ...VS_COMPARISONS.filter((c) => c.slug !== spec.slug).map((c) => ({
      href: `/vs/${c.slug}`,
      label: `vs ${c.competitorName}`,
    })),
  ];

  return (
    <>
      <JsonLdScripts idPrefix={`vs-${spec.slug}`} schemas={[articleSchema, breadcrumbSchema, faqSchema]} />
      <PublicDarkShell activePath={`/vs/${spec.slug}`} ctaSource={`vs_${spec.slug}`}>
        <section className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11.5px] font-semibold text-[#10F5A0]">
            {spec.badge}
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(1.95rem,3.8vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {spec.h1Title}
          </h1>

          <div className="panel border-l-4 border-l-[#10F5A0] bg-[#071422] p-5 space-y-3">
            <div className="text-[12px] font-bold uppercase tracking-wider text-[#10F5A0]">
              Honest Technical Verdict
            </div>
            <p className="max-w-[78ch] text-[15px] leading-relaxed text-[#E3F2F1]">
              <SafeAtText text={spec.executiveVerdict} />
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link href="/app/sites/new" className="btn-emerald text-[13px]">
                Try PrismUV Cloud Free ($0) <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/geo-audit" className="btn-secondary text-[13px]">
                Try Free Live GEO Audit -&gt;
              </Link>
            </div>
          </div>
        </section>

        {/* Honest Split Cards */}
        <section className="grid gap-5 md:grid-cols-2">
          <div className="panel min-w-0 border border-[#172C46] bg-[#071222] p-6 space-y-3 [overflow-wrap:anywhere]">
            <h2 className="flex items-center gap-2 font-display text-[1.2rem] font-bold text-[#10F5A0]">
              <CheckCircle2 className="h-5 w-5" />
              <span>When PrismUV Fits Better</span>
            </h2>
            <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#DCEAEB]">
              {spec.whenPrismuvWins.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#10F5A0]" />
                  <span className="min-w-0">
                    <SafeAtText text={pt} />
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel min-w-0 border border-[#172C46] bg-[#071222] p-6 space-y-3 [overflow-wrap:anywhere]">
            <h2 className="flex items-center gap-2 font-display text-[1.2rem] font-bold text-[#FBBF24]">
              <MinusCircle className="h-5 w-5" />
              <span>When {spec.competitorName} Is the Better Choice</span>
            </h2>
            <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#B4CAD1]">
              {spec.whenCompetitorWins.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]" />
                  <span className="min-w-0">
                    <SafeAtText text={pt} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Side-by-Side Comparison Matrix */}
        <section className="space-y-4">
          <h2 className="font-display text-[1.5rem] font-bold text-white">
            PrismUV vs. {spec.competitorName}: Same-Criteria Feature Matrix
          </h2>
          <div className="overflow-x-auto rounded-xl border border-[#172C46] bg-[#06101E]">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#172C46] bg-[#08172B] text-[#8FB0BA]">
                  <th className="px-4 py-3 font-semibold">Capability</th>
                  <th className="px-4 py-3 font-bold text-[#10F5A0]">PrismUV</th>
                  <th className="px-4 py-3 font-semibold text-white">{spec.competitorName}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B] text-[#DCEAEB]">
                {spec.comparisonRows.map((row) => (
                  <tr key={row[0]} className="hover:bg-[#0B182B]">
                    <td className="px-4 py-3 font-semibold text-white">{row[0]}</td>
                    <td className="px-4 py-3 text-[#10F5A0]">
                      <SafeAtText text={row[1]} />
                    </td>
                    <td className="px-4 py-3 text-[#B4CAD1]">
                      <SafeAtText text={row[2]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Deep Dive + Parallel Migration Code */}
        <article className="panel space-y-6 border border-[#172C46] bg-[#071222] p-6 sm:p-8">
          {spec.deepSections.map((sec) => (
            <section key={sec.heading} className="space-y-2.5">
              <h2 className="font-display text-[1.35rem] font-bold text-white">
                <SafeAtText text={sec.heading} />
              </h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
                  <SafeAtText text={p} />
                </p>
              ))}
            </section>
          ))}

          <section className="space-y-3 border-t border-[#14253B] pt-5">
            <div className="flex items-center gap-2 font-mono text-[12.5px] font-bold text-[#22D3EE]">
              <Terminal className="h-4 w-4" />
              <span>
                <SafeAtText text={spec.migrationSnippetTitle} />
              </span>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[#1E3A58] bg-[#040914] p-4 font-mono text-[12.5px] leading-relaxed text-[#D8EAE7]">
              {spec.migrationSnippet}
            </pre>
            <div className="flex flex-wrap gap-3 text-[13px]">
              <Link href="/integrations/nextjs" className="font-semibold text-[#10F5A0] hover:underline">
                Next.js Integration Guide -&gt;
              </Link>
              <Link href="/integrations/cloudflare-workers" className="font-semibold text-[#22D3EE] hover:underline">
                Cloudflare Workers /_t Proxy -&gt;
              </Link>
            </div>
          </section>
        </article>

        <PublicFaqSection heading={`PrismUV vs. ${spec.competitorName} FAQ`} faqs={spec.faqs} />

        {/* Cross-link Comparisons */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#172C46] bg-[#071222] p-5">
          <span className="text-[13.5px] font-semibold text-white">Explore other benchmarks:</span>
          <div className="flex flex-wrap gap-2">
            {otherComparisons.map((item) => (
              <Link key={item.href} href={item.href} className="btn-secondary px-3 py-1.5 text-[12.5px]">
                {item.label}
              </Link>
            ))}
          </div>
        </section>
      </PublicDarkShell>
    </>
  );
}
