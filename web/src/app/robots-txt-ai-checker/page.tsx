import type { Metadata } from 'next';
import { RobotsAiCheckerClient } from '@/components/RobotsAiCheckerClient';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'AI Crawler robots.txt Checker & Rule Generator',
  description:
    'Check how your robots.txt handles GPTBot, OAI-SearchBot, ClaudeBot & PerplexityBot. Generate clean rules allowing AI search citations while blocking scrapers.',
  alternates: {
    canonical: '/robots-txt-ai-checker',
  },
  openGraph: {
    url: `${base}/robots-txt-ai-checker`,
    type: 'website',
    title: 'AI Crawler robots.txt Checker & Rule Generator · PrismUV',
    description:
      'Audit live /robots.txt rules across 12 AI search and training bots, and generate recommended allow/disallow directives in one click.',
  },
};

const ROBOTS_FAQS: PublicFaqItem[] = [
  {
    qEn: 'What is the difference between OAI-SearchBot and GPTBot in robots.txt?',
    qZh: 'robots.txt 里的 OAI-SearchBot 与 GPTBot 有什么区别？',
    aEn: '`OAI-SearchBot` and `ChatGPT-User` fetch live pages specifically to power ChatGPT Search answers and citations. `GPTBot` gathers web corpora for OpenAI model training. Blocking `GPTBot` does not remove your pages from ChatGPT Search as long as `OAI-SearchBot` and `ChatGPT-User` remain allowed.',
    aZh: '`OAI-SearchBot` 与 `ChatGPT-User` 负责 ChatGPT 实时联网搜索与来源引用；而 `GPTBot` 用于大模型预训练语料采集。屏蔽 `GPTBot` 不会影响联网引用，前提是不要同时封掉 `OAI-SearchBot`。',
  },
  {
    qEn: 'Does blocking Google-Extended hurt my normal Google Search rankings?',
    qZh: '屏蔽 Google-Extended 会影响正常的 Google 搜索排名吗？',
    aEn: 'No. Google separates `Google-Extended` (Gemini model training) from `Googlebot` (Google Search indexing and Google AI Overviews). Blocking `Google-Extended` leaves regular organic search ranking intact.',
    aZh: '不会。Google 已将 `Google-Extended`（用于训练 Gemini 模型）与 `Googlebot`（用于普通搜索收录与 AI Overviews）彻底拆开，屏蔽 `Google-Extended` 不会降权搜索排名。',
  },
  {
    qEn: 'Why do Cloudflare and aggressive WAF presets accidentally block AI search citations?',
    qZh: '为什么开启了某些默认 CDN/WAF 防护后 AI 引用会突然清零？',
    aEn: 'One-click "Block AI Bots" toggles at CDN or CMS level often disallow `OAI-SearchBot`, `ClaudeBot`, and `PerplexityBot` alongside training scrapers, or challenge edge requests on `/llms.txt` and HTML pages with JS interstitials.',
    aZh: '很多平台一键“拦截 AI 爬虫”开关会一刀切封禁所有 AI UA 或拦截 `/llms.txt`，导致 ChatGPT / Claude 完全抓不到正文内容，自然无法在回答里引用你。',
  },
  {
    qEn: 'How can I verify that allowed AI crawlers are actually visiting my pages?',
    qZh: '在 robots.txt 放行之后，我怎么确认这些 AI 爬虫真的来抓了？',
    aEn: 'Traditional JS analytics tools (`gtag.js`, Plausible, Umami) miss raw HTML fetches because bots rarely execute client JavaScript. Forwarding first-party edge logs to PrismUV `/t/edge` lets you verify hits per path for every bot in real time.',
    aZh: '常规 JS 统计看不到只读取 HTML 的爬虫访问。在站点配置边缘代理上报给 PrismUV `/t/edge`，即可实时看见 `OAI-SearchBot` 与 `ClaudeBot` 抓取了哪个页面、抓了多少次。',
  },
  {
    qEn: 'What does Allow AI Search + Block Training preset output?',
    qZh: '推荐方案「放行 AI 搜索引用 + 屏蔽训练爬虫」会生成什么规则？',
    aEn: 'It outputs explicit `Allow: /` groups for `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot`, `Googlebot`, and `Bingbot` while issuing `Disallow: /` for `GPTBot`, `Google-Extended`, `CCBot`, `Bytespider`, and `anthropic-ai`.',
    aZh: '它会自动放行 ChatGPT / Claude / Perplexity / Google / Bing 的搜索检索爬虫以争取答案引用流量，同时对 `GPTBot`、`Google-Extended`、`CCBot`、`Bytespider` 等纯训练采集爬虫输出 `Disallow: /`。',
  },
];

export default function RobotsAiCheckerPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV AI Crawler robots.txt Checker & Generator',
    url: `${base}/robots-txt-ai-checker`,
    applicationCategory: 'SEOApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description:
      'Audit /robots.txt directives across 12 AI search and training bots including OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, CCBot, and Bytespider.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'AI robots.txt Checker', item: `${base}/robots-txt-ai-checker` },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: ROBOTS_FAQS.map((item) => ({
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
      <RobotsAiCheckerClient faqs={ROBOTS_FAQS} />
    </>
  );
}
