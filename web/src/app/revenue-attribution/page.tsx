import type { Metadata } from 'next';
import { FlagshipDeepGuideSection } from '@/components/FlagshipDeepGuideSection';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { RevenueAttributionClient } from '@/components/RevenueAttributionClient';
import { buildImageObjectSchema, PRISMUV_SCREENSHOTS } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Stripe & Creem Net RPV Revenue Attribution Calculator',
  description:
    'Track Stripe and Creem net revenue per visitor (RPV) after refunds by traffic source and ChatGPT AI referrals using signed webhooks and 1 cookieless script.',
  alternates: {
    canonical: '/revenue-attribution',
  },
  openGraph: {
    url: `${base}/revenue-attribution`,
    type: 'article',
    title: 'Stripe & Creem Net Revenue Per Visitor Attribution · PrismUV',
    description:
      'Compare Google SEO vs ChatGPT AI Search refund-adjusted Net RPV and wire HMAC-signed /t/pay webhooks in 5 lines.',
  },
};

const RPV_FAQS: PublicFaqItem[] = [
  {
    qEn: 'How do you track Stripe and Creem net revenue per visitor by traffic source?',
    qZh: '如何按流量来源与 AI 搜索精准统计 Stripe 和 Creem 的单访客净营收（Net RPV）？',
    aEn: 'Pass the cookieless visitor ID returned by `window.prismuv?.vid?.()` into checkout `metadata.prism_vid`, then connect Stripe or Creem signed webhooks to `/t/pay/{site_id}/stripe` or `/t/pay/{site_id}/creem`. PrismUV links settled payments and later refunds back to the original clean human session.',
    aZh: '在创建 Creem 或 Stripe 结账页时把 `window.prismuv?.vid?.()` 写入 `metadata.prism_vid`，并将支付网关的签名 Webhook 指向 `/t/pay/{site_id}/creem|stripe`，系统自动回溯来源并扣除退款得出净 RPV。',
  },
  {
    qEn: 'Why is Net Revenue Per Visitor (RPV) better than conversion rate alone?',
    qZh: '为什么出海站和 SaaS 看 Net RPV 比单纯看转化率更准确？',
    aEn: 'Different acquisition channels exhibit vastly different refund rates, plan tiers, and bot contamination. Dividing post-refund net USD revenue strictly by Clean Human UV prevents spam bots and high-refund promos from masking which channel generates genuine profit.',
    aZh: '不同来源的客单价、退款率与机器人噪音天差地别；把扣完退款的净收入除以干净人类 UV，能第一时间分辨哪个流量入口真正在赚钱。',
  },
  {
    qEn: 'Does webhook revenue tracking still work when users run ad blockers or Brave shields?',
    qZh: '用户浏览器开了广告拦截或隐私盾，还会漏单吗？',
    aEn: 'Because payment settlement webhooks fire server-to-server directly from Stripe or Creem to PrismUV, paid ledger accuracy stays 100% immune to client-side checkout thank-you page blockers.',
    aZh: '账单实收由 Creem / Stripe 服务器直接签名回调 PrismUV，即使浏览器端拦截了成功页 JS 埋点，真实收入总额也不会丢失。',
  },
  {
    qEn: 'Does PrismUV automatically deduct Stripe and Creem refunds from RPV?',
    qZh: '如果买家后续发起退款，RPV 会自动回扣扣减吗？',
    aEn: 'Yes. Refund and chargeback webhook events automatically offset gross revenue on the attributed traffic source and landing tool path so Net RPV reflects collected cash.',
    aZh: '会的。收到退款回调事件后，系统会自动在对应渠道与页面路径上扣减净营收额。',
  },
  {
    qEn: 'Can I track revenue coming specifically from ChatGPT, Perplexity, or Claude citations?',
    qZh: '能否单独算出 ChatGPT、Perplexity 或 Claude 推荐进站的人带来了多少美元收入？',
    aEn: 'Yes. PrismUV separates human arrivals from chatgpt.com, perplexity.ai, and claude.ai inside AI referral breakdowns and pairs those sessions directly with signed payment outcomes.',
    aZh: '可以。PrismUV 会单独统计来自 chatgpt.com、perplexity.ai、claude.ai 的人类访客，并与回调订单金额对应算出 AI 引流的专属 Net RPV。',
  },
  {
    qEn: 'Does /t/pay revenue attribution require storing third-party tracking cookies?',
    qZh: '用 metadata.prism_vid 归因需要种植第三方跟踪 Cookie 并弹窗告知 GDPR 吗？',
    aEn: 'No. PrismUV operates cookieless with zero plaintext IP disk storage; `prism_vid` is a pseudonymous session/visitor identifier carried directly in checkout metadata.',
    aZh: '不需要。PrismUV 全程无 Cookie 运行且不存明文 IP，只在结账瞬间的订单 metadata 附带匿名化访客标识。',
  },
  {
    qEn: 'Can I inspect Stripe and Creem RPV directly inside Claude Code or Cursor?',
    qZh: '能在 Cursor 或 Claude Code 里通过 MCP 直接查 Net RPV 数据吗？',
    aEn: 'Yes. Call `get_revenue_summary` inside `prismuv-mcp@2.1.2` to pull verified USD net revenue and RPV alongside `get_pages_funnel` and `get_ai_visibility_report`.',
    aZh: '可以。挂载 `prismuv-mcp@2.1.2` 后直接调用 `get_revenue_summary`，就能让编程助手结合落地页表现分析不同渠道的净赚钱效率。',
  },
  {
    qEn: 'Is payment webhook RPV attribution included on self-hosted MIT and Cloud Free plans?',
    qZh: 'Creem / Stripe 营收归因需要单独高价买企业版才开放吗？',
    aEn: 'Signed revenue webhook endpoints work on Managed Cloud Free ($0, up to 3 sites) as well as Fleet Pro ($19/mo) and MIT open-source self-hosted deployments.',
    aZh: '不需要高价套餐：自部署 MIT 开源版与云端免费版（$0，3 个站点）均支持签名支付回调与净 RPV 归因计算。',
  },
];

