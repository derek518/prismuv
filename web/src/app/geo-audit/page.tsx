import type { Metadata } from 'next';
import { GeoAuditToolClient } from '@/components/GeoAuditToolClient';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { PublicToolDeepGuide } from '@/components/PublicToolDeepGuide';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { PRISMUV_SCREENSHOTS, buildImageObjectSchema } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free GEO Audit Tool, GEO Checker & Best GEO Tools',
  description:
    'Free live GEO audit tool and GEO checker for any URL. Compare best GEO tools, test GPTBot/ClaudeBot robots.txt access, llms.txt generator, schema & SSR.',
  alternates: {
    canonical: '/geo-audit',
  },
  openGraph: {
    url: `${base}/geo-audit`,
    type: 'website',
    title: 'Free GEO Audit Tool, GEO Tools & llms.txt Generator · PrismUV',
    description:
      'Inspect robots.txt AI crawler permissions, /llms.txt, JSON-LD schema, and SSR citability on any live URL — plus generate a copyable llms.txt starter.',
  },
};

const GEO_AUDIT_FAQS: PublicFaqItem[] = [
  {
    qEn: 'What does this free GEO audit tool check on my page?',
    qZh: '这个免费 GEO 体检工具具体检查网页的哪些指标？',
    aEn: 'It inspects your live SSR HTML, HTTP headers, /robots.txt, /llms.txt, and /sitemap.xml across three static technical pillars: AI Crawler Access (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Googlebot), Structured Schema & Metadata (<title>, meta description, canonical, OpenGraph, JSON-LD), and SSR Citability Density (non-JS word count, heading hierarchy, tables, lists, and Q&A blocks).',
    aZh: '工具会实时抓取目标页面的服务端 HTML、HTTP 响应头、/robots.txt、/llms.txt 与 /sitemap.xml，从三大静态维度打分：AI 爬虫放行状态（GPTBot、OAI-SearchBot、ClaudeBot 等）、Schema 与元信息完整度（TDK 长度、Canonical、JSON-LD）、以及不依赖 JS 执行的 SSR 文本密度和表格列表结构。',
  },
  {
    qEn: 'How does the built-in llms.txt generator create my starter file?',
    qZh: '内置的 llms.txt 生成器是如何帮我生成标准文件的？',
    aEn: 'When the GEO checker fetches your page, it extracts your canonical title, meta summary, H1 topic, and discovered root /sitemap.xml and /robots.txt paths into a clean Markdown `/llms.txt` template ready to copy into your site root or customize with docs and comparison URLs.',
    aZh: '在实时抓取完网页后，生成器会自动提取规范标题、摘要、主 H1 与核心路径，生成符合 llms.txt 规范的 Markdown 模板，你只需一键复制并根据需要补充文档与产品对比页链接即可部署上线。',
  },
  {
    qEn: 'Which AI crawlers should I allow in robots.txt if I want ChatGPT and Claude citations?',
    qZh: '如果希望被 ChatGPT 与 Claude 搜索引用，robots.txt 应放行哪些爬虫？',
    aEn: 'Allow `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `PerplexityBot`, and `Googlebot` so live search retrieval and answer citations can read your pages. Even if you choose to restrict model training bots like `GPTBot` or `Google-Extended`, keeping search retrieval bots open preserves answer engine visibility.',
    aZh: '请确保不要屏蔽 `OAI-SearchBot`、`ChatGPT-User`、`ClaudeBot`、`PerplexityBot` 与 `Googlebot`，它们负责实时联网搜索与来源引用；即使出于策略限制 `GPTBot` 等训练爬虫，也建议保留搜索型 AI 爬虫放行。',
  },
  {
    qEn: 'Why does SSR word count matter when GPTBot or ClaudeBot crawls my website?',
    qZh: '为什么大模型爬虫非常看重免 JS 的 SSR 可见词数？',
    aEn: 'Many AI fetchers read raw server HTML without waiting for client-side React or Vue hydration. If your hero value prop, pricing table, and FAQ only render after JavaScript executes, crawlers see a thin shell and cite competitors instead.',
    aZh: '多数 AI 搜索与抓取爬虫只解析首屏直出 HTML，不会完整执行前端 SPA 脚本。如果核心卖点、对照表和 FAQ 全部靠浏览器端渲染，爬虫看到的几乎是空白壳子，自然更倾向引用静态直出清晰的竞品页面。',
  },
  {
    qEn: 'How do I scale from checking one URL to monitoring a full website and AI rankings?',
    qZh: '除了单页测分，如何升级到全站巡检与真实 AI 引用监控？',
    aEn: 'Create a free PrismUV workspace to batch-audit up to 50 pages per `/sitemap.xml` run, track live server/edge AI crawler hits (`/t/edge`), monitor Google AI Overview and ChatGPT citations, and pull everything directly inside Cursor or Claude Code via 36 MCP tools.',
    aZh: '免费注册 PrismUV 后即可一键运行全站 `/sitemap.xml` 批量巡检（每次最多 50 页），接入单行 JS 与边缘 `/t/edge` 追踪 AI 爬虫每日抓取轨迹，并定期监测 Google AI Overview 与 ChatGPT 真实品牌提及。',
  },
  {
    qEn: 'Does PrismUV execute client JavaScript when scoring a page in /geo-audit?',
    qZh: 'PrismUV 测 GEO 得分时会等待客户端 React / JS 渲染吗？',
    aEn: 'No. Like `OAI-SearchBot` and `ClaudeBot`, `/geo-audit` parses raw server-rendered HTML over HTTP so it catches thin SPA shells (`<div id="root"></div>`), missing `<h1>` tags, or JS-injected schemas immediately.',
    aZh: '不会。就像 `OAI-SearchBot` 與 `ClaudeBot` 一样，体检直接解析首屏直出 HTML，从而精准揪出纯客户端渲染空白壳或 JS 延迟插入的 Schema 隐患。',
  },
  {
    qEn: 'Can I embed a live GEO Readiness score badge on my SaaS footer or README?',
    qZh: '可以把实时 GEO 得分徽章嵌到官网页脚或 GitHub README 吗？',
    aEn: 'Yes. After inspecting any URL, switch to the Embed Badge tab to copy ready-made HTML or Markdown referencing `https://prismuv.com/v1/public/geo-badge.svg?url=...`.',
    aZh: '可以。完成测试后切换到 Badge 标签即可一键复制 HTML 或 Markdown 代码嵌入 README 或官网页脚，徽章实时回连你的最新得分。',
  },
  {
    qEn: 'Does passing 85+ on /geo-audit guarantee #1 placement in ChatGPT Search?',
    qZh: 'GEO 体检达到 85 分以上就能保证 ChatGPT 搜品牌或品类排第一吗？',
    aEn: 'Strong static Access, Schema, and Citability scores remove technical blocks cleanly, while durable #1 answer citations also pair structured on-page proof with external corroboration across GitHub, npm, directories, and documentation backlinks.',
    aZh: '高分能够消除技术抓不到、读不懂的障碍；而要在竞争词拿下首位引用，还需要站内实体事实页面与 GitHub、npm、行业目录等第三方权威交叉印证配合。',
  },
];

