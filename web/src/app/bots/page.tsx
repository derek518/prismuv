import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Bot, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicDarkShell, PublicFaqSection, type PublicFaqItem } from '@/components/PublicDarkShell';
import { AI_BOTS } from '@/lib/bots-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'AI Crawler Directory: GPTBot, OAI-SearchBot & ClaudeBot',
  description:
    'Technical directory covering OAI-SearchBot, GPTBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended & Bytespider with robots.txt & WAF rules.',
  alternates: { canonical: '/bots' },
  openGraph: {
    url: `${base}/bots`,
    type: 'website',
    title: 'AI Crawler & Search Bot Directory · PrismUV',
    description:
      'Compare AI search retrieval crawlers vs foundation model training bots with copy-paste robots.txt policies, Cloudflare WAF filters, and edge telemetry.',
  },
};

const BOTS_HUB_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Which AI crawlers should stay allowed in robots.txt for SEO and AI search traffic?',
    qZh: '为了获得 ChatGPT、Claude 与 Perplexity 搜索引流，哪些 AI 爬虫必须保持放行？',
    aEn: 'Always keep retrieval crawlers allowed on public pages: OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Googlebot, and Bingbot. Only restrict training tokens like GPTBot or Bytespider if your licensing requires it.',
    aZh: '检索引用类爬虫应保持公开页面放行，包括 OAI-SearchBot、ChatGPT-User、ClaudeBot、Claude-SearchBot、Claude-User、PerplexityBot 以及 Googlebot / Bingbot。模型预训练爬虫（如 GPTBot）则可按需独立控制。',
  },
  {
    qEn: 'Can I allow ChatGPT Search while blocking OpenAI foundation model training?',
    qZh: '能不能只允许 ChatGPT Search 搜索引用，同时禁止页面用于 OpenAI 模型训练？',
    aEn: 'Yes. OpenAI intentionally separates OAI-SearchBot (ChatGPT Search citations) from GPTBot (model pre-training). Disallowing GPTBot while explicitly allowing OAI-SearchBot preserves search visibility cleanly.',
    aZh: '可以。在 robots.txt 中对 `GPTBot` 设置 `Disallow: /` 的同时显式为 `OAI-SearchBot` 与 `ChatGPT-User` 配置 `Allow: /` 即可隔离。',
  },
  {
    qEn: 'Why do client-side analytics tools miss OAI-SearchBot and ClaudeBot traffic?',
    qZh: '为什么传统的客户端统计脚本看不到 OAI-SearchBot 或 ClaudeBot 抓取记录？',
    aEn: 'AI retrieval crawlers parse initial server-rendered HTML and Markdown (`/llms.txt`) directly without firing client browser analytics events. Logging User-Agent telemetry at Next.js middleware or Cloudflare Workers (`/t/edge`) captures every crawl accurately.',
    aZh: '绝大多数 AI 检索爬虫直接读取服务端首屏 HTML 与 `/llms.txt`，不执行客户端 JS 统计埋点；需要借助 Next.js 中间件或 Cloudflare Worker 在边缘向 `/t/edge` 异步上报。',
  },
  {
    qEn: 'How can I verify that a crawler claiming to be OAI-SearchBot or Googlebot is authentic?',
    qZh: '如何防止恶意采集器伪造 OAI-SearchBot 或 Googlebot 的 User-Agent？',
    aEn: 'Match source IPs against official JSON IP ranges published by OpenAI (`searchbot.json`), Perplexity, and Google reverse DNS checks, or use Cloudflare Verified Bot (`cf.client.bot`) rules before skipping WAF challenges.',
    aZh: '在 Cloudflare WAF 或网关层校验官方公开 CIDR IP 段、`cf.client.bot` 已验证爬虫标识或反向 DNS，切勿单独凭 UA 放行。',
  },
  {
    qEn: 'How do I test my domain across 12 AI crawlers without logging in?',
    qZh: '有没有免登录在线检查自己域名对各 AI 爬虫放行情况的工具？',
    aEn: 'Run your live URL through `/robots-txt-ai-checker` or `/geo-audit` on PrismUV to inspect live HTTP access, `robots.txt` inheritance, and `/llms.txt` discovery immediately.',
    aZh: '可直接在 PrismUV 免费运行 `/robots-txt-ai-checker` 或 `/geo-audit`，几秒内自动测试所有主流 AI 爬虫规则与页面就绪度。',
  },
];

