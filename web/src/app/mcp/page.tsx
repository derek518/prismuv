import type { Metadata } from 'next';
import { FlagshipDeepGuideSection } from '@/components/FlagshipDeepGuideSection';
import { JsonLdScripts } from '@/components/JsonLdScripts';
import { McpExplorerClient } from '@/components/McpExplorerClient';
import type { PublicFaqItem } from '@/components/PublicDarkShell';
import { buildImageObjectSchema, PRISMUV_SCREENSHOTS } from '@/lib/press-data';
import { getSiteBaseUrl } from '@/lib/siteUrl';

const base = getSiteBaseUrl();

export const metadata: Metadata = {
  title: 'MCP Analytics Server for Claude Code, Cursor & Codex (36 Tools)',
  description:
    'Connect prismuv-mcp@2.1.2 (36 analytics, GEO audit, AI citation, AdGuard IVT & Creem/Stripe RPV tools) to Claude Code, Cursor, Windsurf & Codex via npx.',
  alternates: {
    canonical: '/mcp',
  },
  openGraph: {
    url: `${base}/mcp`,
    type: 'article',
    title: 'PrismUV 36-Tool MCP Analytics Server for Claude Code & Cursor',
    description:
      'Query Clean Human UV, OAI-SearchBot crawls, 50-page Sitemap GEO audits, JS crashes & Creem/Stripe Net RPV right from your AI coding assistant.',
  },
};

const MCP_FAQS: PublicFaqItem[] = [
  {
    qEn: 'How do I connect prismuv-mcp to Claude Code, Cursor, or OpenAI Codex CLI?',
    qZh: '如何在 Claude Code、Cursor 或 OpenAI Codex CLI 中接入 prismuv-mcp？',
    aEn: 'Create a scoped API token in Settings -> API Tokens, then run `npx -y prismuv-mcp` with `PRISMUV_API_URL=https://prismuv.com` and `PRISMUV_TOKEN=prism_live_...`. Zero global installation or Python dependency is needed on your laptop.',
    aZh: '在后台 Settings 生成 API Token 后，直接在本地 MCP 配置中添加命令 `npx -y prismuv-mcp` 并传入 `PRISMUV_API_URL` 与 `PRISMUV_TOKEN`，无需在本地装 Python 或拉取源码。',
  },
  {
    qEn: 'How many tools are included in prismuv-mcp@2.1.2 and how are they categorized?',
    qZh: 'prismuv-mcp@2.1.2 具体包含哪 36 个工具？',
    aEn: 'The server exposes 36 annotated tools across 5 workflows: 12 Fleet/Realtime/Funnel tools, 8 GEO/Sitemap/Growth Copilot tools, 9 AI Citation/Keyword/GSC tools, 4 AdGuard IVT & Release JS Error tools, and webhook-verified Creem/Stripe revenue attribution (`get_revenue_summary`).',
    aZh: '共涵盖五大领域 36 项已注解工具：站群与实时漏斗（12）、GEO 体检与自动整改单（8）、AI 引用与 GSC 关键词（9）、AdGuard 防刷与发版 JS 崩溃（4）以及 Creem/Stripe 净 RPV 营收（1）。',
  },
  {
    qEn: 'Does prismuv-mcp separate read-only observation tools from write mutations?',
    qZh: 'MCP 工具是否区分只读查询与写操作？用 read-only Token 安全吗？',
    aEn: 'Yes. Each tool defines TDQS readOnlyHint / destructiveHint metadata, and PrismUV API tokens enforce read vs write scopes server-side. Assigning a read-only token lets coding agents inspect analytics, GEO audits, and JS crashes safely without mutating site state.',
    aZh: '支持。工具声明了 TDQS 只读与写操作边界，且服务端 Token 严格校验 read 与 write 权限；日常排查只需签发 read-only Token 即可完全防误修改。',
  },
  {
    qEn: 'Can prismuv-mcp work with a self-hosted MIT PrismUV Docker deployment?',
    qZh: '如果我用 MIT 开源版私有化部署 PrismUV，还能使用同一个 npm MCP 包吗？',
    aEn: 'Yes. Point `PRISMUV_API_URL` to your own self-hosted domain or private Tunnel endpoint alongside a self-hosted workspace token and all 36 MCP tools run identically with zero per-event cloud limits.',
    aZh: '可以。只要把 `PRISMUV_API_URL` 指向你自己的服务器域名并换用本地生成的 Token，36 个 MCP 工具全部照常使用。',
  },
  {
    qEn: 'What does Official MCP Registry listing io.github.derek518/prismuv guarantee?',
    qZh: '上线 Official MCP Registry（io.github.derek518/prismuv）有什么实际意义？',
    aEn: 'Official MCP Registry publication (`registry.modelcontextprotocol.io`) verifies package provenance between the public MIT GitHub repository and `prismuv-mcp@2.1.2` on npm, enabling seamless discovery in compatible IDE ecosystems.',
    aZh: 'Official MCP Registry 将 npm 包 `prismuv-mcp@2.1.2` 与 GitHub 开源源码一一绑定校验，方便兼容生态一键索引及可信验证。',
  },
  {
    qEn: 'Can an AI coding agent run Sitemap GEO audits and update Growth Copilot tasks automatically?',
    qZh: 'AI 助手能通过 MCP 自动运行全站 GEO 体检并把整改工单标成已应用吗？',
    aEn: 'Yes. With a write-scoped token, an agent can call `run_sitemap_geo_audit`, generate fixes from `generate_geo_assets`, edit files, deploy, and call `update_growth_task` to record Before/After release telemetry.',
    aZh: '可以。使用带 write 权限的 Token 时，Agent 可先后调用全站体检、资产建议生成器改完代码上线，再更新 Copilot 任务关联本次发版记录。',
  },
  {
    qEn: 'Do I need to pay for Cloud Pro to use the MCP server?',
    qZh: '必须付费开通 Pro 档才能连 MCP 吗？',
    aEn: 'No. MCP access works on Cloud Free ($0, up to 3 sites and 100,000 events/month) as well as Fleet Pro ($19/month) and self-hosted MIT Docker installs.',
    aZh: '不需要。云端免费版（$0，每月 10 万事件）和 MIT 自托管核心版均原生支持 MCP 接入；Pro ($19/月) 主要扩充站点上限与每月 Google AIO / ChatGPT 引用探测额度。',
  },
  {
    qEn: 'Where can I inspect the full MCP tool schemas without installing anything?',
    qZh: '不安装到本地之前，能在哪里直接核对全套 MCP 工具与 API 文档？',
    aEn: 'Browse `/mcp` interactively above, inspect `/docs/ai-integration.md` or `/openapi.json`, or inspect the open-source MIT code under `mcp/` at `https://github.com/derek518/prismuv`.',
    aZh: '上方交互工具栏即可直接搜索全部 36 项工具并复制提示词，也可读取 `/docs/ai-integration.md`、`/openapi.json` 或前往 GitHub 开源仓 `mcp/` 目录审查源码。',
  },
];

