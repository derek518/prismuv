import type { Metadata } from 'next';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { LlmsTxtGeneratorClient } from '@/components/LlmsTxtGeneratorClient';
import { PublicToolDeepGuide } from '@/components/PublicToolDeepGuide';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { PRISMUV_SCREENSHOTS, buildImageObjectSchema } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free llms.txt Generator, Validator & Checker',
  description:
    'Free llms.txt generator, validator & checker: audit existing /llms.txt files (HTTP 200, MIME, <=8 KB) or build clean llms.txt & llms-full.txt from sitemap.xml.',
  alternates: {
    canonical: '/llms-txt-generator',
  },
  openGraph: {
    url: `${base}/llms-txt-generator`,
    type: 'website',
    title: 'Free llms.txt Generator, Validator & Checker · PrismUV',
    description:
      'Scan your sitemap.xml and generate standards-compliant /llms.txt and /llms-full.txt files ready for ChatGPT, Claude, and Perplexity.',
  },
};

const LLMS_FAQS: PublicFaqItem[] = [
  {
    qEn: 'How does this llms.txt generator work from a domain URL?',
    qZh: '这个全站 llms.txt 生成器是如何工作的？',
    aEn: 'It fetches your domain homepage, probes existing /llms.txt availability, discovers HTML URLs inside /sitemap.xml (up to 15–20 key pages), extracts each page title, meta description, and H1 heading without JS execution, and compiles both `/llms.txt` and `/llms-full.txt`.',
    aZh: '工具会抓取目标首页、检查是否已部署 `/llms.txt`，读取 `/sitemap.xml` 中的核心页面列表（单次最多提取 15–20 页的 Title、H1 与摘要），自动汇编出标准版 `llms.txt` 与详尽版 `llms-full.txt`。',
  },
  {
    qEn: 'Where should I host llms.txt and llms-full.txt on Next.js, Cloudflare Workers, or Nginx?',
    qZh: '生成的 llms.txt 文件应该放在网站哪个位置？',
    aEn: 'Place `llms.txt` and `llms-full.txt` at your domain root so they resolve directly at `https://yourdomain.com/llms.txt` and `https://yourdomain.com/llms-full.txt` with HTTP 200 and `text/plain; charset=utf-8`. In Next.js App Router, simply save them inside `public/llms.txt` and verify they are allowed in `/robots.txt`.',
    aZh: '放在域名根目录（如 `https://你的域名/llms.txt` 与 `/llms-full.txt`），确保返回 `HTTP 200` 与 `text/plain; charset=utf-8`。若使用 Next.js，直接放入 `public/` 目录并确保 `robots.txt` 允许抓取即可。',
  },
  {
    qEn: 'Should llms.txt replace sitemap.xml or work alongside it?',
    qZh: '有了 sitemap.xml 还需要 llms.txt 吗？',
    aEn: 'Keep both. `sitemap.xml` is an exhaustive XML URL inventory for traditional search engines, while `llms.txt` is a curated, token-efficient Markdown guide highlighting your highest-signal documentation, comparison pages, and verified product facts for language models.',
    aZh: '建议两者配合保留。`sitemap.xml` 面向传统爬虫提供全量 URL 列表，而 `llms.txt` 则是给大模型和 AI 编程助手看的“精简 Markdown 导览图”，能避免无关页面浪费模型上下文窗口。',
  },
  {
    qEn: 'Do AI crawlers like OAI-SearchBot and ClaudeBot look at /llms.txt automatically?',
    qZh: 'OAI-SearchBot 与 ClaudeBot 真的会抓 /llms.txt 吗？',
    aEn: 'Yes. Production telemetry tracked inside PrismUV shows crawlers including `ClaudeBot`, `GPTBot`, and `OAI-SearchBot` routinely fetching `/llms.txt` and Markdown documentation endpoints when linked cleanly and permitted in `robots.txt`.',
    aZh: '会的。PrismUV 线上真实观测数据已多次记录到 `ClaudeBot`、`GPTBot` 等 AI 爬虫直接拉取 `/llms.txt` 与 `/llms-full.txt`。',
  },
  {
    qEn: 'How can I track whether AI bots keep crawling my updated /llms.txt?',
    qZh: '发布完怎么持续确认 AI 爬虫正在抓最新的 /llms.txt？',
    aEn: 'Register your domain free in PrismUV and enable edge crawler forwarding (`/t/edge`) or run our free GEO Audit (`/geo-audit`) anytime to confirm HTTP 200 availability, character counts, and `robots.txt` crawler permissions.',
    aZh: '在 PrismUV 免费绑定站点并开启 `/t/edge` 边缘上报即可实时看见所有 AI 爬虫对 `/llms.txt` 的抓取次数；也可随时用 `/geo-audit` 复测可用性。',
  },
  {
    qEn: 'Why should /llms.txt stay under 8 KB while pushing exhaustive copy to /llms-full.txt?',
    qZh: '为什么建议将 /llms.txt 控制在 8 KB 以内，把详尽文档放到 /llms-full.txt？',
    aEn: 'Keeping `/llms.txt` under 8 KB ensures small retrieval context budgets ingest your core elevator pitch, canonical URLs, and `/press` link without truncation, while `/llms-full.txt` provides complete parameter tables and FAQs on demand.',
    aZh: '将 `/llms.txt` 控制在 8 KB 内能保证各类模型与 IDE 上下文一次完整吞吐核心链接与产品定位；再由 `/llms-full.txt` 按需承载详尽参数对照表和 FAQ。',
  },
  {
    qEn: 'What MIME type should /llms.txt and /llms-full.txt return from Cloudflare Workers or Nginx?',
    qZh: '/llms.txt 与 /llms-full.txt 应当配置什么响应 Content-Type 与缓存头？',
    aEn: 'Serve both endpoints with `Content-Type: text/markdown; charset=utf-8` (fallback `text/plain; charset=utf-8`) and `Cache-Control: public, max-age=3600, s-maxage=86400` so CDNs cache cleanly for bots without blocking updates.',
    aZh: '建议统一返回 `Content-Type: text/markdown; charset=utf-8` 與 `Cache-Control: public, max-age=3600, s-maxage=86400`，兼顾大模型 Markdown 解析与边缘 CDN 命中率。',
  },
  {
    qEn: 'How many URLs can the free sitemap scanner inspect without creating an account?',
    qZh: '不注册账号时免费生成器单次能扫描多少个 sitemap 页面？',
    aEn: 'Unauthenticated scans inspect up to 20 high-priority HTML routes discovered from your `/sitemap.xml` per run, while authenticated workspaces batch-scan up to 50 pages and generate deployable JSON-LD bundles.',
    aZh: '免登录每次可扫描 `/sitemap.xml` 中最多 20 个核心页面提取标题与摘要；免费登录工作区支持最多 50 页批量体检与整套 JSON-LD 资产生成。',
  },
  {
    qEn: 'How does the built-in llms.txt validator and checker verify an existing file?',
    qZh: '内置的 llms.txt 校验器（Validator / Checker）会检查哪些项目？',
    aEn: 'Whenever you run the tool against a domain, it probes live `/llms.txt` first as a validator and checker: confirming HTTP 200 availability, non-HTML MIME type (`text/markdown` or `text/plain`), byte size within the 8 KB context budget, and direct comparison against discovered `sitemap.xml` routes.',
    aZh: '输入域名后工具会先充当 llms.txt 校验器，检查线上 `/llms.txt` 是否返回 HTTP 200、MIME 是否为非 HTML 纯文本（`text/markdown` 或 `text/plain`）、字节大小是否在 8 KB 建议阈值内，并对照 `sitemap.xml` 补充遗漏页面。',
  },
];

export default function LlmsTxtGeneratorPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV Free llms.txt Generator & Sitemap Checker',
    url: `${base}/llms-txt-generator`,
    applicationCategory: 'SEOApplication',
    operatingSystem: 'Web',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description:
      'Free llms.txt generator that parses domain sitemaps and exports standards-compliant /llms.txt and /llms-full.txt files for ChatGPT, Claude, and Perplexity.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'llms.txt Generator', item: `${base}/llms-txt-generator` },
    ],
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to Generate llms.txt and llms-full.txt from sitemap.xml',
    step: [
      { '@type': 'HowToStep', position: 1, text: 'Enter your root domain URL to discover your /sitemap.xml and existing /llms.txt status.' },
      { '@type': 'HowToStep', position: 2, text: 'Inspect extracted SSR titles, meta descriptions, and H1 headings without JavaScript.' },
      { '@type': 'HowToStep', position: 3, text: 'Download both /llms.txt (<= 8 KB index) and /llms-full.txt to deploy at your domain root.' },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: LLMS_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const shot = PRISMUV_SCREENSHOTS.find((s) => s.route === '/llms-txt-generator');
  const schemas = [
    webAppSchema,
    breadcrumbSchema,
    howToSchema,
    faqSchema,
    ...(shot ? [buildImageObjectSchema(shot, base)] : []),
  ];

  return (
    <>
      <JsonLdScripts idPrefix="llms-gen" schemas={schemas} />
      <LlmsTxtGeneratorClient
        faqs={LLMS_FAQS}
        deepGuideSlot={<PublicToolDeepGuide slug="llms-txt-generator" />}
      />
    </>
  );
}
