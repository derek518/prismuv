import type { Metadata } from 'next';
import { AeoGuideClient } from '@/components/AeoGuideClient';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Answer Engine Optimization Tool & AI Citation Tracker',
  description:
    'Answer engine optimization tool, AI citation tracker & ChatGPT rank tracker: learn how to rank in AI Overviews with robots.txt, llms.txt & verified RPV.',
  alternates: {
    canonical: '/answer-engine-optimization',
  },
  openGraph: {
    url: `${base}/answer-engine-optimization`,
    type: 'article',
    title: 'Answer Engine Optimization Tool & AI Citation Tracker · PrismUV',
    description:
      'Learn how to rank in AI Overviews and win ChatGPT Web citations with live OAI-SearchBot crawler tracking, Sitemap GEO audits & RPV.',
  },
};

const AEO_FAQS: PublicFaqItem[] = [
  {
    qEn: 'What makes an answer engine optimization tool different from traditional SEO tools?',
    qZh: '答案引擎优化工具（AEO）和传统蓝链 SEO 工具有什么本质差异？',
    aEn: 'Traditional SEO tools focus on backlinks and blue-link SERP positions. An answer engine optimization tool verifies whether OAI-SearchBot and ClaudeBot can access your SSR HTML, checks /llms.txt and FAQPage JSON-LD readiness, probes live Google AI Overviews and ChatGPT Web answers for brand citations, and connects AI referral visits to Creem/Stripe net USD revenue.',
    aZh: '传统 SEO 工具主要围绕外链与十条蓝链排名；而 AEO 工具会核查 OAI-SearchBot / ClaudeBot 爬虫抓取实况、/llms.txt 与 SSR 结构化引用密度，并在 Google AI Overviews 与 ChatGPT 联网问答中追踪实际品牌提及与收入转化。',
  },
  {
    qEn: 'How to rank in AI Overviews and ChatGPT Web Search without keyword stuffing?',
    qZh: '不靠堆砌关键词，怎样更容易进入 Google AI Overviews 与 ChatGPT 引用？',
    aEn: 'Ensure search retrieval crawlers are allowed in /robots.txt, expose clean Markdown specs at /llms.txt and /llms-full.txt, publish answer-first definitions and same-criteria comparison tables in raw SSR HTML (>= 150 words without JavaScript), and build authoritative external citations on npm, GitHub, and developer directories.',
    aZh: '确保 /robots.txt 放行检索爬虫并提供清晰的 /llms.txt、/llms-full.txt 索引，在首屏直出 HTML 中提供结论先行的定量对照表与 Schema，并同步建设 npm、GitHub 与行业高权重第三方外链。',
  },
  {
    qEn: 'How does the ChatGPT rank tracker avoid burning monthly query budget?',
    qZh: 'ChatGPT 与 Google AIO 引用追踪如何控制每月的第三方 API 成本？',
    aEn: 'PrismUV caches prompt-engine snapshots with a 24-hour smart dedupe window so repeated manual checks return fresh database snapshots at zero marginal cost unless force_refresh is explicitly enabled. Monthly allowances span 5 Google AIO checks/mo on Cloud Free up to 800 Google AIO + 150 ChatGPT Web checks/mo on Enterprise.',
    aZh: 'PrismUV 内置同词同引擎 24 小时防重缓存，重复刷新直接返回库内最新快照不消耗 API 额度；同时按免费版、Pro ($19/月) 与 Enterprise ($79/月) 分级配额与每日成本熔断保护。',
  },
  {
    qEn: 'Can AI coding agents run AEO audits and fix content gaps automatically via MCP?',
    qZh: 'Cursor 或 Claude Code 可以通过 MCP 自动跑 AEO 体检并修复缺口吗？',
    aEn: 'Yes. Configure `npx -y prismuv-mcp` with a scoped workspace token to run `run_sitemap_geo_audit`, `run_ai_citation_check`, `get_ai_visibility_report`, and `generate_growth_plan` straight from your coding assistant.',
    aZh: '可以。在编辑器配置零安装的 `npx -y prismuv-mcp`，即可直接让 Agent 调用全站 Sitemap 体检、AI 引用监测与 Growth Copilot 整改工单。',
  },
  {
    qEn: 'Where do I start testing my URL right now without creating an account?',
    qZh: '不登录注册可以先免费体验哪一步？',
    aEn: 'Run a live single-page check at /geo-audit, generate /llms.txt across your sitemap at /llms-txt-generator, or inspect 12 AI crawler rules at /robots-txt-ai-checker with zero signup required.',
    aZh: '免登录即可先到 `/geo-audit` 测单页 GEO 得分、到 `/llms-txt-generator` 一键生成全站 `llms.txt`，或到 `/robots-txt-ai-checker` 核查 12 类 AI 爬虫放行情况。',
  },
];

export default function AnswerEngineOptimizationPage() {
  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Answer Engine Optimization Tool & AI Citation Tracker · PrismUV',
    url: `${base}/answer-engine-optimization`,
    description:
      'Answer engine optimization tool, AI citation tracker & ChatGPT rank tracker built to measure how to rank in AI Overviews with OAI-SearchBot telemetry & verified RPV.',
  };

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PrismUV Answer Engine Optimization Tool & AI Citation Tracker',
    applicationCategory: 'SEOApplication',
    operatingSystem: 'Web, Linux, Docker',
    url: `${base}/answer-engine-optimization`,
    description:
      'Answer engine optimization tool combining AI citation tracker, ChatGPT rank tracker, edge OAI-SearchBot monitoring, Sitemap GEO audits & Creem/Stripe RPV.',
    offers: [
      { '@type': 'Offer', name: 'Cloud Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Fleet Pro Studio', price: '19', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'AutoSite Network', price: '79', priceCurrency: 'USD' },
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Answer Engine Optimization', item: `${base}/answer-engine-optimization` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: AEO_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([webPageSchema, softwareSchema, breadcrumbSchema, faqSchema]).replace(/</g, '\\u003c'),
        }}
      />
      <AeoGuideClient faqs={AEO_FAQS} />
    </>
  );
}
