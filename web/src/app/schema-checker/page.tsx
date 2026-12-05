import type { Metadata } from 'next';
import { FlagshipDeepGuideSection } from '@/components/FlagshipDeepGuideSection';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { SchemaCheckerClient } from '@/components/SchemaCheckerClient';
import { buildImageObjectSchema, PRISMUV_SCREENSHOTS } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'Free JSON-LD Schema Checker & GEO Markup Generator',
  description:
    'Inspect live URLs or pasted HTML for JSON-LD array wrapping, missing @context, FAQPage parity, SoftwareApplication offers, and ImageObject licenses.',
  alternates: {
    canonical: '/schema-checker',
  },
  openGraph: {
    url: `${base}/schema-checker`,
    type: 'website',
    title: 'Free JSON-LD Schema Checker & GEO Markup Generator · PrismUV',
    description:
      'Audit standalone JSON-LD scripts and generate clean SoftwareApplication, Organization, FAQPage, and ImageObject tags in seconds.',
  },
};

const SCHEMA_CHECKER_FAQS: PublicFaqItem[] = [
  {
    qEn: 'Why should multiple JSON-LD entities be in separate script tags instead of one array?',
    qZh: '为什么建议把多个 JSON-LD 实体拆成独立 script 标签，而不要放进一个 JSON 数组里？',
    aEn: 'Many lightweight HTTP parsers used by AI retrieval pipelines and directory crawlers expect each JSON-LD script block to parse as a top-level dictionary with @context and @type. Putting entities inside a JSON array often causes strict extractors to ignore secondary FAQPage or ImageObject blocks.',
    aZh: '许多轻量级 AI 检索解析器假定每个 script 标签解析出来是一个包含 @context 与 @type 的对象字典，遇到顶层 JSON 数组容易跳过后续 FAQPage 或 ImageObject 节点；拆成独立标签兼容性最稳。',
  },
  {
    qEn: 'What does ImageObject acquireLicensePage do for GEO and Google Images?',
    qZh: '为什么要在 ImageObject 里加上指向 /press 的 acquireLicensePage？',
    aEn: 'Setting acquireLicensePage to your /press fact sheet pairs product UI screenshots directly with official entity documentation, helping Google Search and multimodal answer engines verify screenshot provenance and brand ownership.',
    aZh: '将 acquireLicensePage 指向你的 /press 官方事实页，可以把实拍产品截图与品牌权威说明页直接关联，帮助搜索引擎与多模态大模型核验图片来源与归属。',
  },
  {
    qEn: 'Does Google penalize sites that only render JSON-LD via client JavaScript?',
    qZh: '只用客户端 JS 动态注入 JSON-LD 会有什么问题？',
    aEn: 'Googlebot runs delayed JS rendering queues, whereas high-speed answer bots such as OAI-SearchBot and ClaudeBot frequently read raw initial HTML only. Server-rendering standalone JSON-LD tags guarantees immediate readability across all search and AI crawlers.',
    aZh: 'Googlebot 需要进延迟渲染队列，而 OAI-SearchBot、ClaudeBot 等高并发检索爬虫往往直接读取直出 HTML。把 JSON-LD 在服务端静态渲染进初始 HTML，所有爬虫都能瞬间读到。',
  },
  {
    qEn: 'Which Schema.org types give tool sites and SaaS hubs the highest AI citation lift?',
    qZh: '出海工具站与 SaaS 最优先挂载哪几类 Schema.org 结构化数据？',
    aEn: 'Focus on four standalone entities: SoftwareApplication or WebApplication (with explicit offers.price), FAQPage matching visible HTML details blocks 1:1, Organization (canonical domain, email, and sameAs links), and captioned ImageObject blocks for real UI screenshots.',
    aZh: '最核心四件套为：SoftwareApplication/WebApplication（带免费价格 offers）、与正文 1:1 对齐的 FAQPage、固定品牌主体的 Organization 以及带标题说明的真实截图 ImageObject。',
  },
  {
    qEn: 'How can I fix JSON-LD array wrapping in Next.js App Router?',
    qZh: '在 Next.js App Router 里怎么优雅地输出多个独立 JSON-LD 标签？',
    aEn: 'Map an array of schema objects inside a pure Server Component such as JsonLdScripts.tsx and render one <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} /> element per item.',
    aZh: '封装一个纯服务端组件，把多个独立 Schema 对象通过 `.map()` 逐一渲染为单独的 `<script type="application/ld+json">` 标签即可。',
  },
  {
    qEn: 'Do FAQPage questions need to be visible on the page HTML as well?',
    qZh: 'FAQPage JSON-LD 里的问题必须同时在页面正文里展示吗？',
    aEn: 'Yes. Search spam guidelines require structured data to accurately reflect visible page content. Rendering native HTML <details> accordions synced from the exact same FAQ array ensures parity with zero duplication.',
    aZh: '必须一致。搜索引擎要求结构化数据与页面可见文本相符，用同一份数据源同时渲染原生 `<details>` 折叠面板与 FAQPage JSON-LD 最稳妥。',
  },
  {
    qEn: 'How often should schemas be re-audited across a large site?',
    qZh: '大型多语言工具站多久做一次全站 Schema 巡检比较合适？',
    aEn: 'Check schemas during every build or immediately after adding tools, changing pricing tiers, or launching new localized subdirectories. PrismUV sitemap batch audits inspect up to 50 canonical URLs in parallel.',
    aZh: '建议每次新增工具、改价或扩语种上线后立刻执行巡检。PrismUV 工作区支持一键对 Sitemap 中最多 50 个页面做批量 Schema 与 SSR 文本扫描。',
  },
  {
    qEn: 'Is /v1/public/schema-check free to use without logging in?',
    qZh: '/schema-checker 页面和检测接口需要登录付费才能用吗？',
    aEn: 'Yes. Testing live URLs via /schema-checker, pasting HTML/JSON-LD locally, and exporting the 4 standalone Schema.org templates are 100% free with zero signup required.',
    aZh: '完全免费且免登录：无论直接输入公开网址在线检测、粘贴代码秒检，还是生成并复制 4 套标准 JSON-LD 标签都不需要账号。',
  },
];

