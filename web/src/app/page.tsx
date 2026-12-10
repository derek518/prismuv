import type { Metadata } from 'next';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { LandingClient, type FaqItem } from '@/components/LandingClient';
import { PRISMUV_SCREENSHOTS, buildImageObjectSchema } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'PrismUV: Pure Human Web Analytics & AI Crawler GEO Radar',
  description:
    'PrismUV delivers real time web analytics & AI search analytics in 1 line (<4KB). Separate humans, AI crawlers & bots with AdGuard IVT, GEO & 36 MCP tools.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    url: `${base}/`,
    type: 'website',
    title: 'PrismUV: Pure Human Web Analytics & AI Crawler GEO Radar',
    description:
      'Deploy privacy-first web analytics & AI crawler analytics in 1 line (/s/YOUR_SITE/prismuv.js). Plausible alternative with Fail-Open AdGuard & Growth Copilot.',
  },
};

const FAQ_ITEMS: FaqItem[] = [
  {
    qEn: 'How simple is the installation? Do I only need a single JS file?',
    qZh: '接入是否足够简单？真的只需要引入一个 JS 文件吗？',
    aEn: 'Yes. Every registered site exposes a pre-configured `/s/{site_id}/prismuv.js` bundle (under 4KB gzip, with legacy `/p/{site_id}.js` compatibility). Paste `<script defer src="https://YOUR_HOST/s/SITE_ID/prismuv.js"></script>` into your `<head>` or root layout with zero extra config attributes required.',
    aZh: '是的。每个注册站点会自动生成预配置好站点 ID、上报路径与防护策略的单文件脚本 `/s/{site_id}/prismuv.js`（gzip 不足 4KB），只需把 `<script defer src=".../s/站点ID/prismuv.js"></script>` 放入网页即可自动开始采集。',
  },
  {
    qEn: 'How does Fail-Open AdGuard protect Google AdSense accounts?',
    qZh: 'Fail-Open AdGuard 如何在不误伤收益的前提下保护 Google AdSense 账号？',
    aEn: 'Before AdSense units render, `/s/{site_id}/prismuv.js` checks `/t/v` within a strict 300ms timeout. Confirmed bots in Loose/Balanced/Strict modes are gated from loading ads, while real humans or any network timeout fall back open so legitimate revenue is never dropped.',
    aZh: '在广告代码渲染前，SDK 会以 300ms 严格超时请求判定接口。Shadow 模式仅观察不拦截；切换到 Balanced 或 Strict 后仅屏蔽高危机器脚本，若发生任何网络超时会强制 Fail-Open 放行人类展示。',
  },
  {
    qEn: 'Does PrismUV measure GEO visibility for ChatGPT, Google AI Overview, Perplexity, and Claude?',
    qZh: 'PrismUV 如何监测 Google AI Overview、ChatGPT 与 Claude 等大模型 GEO 表现？',
    aEn: 'PrismUV logs edge crawls from OAI-SearchBot, GPTBot, ClaudeBot, and PerplexityBot via `/t/edge`, runs site-wide `/sitemap.xml` GEO batch audits with `llms-full.txt` generation, and tracks brand citations in Google AI Overviews and ChatGPT Web Search with 24-hour smart dedupe caching alongside downstream human conversions.',
    aZh: 'PrismUV 通过 `/t/edge` 捕捉各大 AI 爬虫抓取轨迹，支持全站 `/sitemap.xml` 批量 GEO 体检与 `llms-full.txt` 一键生成，并实时探测 Google AI Overview 与 ChatGPT 联网搜索的品牌提及和引用排名（内置 24 小时同词防重复缓存），同时将 ChatGPT/Perplexity 引来的真实访客直接关联收入归因。',
  },
  {
    qEn: 'Can AI coding assistants like Claude Code, Cursor, or Codex integrate and query PrismUV automatically?',
    qZh: 'Claude Code、Cursor 或 Codex 等 AI 编程工具能自动完成集成与查数吗？',
    aEn: 'Yes. Point your coding agent to `/llms.txt` or `/docs/prismuv-skill.md`, or attach `prismuv-mcp` to unlock 36 live query and diagnostic tools including `get_realtime`, `get_funnel_report`, `run_sitemap_geo_audit`, `get_ai_visibility_report`, `generate_growth_plan`, `get_revenue_summary`, and `get_geo_trend`.',
    aZh: '可以。把 `/llms.txt` 或 `/docs/prismuv-skill.md` 发给 AI 助手即可自动在项目中加好单行 JS 与埋点；挂载 `prismuv-mcp` 还能解锁 36 个实时查询、全站 Sitemap 体检、AI 引用监测、真实付费 RPV 与 Growth Copilot 优化资产生成工具。',
  },
  {
    qEn: 'Does PrismUV store cookies or plaintext visitor IP addresses?',
    qZh: '是否遵守隐私规范？会不会明文存储访客 IP？',
    aEn: 'PrismUV never persists plaintext IP addresses. Raw IPs are hashed immediately into daily rotating SHA-256 digests (`ip_hash` and `/24` prefix hash) before PostgreSQL insertion, and cookieless mode is built in.',
    aZh: '系统绝不保存任何明文访客 IP。入库前会按每日盐值实时计算单向 SHA-256 哈希用于去重与防刷，且支持零 Cookie 采集模式。',
  },
  {
    qEn: 'How are AI citation quotas and custom conversion funnels priced across tiers?',
    qZh: '付费档位的 AI 引用监测配额、转化漏斗和自部署版本怎么收费？',
    aEn: 'Self-hosted deployments on your own PostgreSQL cluster pay zero per-event fees. Cloud workspaces include Free (3 sites, 5 Google AI Overview checks/mo), Pro ($19/mo: 25 sites, 150 Google AIO + 30 ChatGPT Web checks/mo), and Enterprise ($79/mo: 200 sites, 800 AIO + 150 ChatGPT checks/mo) via Creem or Stripe, all with funnels, RPV revenue attribution, webhooks, and 36 MCP tools.',
    aZh: '私有自部署运行在你自己的 PostgreSQL 集群上无任何按事件收费。云端工作区提供 Free（3 站、每月 5 次 Google AIO 探测）、Pro（$19/月：25 站、每月 150 次 Google AIO + 30 次 ChatGPT 联网引用）与 Enterprise（$79/月：200 站、每月 800 次 AIO + 150 次 ChatGPT），均内置漏斗、Creem/Stripe 真实 RPV、Webhook 告警与 36 项 MCP 工具。',
  },
  {
    qEn: 'What does an AI crawler do, and is ChatGPT a web crawler?',
    qZh: 'AI 爬虫具体做什么？ChatGPT 属于网络爬虫吗？',
    aEn: 'AI crawlers fetch and index public pages so large language models can summarize answers and cite sources. OpenAI operates specialized bots including GPTBot (training) and OAI-SearchBot / ChatGPT-User (live ChatGPT web search citations), alongside ClaudeBot and PerplexityBot. PrismUV AI crawler analytics tracks each crawler hit via first-party edge logs, audits robots.txt permissions, and connects AI search visits directly to verified revenue.',
    aZh: 'AI 爬虫负责抓取并索引公开网页，供大模型回答问题与引用来源。OpenAI 实际上使用多种爬虫，例如 GPTBot（训练）和 OAI-SearchBot / ChatGPT-User（ChatGPT 实时联网搜索与回答引用），此外还有 ClaudeBot、PerplexityBot。PrismUV AI crawler analytics 通过边缘采集实时统计每类爬虫抓取轨迹，审计 robots.txt，并将 AI 搜索带来的真实用户直接关联收入。',
  },
  {
    qEn: 'How does PrismUV compare as a Plausible or Google Analytics alternative?',
    qZh: '作为 Plausible 或 Google Analytics 的替代方案，PrismUV 有哪些差异？',
    aEn: 'Unlike Plausible, Umami, or GA4, which lack invalid-traffic ad shielding, AI crawler edge telemetry, and Creem/Stripe revenue attribution, PrismUV is a privacy-first web analytics platform that adds a 3-layer IVT score, Fail-Open AdGuard for Google AdSense protection, Sitemap GEO audits, AI answer citation tracking, and 36 MCP tools starting free for self-hosting or $19/mo on cloud.',
    aZh: '相比缺乏广告防刷、AI 爬虫雷达与支付归因的 Plausible、Umami 或 GA4，PrismUV 作为面向独立站与 SaaS 的新一代统计平台，原生内置三层 IVT 评分、300ms Fail-Open AdSense 护航、全站 GEO 体检、AI 回答引用监控与 36 项 MCP 工具，可免费开源自部署或 $19/月使用云端版。',
  },
];

export default function HomePage() {
  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Linux, Docker, Web',
    url: `${base}/`,
    description:
      'Privacy-first web analytics and Plausible alternative featuring AI crawler analytics, 3-layer invalid-traffic (IVT) shield, Fail-Open AdGuard, Creem/Stripe RPV attribution, Sitemap GEO, AI Citation radar, Growth Copilot, and 36-tool MCP server deployable with a 1-line JS tag.',
    offers: [
      { '@type': 'Offer', name: 'Self-Hosted Core', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Fleet Pro Studio', price: '19', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'AutoSite Network', price: '79', priceCurrency: 'USD' },
    ],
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
    ],
  };

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'PrismUV',
    url: `${base}/`,
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.aEn,
      },
    })),
  };

  const imageSchemas = PRISMUV_SCREENSHOTS.map((shot) => buildImageObjectSchema(shot, base));

  return (
    <>
      <JsonLdScripts
        idPrefix="home"
        schemas={[softwareSchema, orgSchema, websiteSchema, faqSchema, ...imageSchemas]}
      />
      <LandingClient faqItems={FAQ_ITEMS} />
    </>
  );
}
