import type { Metadata } from 'next';
import { LlmsTxtGeneratorClient } from '@/components/LlmsTxtGeneratorClient';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free llms.txt Generator & Full-Site Sitemap Checker',
  description:
    'Use this free llms.txt generator to build clean llms.txt and llms-full.txt files from any domain sitemap.xml. Inspect titles, meta & AI crawler discovery.',
  alternates: {
    canonical: '/llms-txt-generator',
  },
  openGraph: {
    url: `${base}/llms-txt-generator`,
    type: 'website',
    title: 'Free llms.txt Generator & Full-Site Sitemap Checker · PrismUV',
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
    aEn: 'Yes — production telemetry tracked inside PrismUV shows crawlers including `ClaudeBot`, `GPTBot`, and `OAI-SearchBot` routinely fetching `/llms.txt` and Markdown documentation endpoints when linked cleanly and permitted in `robots.txt`.',
    aZh: '会的。PrismUV 线上真实观测数据已多次记录到 `ClaudeBot`、`GPTBot` 等 AI 爬虫直接拉取 `/llms.txt` 与 `/llms-full.txt`。',
  },
  {
    qEn: 'How can I track whether AI bots keep crawling my updated /llms.txt?',
    qZh: '发布完怎么持续确认 AI 爬虫正在抓最新的 /llms.txt？',
    aEn: 'Register your domain free in PrismUV and enable edge crawler forwarding (`/t/edge`) or run our free GEO Audit (`/geo-audit`) anytime to confirm HTTP 200 availability, character counts, and `robots.txt` crawler permissions.',
    aZh: '在 PrismUV 免费绑定站点并开启 `/t/edge` 边缘上报即可实时看见所有 AI 爬虫对 `/llms.txt` 的抓取次数；也可随时用 `/geo-audit` 复测可用性。',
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

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: LLMS_FAQS.map((item) => ({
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
          __html: JSON.stringify([webAppSchema, breadcrumbSchema, faqSchema]).replace(/</g, '\\u003c'),
        }}
      />
      <LlmsTxtGeneratorClient faqs={LLMS_FAQS} />
    </>
  );
}
