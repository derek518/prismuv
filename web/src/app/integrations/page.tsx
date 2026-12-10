import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Code2, Cpu, ShieldCheck, Terminal } from 'lucide-react';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, SafeAtText, type PublicFaqItem } from '@/components/PublicDarkShell';
import { INTEGRATION_GUIDES } from '@/lib/integrations-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Analytics & AI Crawler Integrations: Next.js, CF, WordPress & Chrome',
  description:
    'Copy-paste guides & official downloads for PrismUV: Next.js App Router, Cloudflare Workers /_t proxy, WordPress AdGuard plugin, and Chrome GEO extension.',
  alternates: { canonical: '/integrations' },
  openGraph: {
    url: `${base}/integrations`,
    type: 'website',
    title: 'Framework Integrations, WordPress Plugin & Chrome GEO Checker · PrismUV',
    description:
      'Step-by-step Next.js, Cloudflare Workers /_t proxy, WordPress AdSense IVT plugin, Chrome GEO Checker, and MCP setup guides.',
  },
};

const INTEGRATIONS_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Do I need both the client JS snippet and edge middleware to use PrismUV?',
    qZh: '接入 PrismUV 必须同时配前端 JS 和服务端中间件吗？',
    aEn: 'One `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js">` tag handles Clean Human UV, Core Web Vitals, AdGuard IVT, and JS errors immediately. Adding edge middleware simply unlocks `/t/edge` non-JS AI crawler telemetry as well.',
    aZh: '前端 1 行 `<script>` 即开箱统计真人流量、Web Vitals、广告防护与 JS 崩溃；如希望同步观测不跑 JS 的 OAI-SearchBot/ClaudeBot 等 AI 爬虫，只需按指南补一段边缘中间件或 Worker 规则。',
  },
  {
    qEn: 'Which setup guarantees highest event accuracy against browser ad blockers?',
    qZh: '哪种接入模式抗浏览器广告屏蔽插件效果最好？',
    aEn: 'Our Cloudflare Workers `/_t/*` first-party proxy keeps script delivery and beacons on your own apex domain, preventing third-party domain blocklists from dropping clean sessions.',
    aZh: '使用 Cloudflare Workers 第一方 `/_t/*` 同域代理抗拦截率最高。',
  },
  {
    qEn: 'Can AI assistants automatically wire PrismUV into my Next.js or HTML repo?',
    qZh: '能否让 Cursor 或 Claude Code 自动帮我的项目接好 PrismUV？',
    aEn: 'Yes—point your coding assistant directly to `https://prismuv.com/docs/prismuv-skill.md` and pair `npx -y prismuv-mcp` to verify ingestion live.',
    aZh: '可以，直接让 Agent 读取 `/docs/prismuv-skill.md` 即可按规范自动完成布码与自测。',
  },
];

export default function IntegrationsHubPage() {
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'PrismUV Stack & Edge Integration Guides',
    url: `${base}/integrations`,
    description:
      'Step-by-step code guides for integrating PrismUV cookieless analytics and AI crawler telemetry across Next.js App Router and Cloudflare Workers.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Integrations', item: `${base}/integrations` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: INTEGRATIONS_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts idPrefix="integrations-hub" schemas={[collectionSchema, breadcrumbSchema, faqSchema]} />
      <PublicDarkShell activePath="/integrations" ctaSource="integrations_hub">
        <section className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
            <Code2 className="h-3.5 w-3.5" />
            <span>Production Stack Recipes · Zero-Config SDK + Edge Crawlers</span>
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            Framework Integrations &amp; First-Party Edge Telemetry Guides
          </h1>

          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            <SafeAtText text="Deploy cookieless Clean Human analytics, 300ms Fail-Open AdGuard protection, and real-time `OAI-SearchBot` / `ClaudeBot` / `PerplexityBot` edge capture in under 5 minutes." />
          </p>
        </section>

        <section className="grid gap-5 md:grid-cols-2">
          {INTEGRATION_GUIDES.map((guide) => (
            <Link
              key={guide.slug}
              href={`/integrations/${guide.slug}`}
              className="panel group flex min-w-0 flex-col justify-between border border-[#18314D] bg-[#071222] p-6 transition-colors hover:border-[#10F5A0]/50"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11.5px] font-semibold text-[#22D3EE]">{guide.badge}</span>
                  <span className="rounded bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-[#10F5A0]">
                    {guide.setupTime}
                  </span>
                </div>
                <h2 className="font-display text-[1.4rem] font-bold text-white group-hover:text-[#10F5A0]">
                  {guide.frameworkName}
                </h2>
                <p className="text-[14px] leading-relaxed text-[#B4CAD1]">
                  <SafeAtText text={guide.executiveSummary} />
                </p>
                <ul className="space-y-1.5 pt-1 text-[13px] text-[#DCEAEB]">
                  {guide.capabilities.map((cap) => (
                    <li key={cap} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10F5A0]" />
                      <span className="min-w-0"><SafeAtText text={cap} /></span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#10F5A0]">
                Open Step-by-Step Setup <ArrowRight className="h-4 w-4" />
              </div>
            </Link>
          ))}
        </section>

        <section className="panel grid gap-6 border border-[#172C46] bg-[#071222] p-6 md:grid-cols-2">
          <div className="space-y-2">
            <h2 className="flex items-center gap-2 font-display text-[1.2rem] font-bold text-white">
              <Cpu className="h-5 w-5 text-[#22D3EE]" />
              <span>Using Cursor, Claude Code, or Codex CLI?</span>
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              <SafeAtText text="Point your AI assistant straight at our Markdown specification (`/docs/prismuv-skill.md`) or attach our 36-tool MCP Server (`npx -y prismuv-mcp`)." />
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 md:justify-end">
            <Link href="/mcp" className="btn-secondary text-[13px]">
              <Terminal className="h-4 w-4 text-[#22D3EE]" />
              36-Tool MCP Setup
            </Link>
            <Link href="/docs" className="btn-emerald text-[13px]">
              Full Interactive Docs -&gt;
            </Link>
          </div>
        </section>

        <PublicFaqSection heading="Integration & Proxy Setup FAQ" faqs={INTEGRATIONS_FAQS} />
      </PublicDarkShell>
    </>
  );
}
