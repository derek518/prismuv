import type { Metadata } from 'next';
import { VsPlausibleClient, type VsFaqItem } from '@/components/VsPlausibleClient';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Plausible Alternative: PrismUV vs Plausible, Umami & GA4',
  description:
    'Looking for a Plausible Analytics alternative? Compare PrismUV vs Plausible, Umami & GA4 across bot filtering, AdSense IVT, AI crawlers, RPV & MCP.',
  alternates: {
    canonical: '/vs/plausible',
  },
  openGraph: {
    url: `${base}/vs/plausible`,
    type: 'article',
    title: 'Plausible Analytics Alternative: PrismUV vs Plausible, Umami & GA4',
    description:
      'Compare script size, IVT AdGuard defense, AI crawler edge logging, Google AI Overview citations, Creem/Stripe RPV, and 36 MCP tools.',
  },
};

const VS_FAQS: VsFaqItem[] = [
  {
    qEn: 'Can PrismUV run alongside Plausible, Umami, or Google Analytics during migration?',
    qZh: '迁移测试期间，PrismUV 可以和 Plausible、Umami 或 GA4 同时运行吗？',
    aEn: 'Yes. Dropping `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>` uses its own `window.pvuv` namespace and never conflicts with Plausible, Umami, or `gtag`. Teams commonly run both in parallel for 3–7 days to audit how much automated bot noise inflated legacy numbers before switching cleanly.',
    aZh: '可以。`/s/{site_id}/prismuv.js` 使用独立的 `window.pvuv` 命名空间，不会与 Plausible、Umami 或 GA4 冲突。你可以并行挂靠 3–7 天，对比去噪前后的数据差异后再安全下线旧统计。',
  },
  {
    qEn: 'Why does PrismUV measure bot filtering and AdGuard while Plausible and Umami do not?',
    qZh: '为什么 Plausible 和 Umami 没有 AdSense 防护与三层机器人隔离？',
    aEn: 'Plausible and Umami focus on lightweight privacy reporting after hits arrive. Content sites and online utilities monetized with Google AdSense also need pre-bid invalid-traffic gating (`/t/v` within 300ms Fail-Open timeout) plus datacenter ASN and WebDriver scoring so automated click surges never distort funnels or jeopardize ad accounts.',
    aZh: 'Plausible 和 Umami 聚焦事后页面浏览聚合报表。但工具站和内容站如果依赖 Google AdSense 变现，还需要在广告加载前毫秒级识别 WebDriver、无交互机房 ASN 流量并支持 300ms Fail-Open 放行，既隔离报表噪音又保护广告账户。',
  },
  {
    qEn: 'How does Creem and Stripe revenue attribution differ from manual Plausible revenue goals?',
    qZh: 'PrismUV 的 Creem / Stripe 真实营收归因与传统手工事件金额有什么不同？',
    aEn: 'Manual frontend purchase events fire inside the browser, where ad blockers drop signals and refunds/chargebacks are never subtracted. PrismUV pairs `window.pvuv?.vid?.()` with HMAC-signed Creem and Stripe server webhooks (`/t/pay/{site_id}/creem|stripe`) to compute verified net USD Revenue Per Visitor (RPV) down to search keywords and ChatGPT referrals.',
    aZh: '纯前端付费埋点容易被拦截且无法自动同步退款。PrismUV 通过 `window.pvuv?.vid?.()` 与后台签名 Webhook 回调（`/t/pay/{site_id}/creem|stripe`）核对账单，自动扣除退款后再除以干净人类 UV，得出真实的渠道与 AI 引流净 RPV。',
  },
  {
    qEn: 'Does PrismUV support self-hosting with zero per-event limits like Umami or Plausible CE?',
    qZh: 'PrismUV 是否支持像 Umami 或 Plausible CE 那样零按量费用的自部署？',
    aEn: 'Yes. Deploy the full FastAPI + Next.js + PostgreSQL 17 stack with Docker Compose on your own server with unlimited sites and zero per-event charges, or start on PrismUV Cloud Free ($0) and upgrade to Fleet Pro Studio ($19/mo) via Creem/Alipay or Stripe.',
    aZh: '支持。你可以直接用 Docker Compose + PostgreSQL 17 免费部署完整版本在自己服务器上，不限站点和事件数；也可以直接使用云端免费版（$0），或通过支付宝（Creem）/ Stripe 开通 $19/月 Pro 档。',
  },
];

export default function VsPlausiblePage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Plausible Analytics Alternative: PrismUV vs Plausible, Umami & GA4',
    url: `${base}/vs/plausible`,
    description:
      'Plausible alternative benchmark comparing PrismUV v3.3, Plausible Analytics, Umami, and Google Analytics 4.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'PrismUV vs Plausible, Umami & GA4', item: `${base}/vs/plausible` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: VS_FAQS.map((item) => ({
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
          __html: JSON.stringify([webPageSchema, breadcrumbSchema, faqSchema]).replace(/</g, '\\u003c'),
        }}
      />
      <VsPlausibleClient faqs={VS_FAQS} />
    </>
  );
}