export default function McpPage() {
  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'prismuv-mcp (PrismUV Official 36-Tool MCP Server)',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'macOS, Linux, Windows (Node 18+)',
    softwareVersion: '2.1.2',
    url: `${base}/mcp`,
    description:
      'Official 36-tool MCP server connecting Claude Code, Cursor, Windsurf & OpenAI Codex CLI to PrismUV web analytics, AdGuard IVT, GEO audits, AI citation reports & Creem/Stripe RPV.',
    offers: [
      { '@type': 'Offer', name: 'npm Open Source & Cloud Free', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Fleet Pro Studio', price: '19', priceCurrency: 'USD' },
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrismUV', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: '36-Tool MCP Server', item: `${base}/mcp` },
    ],
  };

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to connect PrismUV 36-tool MCP server to Claude Code or Cursor',
    step: [
      {
        '@type': 'HowToStep',
        name: 'Create a scoped API token',
        text: 'Open Settings -> API Tokens inside PrismUV to create a read-only or write-scoped prism_live token.',
      },
      {
        '@type': 'HowToStep',
        name: 'Configure npx -y prismuv-mcp in your IDE',
        text: 'Paste the generated stdio MCP snippet into Claude Code, Cursor (.cursor/mcp.json), Windsurf, or Codex config.',
      },
      {
        '@type': 'HowToStep',
        name: 'Run live GEO & telemetry diagnostics',
        text: 'Ask your agent to run get_site_overview, run_sitemap_geo_audit, get_ai_crawlers, and get_revenue_summary.',
      },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: MCP_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.qEn,
      acceptedAnswer: { '@type': 'Answer', text: item.aEn },
    })),
  };

  const shot = PRISMUV_SCREENSHOTS.find((s) => s.route === '/mcp');
  const schemas = [
    softwareSchema,
    breadcrumbSchema,
    howToSchema,
    faqSchema,
    ...(shot ? [buildImageObjectSchema(shot, base)] : []),
  ];

  return (
    <>
      <JsonLdScripts idPrefix="mcp-page" schemas={schemas} />
      <McpExplorerClient
        faqs={MCP_FAQS}
        deepGuideSlot={<FlagshipDeepGuideSection slug="mcp" />}
      />
    </>
  );
}