export default function BotsDirectoryPage() {
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'AI Crawler & Search Bot Directory',
    url: `${base}/bots`,
    description:
      'Reference encyclopedia of AI search and foundation training bots including OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended, and Bytespider.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'AI Bots Directory', item: `${base}/bots` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: BOTS_HUB_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const searchBots = AI_BOTS.filter((b) => b.category === 'ai_search');
  const trainingBots = AI_BOTS.filter((b) => b.category === 'ai_training');

  return (
    <>
      <JsonLdScripts idPrefix="bots-hub" schemas={[collectionSchema, breadcrumbSchema, faqSchema]} />
      <PublicDarkShell activePath="/bots" ctaSource="bots_directory">
        <section className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
            <Bot className="h-3.5 w-3.5" />
            <span>AI Crawler Encyclopedia · Verified User-Agents &amp; Edge Policies</span>
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            AI Crawler &amp; Search Bot Directory: Search Citations vs. Model Training
          </h1>

          <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            Stop hitting blanket CDN bot switches that wipe out ChatGPT Search and Perplexity referrals. Inspect exact User-Agent headers, IP verification methods, copyable `robots.txt` &amp; Cloudflare WAF snippets, and live edge tracking setup across 10 major AI crawlers.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/robots-txt-ai-checker" className="btn-emerald text-[13.5px]">
              Test Your Domain Across 12 AI Bots <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/geo-audit" className="btn-secondary text-[13.5px]">
              Run Full Live GEO Audit -&gt;
            </Link>
            <Link href="/integrations/cloudflare-workers" className="btn-secondary text-[13.5px]">
              Track Bots via Cloudflare Workers -&gt;
            </Link>
          </div>
        </section>

        {/* AI Search vs Training Overview Matrix */}
        <section className="space-y-4">
          <h2 className="font-display text-[1.55rem] font-bold text-white">
            Complete AI Bot Comparison Table (Search vs. Training)
          </h2>
          <div className="overflow-x-auto rounded-xl border border-[#172C46] bg-[#06101E]">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#172C46] bg-[#08172B] text-[#8FB0BA]">
                  <th className="px-4 py-3 font-semibold">Crawler</th>
                  <th className="px-4 py-3 font-semibold">Operator</th>
                  <th className="px-4 py-3 font-semibold">Intent Class</th>
                  <th className="px-4 py-3 font-semibold">Recommended Default</th>
                  <th className="px-4 py-3 font-semibold">Search Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B] text-[#DCEAEB]">
                {AI_BOTS.map((bot) => (
                  <tr key={bot.slug} className="hover:bg-[#0B182B]">
                    <td className="px-4 py-3 font-mono font-semibold text-white">
                      <Link href={`/bots/${bot.slug}`} className="text-[#10F5A0] hover:underline">
                        {bot.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[#B4CAD1]">{bot.operator}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          bot.category === 'ai_search'
                            ? 'border border-emerald-400/30 bg-emerald-500/10 text-[#10F5A0]'
                            : 'border border-amber-400/30 bg-amber-500/10 text-[#FBBF24]'
                        }`}
                      >
                        {bot.categoryLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#CFE0E5]">{bot.recommendedLabel}</td>
                    <td className="px-4 py-3 text-[#9CB7C0]">{bot.searchVisibilityImpact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Search Bots Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[#10F5A0]">
            <CheckCircle2 className="h-5 w-5" />
            <h2 className="font-display text-[1.45rem] font-bold text-white">
              AI Search &amp; Live Retrieval Bots (Recommended: Allow)
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {searchBots.map((bot) => (
              <Link
                key={bot.slug}
                href={`/bots/${bot.slug}`}
                className="panel group flex flex-col justify-between border border-[#18314D] bg-[#071222] p-5 transition-colors hover:border-[#10F5A0]/50"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[15px] font-bold text-white group-hover:text-[#10F5A0]">
                      {bot.name}
                    </span>
                    <span className="rounded bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-[#22D3EE]">
                      {bot.operator}
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[#B4CAD1]">{bot.executiveSummary}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#10F5A0]">
                  View rules &amp; WAF setup <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Training Bots Section */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-[#FBBF24]">
            <ShieldAlert className="h-5 w-5" />
            <h2 className="font-display text-[1.45rem] font-bold text-white">
              Model Training Tokens &amp; High-Volume Scrapers (Policy Controlled)
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {trainingBots.map((bot) => (
              <Link
                key={bot.slug}
                href={`/bots/${bot.slug}`}
                className="panel group flex flex-col justify-between border border-[#18314D] bg-[#071222] p-5 transition-colors hover:border-[#FBBF24]/50"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[15px] font-bold text-white group-hover:text-[#FBBF24]">
                      {bot.name}
                    </span>
                    <span className="rounded bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-[#FBBF24]">
                      {bot.operator} · {bot.recommendedLabel}
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[#B4CAD1]">{bot.executiveSummary}</p>
                </div>
                <div className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#FBBF24]">
                  View robots.txt &amp; WAF recipe <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Architecture Guidance */}
        <section className="panel grid gap-6 border border-[#172C46] bg-[#071222] p-6 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="flex items-center gap-2 font-display text-[1.15rem] font-bold text-white">
              <ShieldCheck className="h-5 w-5 text-[#10F5A0]" />
              Separate Human UX Metrics From AI Crawls
            </h3>
            <p className="text-[13.5px] leading-relaxed text-[#B4CAD1]">
              Routing automated User-Agents into PrismUV `/t/edge` keeps conversion funnels, Core Web Vitals, and Google AdSense RPM focused exclusively on verified human browsers while building a real-time ledger of which pages GPT, Claude, and Perplexity actually read.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 md:justify-end">
            <Link href="/guides/ai-crawler-robots-txt-cloudflare-guide" className="btn-secondary text-[13px]">
              Read WAF &amp; robots.txt Deep Guide -&gt;
            </Link>
            <Link href="/app/sites/new" className="btn-emerald text-[13px]">
              Monitor AI Crawlers Free -&gt;
            </Link>
          </div>
        </section>

        <PublicFaqSection heading="AI Crawler & robots.txt FAQ" faqs={BOTS_HUB_FAQS} />
      </PublicDarkShell>
    </>
  );
}
