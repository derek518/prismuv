import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Bot, ExternalLink, Radar, ShieldCheck } from 'lucide-react';
import { BotRuleCopyCard } from '@/components/BotRuleCopyCard';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, SafeAtText } from '@/components/PublicDarkShell';
import { AI_BOTS, AI_BOTS_BY_SLUG } from '@/lib/bots-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const dynamicParams = false;

export function generateStaticParams() {
  return AI_BOTS.map((bot) => ({ slug: bot.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const bot = AI_BOTS_BY_SLUG[slug];
  if (!bot) {
    return { title: 'Crawler Not Found' };
  }
  return {
    title: bot.metaTitle,
    description: bot.metaDescription,
    alternates: { canonical: `/bots/${bot.slug}` },
    openGraph: {
      url: `${base}/bots/${bot.slug}`,
      type: 'article',
      title: `${bot.metaTitle} · PrismUV`,
      description: bot.metaDescription,
    },
  };
}

export default async function BotDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bot = AI_BOTS_BY_SLUG[slug];
  if (!bot) {
    notFound();
  }

  const techArticleSchema = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: bot.h1Title,
    description: bot.metaDescription,
    dateModified: '2026-12-06',
    datePublished: '2026-12-06',
    mainEntityOfPage: `${base}/bots/${bot.slug}`,
    author: { '@type': 'Organization', name: 'PrismUV' },
    publisher: { '@type': 'Organization', name: 'PrismUV', url: `${base}/` },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'AI Bots Directory', item: `${base}/bots` },
      { '@type': 'ListItem', position: 3, name: bot.name, item: `${base}/bots/${bot.slug}` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: bot.faqs.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const relatedBots = bot.relatedSlugs.map((s) => AI_BOTS_BY_SLUG[s]).filter(Boolean);

  return (
    <>
      <JsonLdScripts idPrefix={`bot-${bot.slug}`} schemas={[techArticleSchema, breadcrumbSchema, faqSchema]} />
      <PublicDarkShell activePath={`/bots/${bot.slug}`} ctaSource={`bot_${bot.slug}`}>
        <section className="space-y-5">
          <div className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-[#8FB0BA]">
            <Link href="/bots" className="inline-flex items-center gap-1 font-semibold text-[#10F5A0] hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" />
              All AI Crawlers
            </Link>
            <span>/</span>
            <span className="font-mono text-[#22D3EE]">{bot.operator}</span>
            <span>·</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-[#E3F2F1]">
              {bot.categoryLabel}
            </span>
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(1.95rem,3.8vw,2.85rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {bot.h1Title}
          </h1>

          <div className="panel border-l-4 border-l-[#10F5A0] bg-[#071422] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold uppercase tracking-wider text-[#10F5A0]">
              <span className="inline-flex items-center gap-1.5">
                <Bot className="h-3.5 w-3.5" />
                Recommended Policy: {bot.recommendedLabel}
              </span>
              <a
                href={bot.officialDocsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono font-semibold text-[#22D3EE] hover:underline"
              >
                Official Vendor Docs <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="max-w-[78ch] text-[15px] leading-relaxed text-[#E3F2F1]">{bot.executiveSummary}</p>
            <div className="rounded-md border border-[#18314D] bg-[#040914] px-3.5 py-2.5 font-mono text-[12px] text-[#9CB7C0] [overflow-wrap:anywhere]">
              <span className="text-[#22D3EE]">User-Agent:</span> <SafeAtText text={bot.sampleUserAgent} />
            </div>
          </div>
        </section>

        {/* Technical Specs Strip */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="panel border border-[#172C46] bg-[#071222] p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8FB0BA]">Robots.txt Token</div>
            <div className="font-mono text-[14px] font-bold text-[#10F5A0]">{bot.userAgentToken}</div>
            <p className="text-[12px] text-[#9CB7C0]">{bot.respectsRobotsTxt}</p>
          </div>
          <div className="panel border border-[#172C46] bg-[#071222] p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8FB0BA]">IP Verification</div>
            <div className="text-[13.5px] font-semibold text-white">Vendor CIDR / rDNS</div>
            <p className="text-[12px] text-[#9CB7C0]">{bot.ipVerification}</p>
          </div>
          <div className="panel border border-[#172C46] bg-[#071222] p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8FB0BA]">Search Visibility</div>
            <div className="text-[13.5px] font-semibold text-white">{bot.category === 'ai_search' ? 'High Citation Impact' : 'Separate From Search'}</div>
            <p className="text-[12px] text-[#9CB7C0]">{bot.searchVisibilityImpact}</p>
          </div>
          <div className="panel border border-[#172C46] bg-[#071222] p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8FB0BA]">Test Your Site Live</div>
            <div className="text-[13.5px] font-semibold text-white">12-Bot Policy Check</div>
            <Link href="/robots-txt-ai-checker" className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#10F5A0] hover:underline">
              Check robots.txt now <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* Copyable Rules */}
        <section className="space-y-4">
          <h2 className="font-display text-[1.5rem] font-bold text-white">
            Copyable robots.txt &amp; Cloudflare WAF Rules for {bot.name}
          </h2>
          <BotRuleCopyCard
            botSlug={bot.slug}
            botName={bot.name}
            allowSnippet={bot.robotsAllowSnippet}
            blockSnippet={bot.robotsBlockSnippet}
            wafSnippet={bot.cloudflareWafSnippet}
          />
        </section>

        {/* Deep Behavior Notes + Comparison Matrix */}
        <article className="panel space-y-7 border border-[#172C46] bg-[#071222] p-6 sm:p-8">
          <section className="space-y-3">
            <h2 className="font-display text-[1.45rem] font-bold text-white">
              How {bot.name} Crawls &amp; Affects SEO, GEO, and Server Load
            </h2>
            {bot.behaviorNotes.map((para, idx) => (
              <p key={idx} className="max-w-[78ch] text-[14.5px] leading-relaxed text-[#CFE0E5]">
                {para}
              </p>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-[1.35rem] font-bold text-white">
              {bot.name} Engineering Checklist &amp; Operational Tradeoffs
            </h2>
            <div className="overflow-x-auto rounded-lg border border-[#172C46]">
              <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#172C46] bg-[#08172B] text-[#8FB0BA]">
                    <th className="px-4 py-2.5 font-semibold">Dimension</th>
                    <th className="px-4 py-2.5 font-semibold">Observed Behavior</th>
                    <th className="px-4 py-2.5 font-semibold">Recommended Engineering Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14253B] text-[#DCEAEB]">
                  {bot.comparisonRows.map((row) => (
                    <tr key={row[0]}>
                      <td className="px-4 py-2.5 font-semibold text-white">{row[0]}</td>
                      <td className="px-4 py-2.5 text-[#CFE0E5]">{row[1]}</td>
                      <td className="px-4 py-2.5 text-[#10F5A0]">{row[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-lg border border-emerald-400/30 bg-[#061820] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-[64ch] space-y-1">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#10F5A0]">
                <Radar className="h-4 w-4" />
                <span>Monitor {bot.name} Hits in Real Time Without Client-Side Cookies</span>
              </div>
              <p className="text-[13.5px] leading-relaxed text-[#CFE0E5]">{bot.edgeTrackingNote}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link href="/integrations/nextjs" className="btn-secondary text-[12.5px]">
                Next.js Edge Setup -&gt;
              </Link>
              <Link href="/app/sites/new" className="btn-emerald text-[12.5px]">
                <ShieldCheck className="h-4 w-4" />
                Track {bot.name} Free
              </Link>
            </div>
          </section>
        </article>

        <PublicFaqSection heading={`${bot.name} Frequently Asked Questions`} faqs={bot.faqs} />

        {/* Related Bots */}
        <section className="space-y-4">
          <h2 className="font-display text-[1.35rem] font-bold text-white">Related AI Crawlers</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {relatedBots.map((rel) => (
              <Link
                key={rel.slug}
                href={`/bots/${rel.slug}`}
                className="panel border border-[#18314D] bg-[#071222] p-4 hover:border-[#10F5A0]/50"
              >
                <div className="font-mono text-[14px] font-bold text-[#10F5A0]">{rel.name}</div>
                <div className="mt-1 text-[12px] text-[#8FB0BA]">{rel.operator} · {rel.categoryLabel}</div>
                <div className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-white">
                  Read spec <ArrowRight className="h-3 w-3" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </PublicDarkShell>
    </>
  );
}