export default function SchemaCheckerPage() {
  const webAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PrismUV Free JSON-LD Schema Checker & GEO Markup Generator',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    url: `${base}/schema-checker`,
    description:
      'Free no-signup JSON-LD structured data validator detecting array wrapping, missing @context, FAQPage parity gaps, and ImageObject licenses.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'JSON-LD Schema Checker', item: `${base}/schema-checker` },
    ],
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to audit and fix JSON-LD structured data for AI search engines',
    step: [
      {
        '@type': 'HowToStep',
        name: 'Scan a live URL or paste SSR HTML',
        text: 'Submit your canonical URL to POST /v1/public/schema-check or paste raw HTML to extract every application/ld+json script tag.',
      },
      {
        '@type': 'HowToStep',
        name: 'Eliminate top-level JSON array wrapping',
        text: 'Ensure every Schema.org entity (SoftwareApplication, FAQPage, Organization, ImageObject) renders inside its own standalone script element with top-level @context.',
      },
      {
        '@type': 'HowToStep',
        name: 'Verify live parity via curl and GEO Audit',
        text: 'Confirm 100/100 schema health and submit updated URLs cleanly to IndexNow.',
      },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: SCHEMA_CHECKER_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const shot = PRISMUV_SCREENSHOTS.find((s) => s.route === '/schema-checker');
  const schemas = [
    webAppSchema,
    breadcrumbSchema,
    howToSchema,
    faqSchema,
    ...(shot ? [buildImageObjectSchema(shot, base)] : []),
  ];

  return (
    <>
      <JsonLdScripts idPrefix="schema-checker" schemas={schemas} />
      <SchemaCheckerClient
        faqs={SCHEMA_CHECKER_FAQS}
        deepGuideSlot={<FlagshipDeepGuideSection slug="schema-checker" />}
      />
    </>
  );
}