export default function GeoAuditPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV Free GEO Audit Tool & llms.txt Checker',
    url: `${base}/geo-audit`,
    applicationCategory: 'SEOApplication',
    operatingSystem: 'Web',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description:
      'Free live GEO audit tool, GEO checker, and llms.txt generator built to compare best GEO tools, test GPTBot/ClaudeBot robots.txt access, JSON-LD schema, and SSR citability.',
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Free GEO Audit Tool', item: `${base}/geo-audit` },
    ],
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to Run a Live GEO Audit for ChatGPT Search & AI Overviews',
    step: [
      { '@type': 'HowToStep', position: 1, text: 'Enter any public https:// URL into the PrismUV GEO Audit input box.' },
      { '@type': 'HowToStep', position: 2, text: 'Inspect Access (robots.txt + /llms.txt), Schema (JSON-LD), and non-JS SSR Citability scores.' },
      { '@type': 'HowToStep', position: 3, text: 'Copy your customized /llms.txt starter or live GEO badge and connect /t/edge to track AI crawler hits.' },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: GEO_AUDIT_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const shot = PRISMUV_SCREENSHOTS.find((s) => s.route === '/geo-audit');
  const schemas = [
    webAppSchema,
    breadcrumbSchema,
    howToSchema,
    faqSchema,
    ...(shot ? [buildImageObjectSchema(shot, base)] : []),
  ];

  return (
    <>
      <JsonLdScripts idPrefix="geo-audit" schemas={schemas} />
      <GeoAuditToolClient
        faqs={GEO_AUDIT_FAQS}
        deepGuideSlot={<PublicToolDeepGuide slug="geo-audit" />}
      />
    </>
  );
}
