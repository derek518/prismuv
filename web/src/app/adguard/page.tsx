import type { Metadata } from 'next';
import { AdGuardLandingClient } from '@/components/AdGuardLandingClient';
import { FlagshipDeepGuideSection } from '@/components/FlagshipDeepGuideSection';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'AdSense Invalid Traffic Shield & Website Bot Detection',
  description:
    'Protect Google AdSense from invalid traffic and datacenter bots with 3-layer website bot detection and 300ms Fail-Open pre-bid gating. Shadow mode included.',
  alternates: {
    canonical: '/adguard',
  },
  openGraph: {
    url: `${base}/adguard`,
    type: 'article',
    title: 'AdSense IVT Shield & Website Bot Detection (300ms) · PrismUV',
    description:
      'Block headless WebDriver and datacenter ASNs before AdSense units load without losing legitimate human RPM.',
  },
};

const ADGUARD_FAQS: PublicFaqItem[] = [
  {
    qEn: 'How does 300ms Fail-Open prevent AdGuard from hurting legitimate AdSense revenue?',
    qZh: '300ms Fail-Open 机制为什么能保证不会误伤正常人类用户的 AdSense 收入？',
    aEn: 'Before initializing AdSense units, `/s/{site_id}/prismuv.js` calls `/t/v` with a strict 300ms timeout. If a visitor passes as human OR if the network takes longer than 300ms, the SDK resolves with `allow_ads: true` immediately so real human ad impressions are never delayed or dropped.',
    aZh: '在广告单元渲染前，脚本请求 `/t/v` 严格限制在 300ms 内完成：真实人类用户或任何因跨国网络慢于 300ms 的请求都会直接 Fail-Open 放行，确保真实人类的广告曝光与收入绝对不受影响。',
  },
  {
    qEn: 'Does PrismUV AdGuard comply with Google AdSense traffic quality policies?',
    qZh: '使用 PrismUV AdGuard 是否符合 Google AdSense 政策规范？',
    aEn: 'AdGuard operates purely as a pre-bid advisory invalid-traffic gate detecting headless browsers, WebDriver globals, honeypot triggers, and datacenter ASNs. Publishers retain full responsibility for ad placement and Google AdSense program policy compliance.',
    aZh: 'AdGuard 属于站点自己的无效流量辅助防御层（在加载广告前屏蔽已知机房或无头脚本），不会修改 Google AdSense 广告代码或篡改展示；网站方仍需遵守 AdSense 官方排布与内容规范。',
  },
  {
    qEn: 'What does Shadow Mode do compared to Balanced or Strict?',
    qZh: 'Shadow 观察模式和 Balanced / Strict 正式拦截模式有什么区别？',
    aEn: 'In Shadow mode, PrismUV evaluates every session through all 3 IVT scoring layers and separates clean humans vs bots in your analytics charts while letting 100% of ad units render. Balanced (`score >= 60`) and Strict (`score >= 45`) actively return `allow_ads: false` to confirmed bots.',
    aZh: 'Shadow 模式下系统同样计算三层风险分，并在报表中拆出干净人类 UV 与机器人数据，但 `allow_ads` 保持放行以便观察零误伤率；切到 Balanced（>=60 分）或 Strict（>=45 分）后才会主动对高危机器人返回阻断指令。',
  },
  {
    qEn: 'Will AI crawlers like OAI-SearchBot or ClaudeBot trigger AdSense invalid traffic warnings?',
    qZh: '放行 OAI-SearchBot 和 ClaudeBot 来抓网页用于 GEO，会不会触发广告无效流量风险？',
    aEn: 'PrismUV separates verified AI crawlers from generic scrapers: AI search crawlers mostly fetch SSR HTML/Markdown without rendering client ad units, while any headless Chromium instance spoofing AI or human sessions gets gated before AdSense initializes.',
    aZh: 'PrismUV 会把合法的边缘 AI 爬虫与无头浏览器伪装访问分开归类。纯抓取 HTML 的 AI 爬虫本身不执行广告 JS，而携带自动化特征的无头浏览器在进入广告流程前就会被三层风控识别拦截。',
  },
  {
    qEn: 'How much traffic is free to monitor and protect with AdGuard?',
    qZh: '免费版是否就能用上 AdGuard 三层风控与广告前防护？',
    aEn: 'Yes. Cloud Free ($0) includes 3 sites, 100,000 events/month, Shadow counterfactual simulations, and Loose/Balanced/Strict AdGuard modes. Self-hosted Docker + PostgreSQL 17 deployments support unlimited sites and events with zero per-hit charges.',
    aZh: '可以。云端免费版（$0）即支持 3 个站点与每月 10 万次事件的全套 AdGuard 模拟和防护功能；Docker 私有化自部署完全不限站点与事件数。',
  },
  {
    qEn: 'Does AdGuard interfere with Google Ads conversion tags or affiliate cookies?',
    qZh: '打开 AdGuard 会影响网站本身的 Google Ads 转化或联盟链接吗？',
    aEn: 'No. AdGuard only populates window.__prismVerdict and optionally gates ad unit initialization when allow_ads is false. Affiliate links and legitimate human human sessions behave normally.',
    aZh: '不会。AdGuard 仅计算风险裁决字段 `window.__prismVerdict` 并在明确为恶意自动化时建议暂缓渲染广告位，完全不干扰正常链接与转化统计。',
  },
  {
    qEn: 'Can I audit AdGuard counterfactual false positives using MCP?',
    qZh: '能在 Cursor 或 Claude Code 里直接用 MCP 模拟 AdGuard 档位误杀率吗？',
    aEn: 'Yes. Call get_adguard_simulation via prismuv-mcp@2.1.2 to compare blocked IVT % vs estimated human false positives across Loose, Balanced, and Strict thresholds over trailing 7d or 30d windows.',
    aZh: '可以。接入 `prismuv-mcp@2.1.2` 后直接调用 `get_adguard_simulation`，就能实时测算 Loose、Balanced、Strict 三档下的预估拦截率与真人误杀率。',
  },
  {
    qEn: 'How can I verify that AdGuard latency actually stays below 300ms?',
    qZh: '上线后如何亲眼验证 /t/v 接口与 Fail-Open 确实在 300ms 内完成？',
    aEn: 'Open DevTools Network filtered to Fetch/XHR or print window.__prismVerdict in console immediately after DOMContentLoaded to check live response timing and resolved verdict flags.',
    aZh: '在 Chrome DevTools Network 过滤 Fetch 查看 `/t/v` 耗时，或直接打印 `window.__prismVerdict` 即可确认返回状态与延迟。',
  },
];

export default function AdGuardPage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'AdSense IVT Shield & Website Bot Detection (300ms) · PrismUV',
    url: `${base}/adguard`,
    description:
      'Protect Google AdSense from invalid traffic and datacenter bots with 3-layer website bot detection and 300ms Fail-Open pre-bid gating.',
  };

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV Fail-Open AdGuard Shield',
    applicationCategory: 'SecurityApplication',
    operatingSystem: 'Web, Linux, Docker',
    url: `${base}/adguard`,
    offers: [
      { '@type': 'Offer', name: 'Cloud Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Fleet Pro Studio', price: '19', priceCurrency: 'USD' },
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'AdGuard IVT Shield', item: `${base}/adguard` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: ADGUARD_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <JsonLdScripts
        idPrefix="adguard"
        schemas={[webPageSchema, softwareSchema, breadcrumbSchema, faqSchema]}
      />
      <AdGuardLandingClient
        faqs={ADGUARD_FAQS}
        deepGuideSlot={<FlagshipDeepGuideSection slug="adguard" />}
      />
    </>
  );
}