export default function RevenueAttributionPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV Stripe & Creem Net RPV Attribution Calculator',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    url: `${base}/revenue-attribution`,
    description:
      'Interactive Net Revenue Per Visitor (RPV) calculator and webhook integration guide for Stripe and Creem payment attribution across AI Search and SEO traffic.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Stripe & Creem Net RPV Attribution', item: `${base}/revenue-attribution` },
    ],
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to track Stripe and Creem net revenue per visitor with PrismUV',
    step: [
      {
        '@type': 'HowToStep',
        name: 'Capture cookieless visitor ID at checkout',
        text: 'Read window.prismuv?.vid?.() on the browser and inject it as metadata.prism_vid when creating Stripe or Creem checkout sessions.',
      },
      {
        '@type': 'HowToStep',
        name: 'Connect signed payment & refund webhooks',
        text: 'Point Stripe or Creem webhooks to POST /t/pay/{site_id}/stripe or /t/pay/{site_id}/creem so refunds automatically offset gross revenue.',
      },
      {
        '@type': 'HowToStep',
        name: 'Compare Net RPV across SEO and ChatGPT channels',
        text: 'Divide post-refund USD revenue by Clean Human UV to compare channel profitability without bot inflation.',
      },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: RPV_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const shot = PRISMUV_SCREENSHOTS.find((s) => s.route === '/revenue-attribution');
  const schemas = [
    webAppSchema,
    breadcrumbSchema,
    howToSchema,
    faqSchema,
    ...(shot ? [buildImageObjectSchema(shot, base)] : []),
  ];

  return (
    <>
      <JsonLdScripts idPrefix="rpv-attr" schemas={schemas} />
      <RevenueAttributionClient
        faqs={RPV_FAQS}
        deepGuideSlot={<FlagshipDeepGuideSection slug="revenue-attribution" />}
      />
    </>
  );
}
