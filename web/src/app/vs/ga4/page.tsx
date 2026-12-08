import type { Metadata } from 'next';
import { FlagshipDeepGuideSection } from '@/components/FlagshipDeepGuideSection';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { VsGa4Client } from '@/components/VsGa4Client';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Google Analytics 4 (GA4) Alternative — PrismUV vs GA4',
  description:
    'Switch to a GDPR compliant web analytics & Google Analytics 4 (GA4) alternative in 3.9 KB gzip. Compare bot filtering, AdSense IVT, AI crawlers & RPV.',
  alternates: {
    canonical: '/vs/ga4',
  },
  openGraph: {
    url: `${base}/vs/ga4`,
    type: 'article',
    title: 'Google Analytics 4 (GA4) Alternative — PrismUV vs GA4',
    description:
      'Compare PrismUV v3.3 vs Google Analytics 4 across 3.9 KB script size, cookieless GDPR compliance, Fail-Open AdSense protection, AI crawlers, and verified RPV.',
  },
};

const VS_GA4_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Is PrismUV a GDPR compliant web analytics alternative that avoids cookie consent banners?',
    qZh: '使用 PrismUV 作为 GA4 替代方案，真的可以免挂 Cookie 弹窗并符合 GDPR 吗？',
    aEn: 'Yes. PrismUV runs cookieless by default and never writes plaintext visitor IP addresses to disk. Incoming IPs are hashed immediately with a daily rotating salt into SHA-256 digests (`ip_hash` and `/24`), allowing sites to measure clean human sessions without third-party tracking cookies.',
    aZh: '是的。PrismUV 默认采用零 Cookie 架构且绝不保存任何明文 IP，所有来访 IP 在入库前即按日轮转盐值计算单向 SHA-256 哈希，既满足匿名隐私规范，又无需弹出复杂的 Cookie 拦截横幅。',
  },
  {
    qEn: 'How much faster is PrismUV than Google Analytics 4 (gtag.js) for Core Web Vitals?',
    qZh: '相比几十 KB 的 Google Analytics 4 (gtag.js)，换用 PrismUV 对页面加载性能有多大改善？',
    aEn: 'The pre-configured `/s/{site_id}/prismuv.js` script weighs 3.9 KB gzip (~8.2 KB raw) and loads with `defer`, compared with ~90+ KB for gtag.js and Google Tag Manager containers. Removing extra third-party scripts helps improve LCP and INP Core Web Vitals while measuring real P75 Vitals directly.',
    aZh: 'PrismUV 预配置单文件仅 3.9 KB gzip（约 8.2 KB），异步延迟加载不阻塞首屏；而 GA4 的 gtag.js 与 GTM 容器常超过 90 KB 并伴随多轮外域请求，拆掉后对 LCP 与 INP 评分有立竿见影的改善。',
  },
  {
    qEn: 'Can I keep GA4 for Google Ads while using PrismUV for clean funnels and AdSense safety?',
    qZh: '如果我还投着 Google Ads 需要回传转化，可以同时跑 GA4 和 PrismUV 吗？',
    aEn: 'Yes. Many teams keep GA4 strictly on ad landing funnels tied to Google Ads ROAS bidding while running PrismUV site-wide (`window.prismuv`) to monitor clean human UV, 300ms Fail-Open AdSense protection, AI crawler hits, and Stripe/Creem net RPV.',
    aZh: '完全可以。两者命名空间完全隔离：你可以只在广告投放页保留 GA4 对接 Google Ads 出价，同时全站挂靠 PrismUV 过滤机房机器人、护航 AdSense、追踪 AI 爬虫与真实 RPV。',
  },
  {
    qEn: 'How does PrismUV catch automated bots that slip past Google Analytics 4?',
    qZh: 'PrismUV 如何揪出那些混进 Google Analytics 4 报表里的无头机器人？',
    aEn: 'GA4 relies on a private auto-exclusion list and drops or miscounts headless Chromium traffic that evaluates gtag.js. PrismUV applies 3-layer scoring — client globals (`webdriver`, canvas anomalies), behavioral interaction signals, and datacenter ASN classification — separating Clean Humans from AI Crawlers, Suspects, and Bots.',
    aZh: '很多无头爬虫会照常执行 gtag.js 并触发跳出统计，混入 GA4 活跃用户。PrismUV 通过 WebDriver 指纹、交互启发式与机房 ASN 网段三层实时算分，把可疑和确认机房脚本拆开展示并支持广告前拦截。',
  },
  {
    qEn: 'Can I self-host PrismUV instead of sending analytics data to Google Cloud?',
    qZh: '是否支持像私有软件一样把统计数据留在自己服务器，不交给 Google 云端？',
    aEn: 'Yes. Deploy the open-core FastAPI, Next.js, and PostgreSQL 17 Docker stack on your own VPS with unlimited sites and zero per-event charges, or start on PrismUV Cloud Free ($0) and upgrade to Fleet Pro ($19/mo) when you want managed DataForSEO/AIO checks.',
    aZh: '支持。你可以直接通过 Docker Compose 把后端、前端与 PostgreSQL 17 部署在自己服务器上，不限站点不按量收费；不想运维也可以先用免费云端版，有需求时再升级 $19/月 Pro 档。',
  },
  {
    qEn: 'How does PrismUV replace GA4 purchase events for Stripe and Creem SaaS products?',
    qZh: '替换 GA4 后，SaaS 和工具站的支付收入（Stripe / Creem）如何精准统计？',
    aEn: 'Instead of fragile thank-you page JS tags, attach window.prismuv?.vid?.() as metadata.prism_vid and send signed webhooks to /t/pay/{site_id}/creem or /t/pay/{site_id}/stripe so refunds are subtracted automatically from Net RPV.',
    aZh: '通过后台传参 `metadata.prism_vid` 并接通签名 Webhook 回调（`/t/pay/{site_id}/creem|stripe`），不受广告拦截插件干扰且自动扣减退款。',
  },
  {
    qEn: 'Does PrismUV expose GSC queries, GEO audits, and Core Web Vitals out of the box?',
    qZh: '换用 PrismUV 后还能在一个面板里看到 Search Console 查询和 Core Web Vitals 吗？',
    aEn: 'Yes. The 3.9 KB script records real visitor P75 LCP/INP/CLS automatically alongside release crashes, while native Search Console sync and 50-page Sitemap GEO audits highlight optimization wins directly.',
    aZh: '可以，3.9 KB 单文件自动上报 P75 LCP/INP/CLS 与 JS 崩溃，同时控制台原生融合 GSC 点击展示词和 Sitemap GEO 诊断。',
  },
  {
    qEn: 'How fast can developers verify installation integrity after swapping out gtag.js?',
    qZh: '替换掉 GA4 后如何立刻确认新脚本已正常生效而非假空桩？',
    aEn: 'Call Verify Install inside the PrismUV dashboard (or run_self_test via MCP) to inspect your live URL HTML, check non-fail-open execution, and observe events inside 30m Realtime within seconds.',
    aZh: '点击后台 Verify Install（或在 MCP 调 `run_self_test`）即可瞬间验证线上源码标签并确认并非 `fail_open` 空桩。',
  },
];

export default function VsGa4Page() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Google Analytics 4 (GA4) Alternative — PrismUV vs GA4',
    url: `${base}/vs/ga4`,
    description:
      'Privacy-first, GDPR compliant Google Analytics 4 (GA4) alternative in 3.9 KB gzip comparing bot filtering, AdSense IVT, AI crawlers, and Stripe/Creem RPV.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Google Analytics 4 Alternative', item: `${base}/vs/ga4` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: VS_GA4_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts idPrefix="vs-ga4" schemas={[webPageSchema, breadcrumbSchema, faqSchema]} />
      <VsGa4Client
        faqs={VS_GA4_FAQS}
        deepGuideSlot={<FlagshipDeepGuideSection slug="vs-ga4" />}
      />
    </>
  );
}
