import type { Metadata } from 'next';
import { LandingClient, type FaqItem } from '@/components/LandingClient';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'PrismUV — Pure Human Analytics, AdGuard Shield & GEO Radar',
  description:
    'Separate real humans, AI crawlers, and bots with 1 line of JS (<4KB). Fail-Open AdGuard, Creem/Stripe RPV, Sitemap GEO, and 36 MCP tools.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    url: `${base}/`,
    type: 'website',
    title: 'PrismUV — Optical Web Analytics, IVT Shield & GEO Search Radar',
    description:
      'Deploy with 1 line (/s/YOUR_SITE/prismuv.js), strip automated noise from funnels, protect AdSense Fail-Open, and run Growth Copilot.',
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
    qEn: 'Does PrismUV measure GEO visibility for ChatGPT, Perplexity, and Claude?',
    qZh: 'PrismUV 如何监测 ChatGPT、Perplexity 和 Claude 等大模型 SEO/GEO 表现？',
    aEn: 'PrismUV logs edge bot fetches from OAI-SearchBot, GPTBot, ClaudeBot, and PerplexityBot via `/t/edge`, and simultaneously attributes downstream human clicks from chatgpt.com, perplexity.ai, and claude.ai directly to goal conversions.',
    aZh: '通过边缘节点采集 `/t/edge` 捕捉 OAI-SearchBot、GPTBot、ClaudeBot 与 PerplexityBot 抓取轨迹，并将站内来自 chatgpt.com、perplexity.ai、claude.ai 的真实访客直接关联转化结果。',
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
    qEn: 'Are custom conversion funnels and webhook alerts included in self-hosted deployments?',
    qZh: '私有自部署版本是否包含自定义转化漏斗、收入归因与 Webhook 告警？',
    aEn: 'All features — including 3-layer IVT scoring, multi-step funnels, Creem/Stripe RPV attribution, Sitemap Batch GEO, AI Overview citation tracking, Growth Copilot, webhooks, CSV export, and 36 MCP tools — are included out of the box with zero per-event fees.',
    aZh: '全部包含。无论三层反爬、多步转化漏斗、Creem/Stripe 真实支付 RPV 归因、全站 Sitemap GEO 体检、AI Overview 引用监测、Growth Copilot 工单、Discord/Slack/飞书告警、CSV 导出还是 36 个 MCP 工具均开箱即用，无任何按事件收费限制。',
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
      'Optical web analytics, 3-layer invalid-traffic (IVT) shield, Fail-Open AdGuard, Creem/Stripe RPV attribution, Sitemap GEO, AI Citation radar, Growth Copilot, and 36-tool MCP server deployable with a 1-line JS tag.',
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

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([softwareSchema, orgSchema, faqSchema]).replace(/</g, '\\u003c'),
        }}
      />
      <LandingClient faqItems={FAQ_ITEMS} />
    </>
  );
}
