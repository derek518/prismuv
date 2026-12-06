import type { PublicFaqItem } from '@/components/PublicDarkShell';

export interface VsComparisonSpec {
  slug: string;
  competitorName: string;
  metaTitle: string;
  metaDescription: string;
  badge: string;
  h1Title: string;
  executiveVerdict: string;
  whenCompetitorWins: string[];
  whenPrismuvWins: string[];
  comparisonRows: [string, string, string][];
  deepSections: {
    heading: string;
    paragraphs: string[];
  }[];
  migrationSnippetTitle: string;
  migrationSnippet: string;
  faqs: PublicFaqItem[];
}

export const VS_COMPARISONS: VsComparisonSpec[] = [
  {
    slug: 'umami',
    competitorName: 'Umami',
    metaTitle: 'Umami Alternative: PrismUV vs Umami Analytics (2026)',
    metaDescription:
      'Compare PrismUV vs Umami across script footprint, 3-layer bot filtering, AdSense IVT AdGuard, AI crawler edge telemetry, Net RPV & 36 MCP tools.',
    badge: 'Comparison · Cookieless Open-Source Analytics',
    h1Title: 'Umami Alternative for Content & SaaS Builders: PrismUV vs. Umami Side-by-Side',
    executiveVerdict:
      'Umami is an excellent minimalist open-source dashboard when you simply want lightweight cookieless pageviews. Choose PrismUV when you also need 3-layer headless bot separation, 300ms Fail-Open Google AdSense IVT protection, OAI-SearchBot/ClaudeBot edge telemetry, Google Search Console + AI citation tracking, Creem/Stripe Net RPV attribution, or 36 MCP tools.',
    whenCompetitorWins: [
      'You strictly want clean team-oriented traffic charts and multi-organization SaaS client reporting UI.',
      'Your site runs zero display ads (AdSense), zero AI crawler monitoring, and zero payment webhook RPV needs.',
      'You prefer Umami Cloud hosted plans without built-in GEO / Search Console auditing pipelines.',
    ],
    whenPrismuvWins: [
      'You monetize websites with Google AdSense and want a pre-bid 300ms Fail-Open IVT shield (`/t/v`) blocking headless scrapers before `adsbygoogle` fires.',
      'You care about ChatGPT Search, Perplexity, and Google AI Overviews and want `/t/edge` telemetry paired with live SEO/GEO sitemap audits.',
      'You sell software via Stripe or Creem and want refund-adjusted Net RPV by source and AI engine—plus 36 MCP tools inside Cursor or Claude Code.',
    ],
    comparisonRows: [
      ['Architecture & Hosting', 'MIT Docker + PG17 or Managed Cloud ($0 Free / $19 Pro)', 'MIT/AGPL Next.js + Postgres/MySQL or Umami Cloud'],
      ['SDK Footprint', '3.9 KB gzip (`/s/{site_id}/prismuv.js`) zero config', '~2 KB lightweight tracking script'],
      ['3-Layer Bot & IVT Separation', 'Clean Human vs AI Crawler vs Suspect vs Confirmed Bot', 'Basic User-Agent bot exclusion only'],
      ['AdSense Pre-Bid AdGuard', 'Built-in `/t/v` 300ms Fail-Open + Shadow counterfactual UI', 'Not included'],
      ['AI Crawler Edge Telemetry', 'Logs OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot via `/t/edge`', 'Not included (dropped by JS tag)'],
      ['SEO / GEO & AI Visibility', '50-page Sitemap GEO Audit, GSC sync & Google AIO tracker', 'Not included'],
      ['Verified Revenue (RPV)', 'Creem & Stripe HMAC webhooks auto-deducting refunds', 'Frontend custom event metadata only'],
      ['MCP AI Agent Tools', '36 tools (`npx -y prismuv-mcp`)', 'External/community wrappers only'],
    ],
    deepSections: [
      {
        heading: 'Where clean traffic accuracy diverges between Umami and PrismUV',
        paragraphs: [
          'Client-side analytics trackers execute inside headless Chromium automation fleets almost identically to human Safari or Chrome users unless client globals, timing interaction heuristics, and datacenter ASNs are evaluated together. When scraper waves visit high-CTR landing pages, basic pageview counters report synthetic jumps as real traffic growth.',
          'PrismUV scores every incoming session cleanly into four non-overlapping buckets—Clean Human UV, Verified AI Crawlers, Suspect Traffic, and Confirmed Bots—while leaving your interactive funnels, P75 LCP/INP/CLS Core Web Vitals, and AdSense ad tags uncontaminated.',
        ],
      },
      {
        heading: 'Adding AI Search Visibility, GEO Audits & Revenue Attribution without extra SaaS subscriptions',
        paragraphs: [
          'With Umami alone, most SaaS and content operators still assemble four fragmented tools: Google Search Console tabs, manual sitemap/schema checkers, separate AI citation monitors, and Stripe revenue spreadsheets. PrismUV consolidates clean traffic, edge AI crawler telemetry (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`), Sitemap GEO audits, and Creem/Stripe Net RPV into one single database and MCP endpoint.',
        ],
      },
    ],
    migrationSnippetTitle: 'Run PrismUV alongside Umami for 7 days to compare bot inflation zero-conflict',
    migrationSnippet: `<!-- Keep Umami running while validating Clean Human UV vs Bot splits -->
<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js" data-release="v1.0.0"></script>`,
    faqs: [
      {
        qEn: 'Can I keep Umami installed while testing PrismUV on the same domain?',
        qZh: '可以在保留 Umami 的同时并行挂载 PrismUV 做 7 天数据对照吗？',
        aEn: 'Yes. PrismUV binds solely to `window.pvuv` and never touches Umami globals, allowing side-by-side audits to verify bot filtering deltas.',
        aZh: '完全可以。PrismUV 使用独立命名空间 `window.pvuv`，与 Umami 互不干扰。',
      },
      {
        qEn: 'Does PrismUV also support self-hosting on my own PostgreSQL database like Umami?',
        qZh: 'PrismUV 也能像 Umami 一样免费自托管到自己的 PostgreSQL 服务器吗？',
        aEn: 'Yes. Deploy the full open-source Docker Compose + PostgreSQL 17 stack with unlimited sites and events on your own VPS, or start on Managed Cloud Free ($0).',
        aZh: '可以，MIT 开源 Docker Compose + PG17 栈支持不限站点和事件数自托管部署。',
      },
      {
        qEn: 'How much heavier is the PrismUV script compared to Umami?',
        qZh: '对比 Umami，PrismUV 增加了 IVT 检测与崩溃采集后脚本体积会变臃肿吗？',
        aEn: 'Only 3.9 KB gzip (`defer`)—including SPA routing telemetry, Core Web Vitals (LCP/INP/CLS), JS error capture, and Fail-Open AdGuard checks.',
        aZh: '仅 3.9 KB gzip（`defer` 延迟加载），已内置路由监听、LCP/INP/CLS、JS 异常以及 300ms AdGuard 检测。',
      },
      {
        qEn: 'Why does PrismUV track OAI-SearchBot and ClaudeBot when Umami ignores bots?',
        qZh: '为什么 Umami 直接丢弃爬虫数据，而 PrismUV 专门建了 AI 爬虫雷达？',
        aEn: 'Knowing which paths ChatGPT Search, Claude, and Perplexity actually fetch—and spotting 403/5xx blocks early—lets builders convert AI crawls into real organic traffic.',
        aZh: '看清 ChatGPT 与 Claude 究竟抓了哪些页面及状态码，才能定位收录盲区、赢得零点击时代的 AI 引用引流。',
      },
      {
        qEn: 'Does PrismUV offer first-party proxying to bypass ad blockers like Umami rewrites?',
        qZh: 'PrismUV 支持像 Umami 一样挂载 Cloudflare Worker 第一方代理路径防止被屏蔽吗？',
        aEn: 'Yes. Route `/_t/*` through your own Cloudflare Worker bound to `PRISMUV_UPSTREAM` so human telemetry and `/t/edge` AI crawls run seamlessly on your own apex domain.',
        aZh: '支持，通过几行 Cloudflare Worker `/_t/*` 第一方代理即可在自有域名下稳定收集。',
      },
      {
        qEn: 'Which platform offers MCP server integration for Claude Code or Cursor?',
        qZh: '两者中谁原生提供可直接连入 Cursor 与 Claude Code 的 MCP Server？',
        aEn: 'PrismUV publishes `prismuv-mcp@2.1.2` (`npx -y prismuv-mcp`) with 36 structured tools covering analytics, GEO audits, SERP queries, and Growth Copilot tasks.',
        aZh: 'PrismUV 官方发布并维护包含 36 项工具的 `prismuv-mcp`，可直接接入 AI IDE 执行审计与读写闭环。',
      },
    ],
  },
  {
    slug: 'fathom',
    competitorName: 'Fathom Analytics',
    metaTitle: 'Fathom Alternative: PrismUV vs Fathom Analytics (2026)',
    metaDescription:
      'Compare PrismUV vs Fathom Analytics across open-source self-hosting, pricing, AdSense bot shield, AI search GEO monitoring & Net RPV.',
    badge: 'Comparison · Managed vs Open-Source Observatory',
    h1Title: 'Fathom Analytics Alternative: Why Builders Compare PrismUV vs. Fathom',
    executiveVerdict:
      'Fathom is a respected privacy-first SaaS analytics product starting around $15/mo for 100k monthly pageviews with managed EU isolation. Choose PrismUV if you want a $0 free cloud tier (3 sites), MIT self-hosting with unlimited sites, AI crawler edge logging (`OAI-SearchBot`/`ClaudeBot`), GEO sitemap auditing, Google AdSense IVT protection, or verified Stripe/Creem Net RPV.',
    whenCompetitorWins: [
      'You prefer an enterprise-SLA proprietary vendor focused strictly on traditional EU GDPR web reporting.',
      'You need managed EU-only routing compliance baked into legal enterprise contracts out of the box.',
      'You require only classic traffic/event reporting with zero AI search, GEO, or AdSense security modules.',
    ],
    whenPrismuvWins: [
      'You want an open-source MIT self-hostable option or a generous $0 Managed Cloud Free plan (100k events/mo across 3 sites; Fleet Pro $19/mo for 25 sites & 2M events).',
      'You want to see whether AI crawlers are reading your site and track mentions in Google AI Overviews and ChatGPT Web Search.',
      'You want release-tagged frontend JS error tracking and Creem/Stripe refund-netted RPV without paying for extra observability tools.',
    ],
    comparisonRows: [
      ['Open-Source / Self-Hosting', 'Yes — MIT license Docker + PostgreSQL 17', 'Closed-source managed SaaS only'],
      ['Starter Pricing', '$0 Cloud Free (100k events/mo) · $19/mo (2M events)', 'From $15/mo (100k pageviews/mo, no free tier)'],
      ['Bot & Invalid Traffic Defense', '3-layer IVT scoring + 300ms Fail-Open AdGuard', 'Automated basic bot filtering; no pre-bid AdGuard'],
      ['AI Search & GEO Radar', 'Edge AI crawler logs, 50-page GEO Audit, AIO tracker', 'Not included'],
      ['Release JS Error & Vitals', 'Included in 3.9 KB script (LCP/INP/CLS + crashes)', 'Not included'],
      ['Payment Webhook Net RPV', 'Signed Creem & Stripe webhooks deducting refunds', 'Goal completion values via frontend JS events only'],
    ],
    deepSections: [
      {
        heading: 'Comparing total stack cost: Fathom vs. PrismUV Fleet Economics',
        paragraphs: [
          'For multi-site indie makers operating 5 to 25 niche content tools or SaaS micro-apps, proprietary metered tiers scale quickly once traffic passes 100k monthly pageviews or when auxiliary tools are needed for AdSense safety, structured SEO auditing, and crash tracking.',
          'PrismUV scales flatly: deploy unlimited domains on your own $5/mo VPS with MIT open-source Docker Compose, start for $0 on Managed Cloud Free, or run up to 25 sites (2M monthly events) on Fleet Pro Studio for $19/mo.',
        ],
      },
      {
        heading: 'From passive analytics reporting to active AI & SEO distribution',
        paragraphs: [
          'Classic privacy trackers answer "who visited yesterday". Modern organic growth requires answering "why did ChatGPT Search skip my pricing page", "which inner page in sitemap.xml lacks standalone JSON-LD", and "which traffic channel delivered highest post-refund Net RPV". PrismUV answers all four inside one workflow.',
        ],
      },
    ],
    migrationSnippetTitle: 'Drop-in PrismUV script replacement (Zero cookies, zero banner)',
    migrationSnippet: `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>`,
    faqs: [
      {
        qEn: 'Is PrismUV GDPR compliant without cookie banners like Fathom Analytics?',
        qZh: '像 Fathom 一样，PrismUV 真的也能在 GDPR 下免弹 Cookie 横幅吗？',
        aEn: 'Yes. PrismUV stores zero tracking cookies and zero plaintext IP addresses—hashing incoming IPs daily with a rotating salt before PostgreSQL storage.',
        aZh: '是的。PrismUV 默认零 Cookie 运行且绝不存储明文 IP，全部使用每日轮转盐值哈希。',
      },
      {
        qEn: 'Why does PrismUV offer a free tier while Fathom does not?',
        qZh: '为什么 PrismUV 有免费版及 MIT 自部署，而 Fathom 只有付费版？',
        aEn: 'Our open-core architecture lets indie developers start free on Cloud Free ($0) or self-host MIT Docker forever, monetizing sustainably on higher AI citation/AutoSite fleet quotas ($19–$79/mo).',
        aZh: 'PrismUV 采用开源核（MIT）加按 AI 引文检测配额分层的云服务模式，轻量站点可零成本起步。',
      },
      {
        qEn: 'Can PrismUV track custom domains / first-party collection proxies?',
        qZh: 'PrismUV 也能用自己的域名第一方代理采集事件吗？',
        aEn: 'Yes. Connect a Cloudflare Worker at `/_t/*` on your custom apex domain (`https://yourdomain.com/_t/f.js`) to isolate first-party telemetry cleanly.',
        aZh: '可以，只需在自己域名的 Cloudflare Worker 挂载 `/_t/*` 转发规则。',
      },
      {
        qEn: 'Does PrismUV measure paid conversions after Stripe or Creem refunds?',
        qZh: '相比前端打点，PrismUV 的 Stripe/Creem 归因精准在哪里？',
        aEn: 'By linking `window.pvuv?.vid?.()` into checkout metadata and consuming signed Creem/Stripe webhooks at `/t/pay/...`, refunds automatically reduce attributed Net RPV.',
        aZh: '后台 Webhook 真实核账且自动抵扣退款，不受广告拦截器与前端刷新丢失影响。',
      },
      {
        qEn: 'How easy is it to import or run Fathom alongside PrismUV temporarily?',
        qZh: '测试迁移期间能否让 PrismUV 与 Fathom 同时在线对照？',
        aEn: 'Completely zero conflict—add PrismUV’s single script tag in `<head>` and verify live visitors and bot filtering immediately inside 30m Realtime.',
        aZh: '零冲突，直接并排挂入 `<head>` 即可在 30 分钟实时流中对比干净访客数。',
      },
      {
        qEn: 'Does PrismUV include JS crash telemetry like Sentry Lite?',
        qZh: 'PrismUV 还顺带涵盖了前端 JS 报错监控吗？',
        aEn: 'Yes. Add `data-release="v1.0"` on your script tag to group deduplicated client exceptions by release tag alongside P75 Web Vitals.',
        aZh: '是的，同一份 3.9 KB 脚本加 `data-release` 即可按发版版本归类前端 JS 报错。',
      },
    ],
  },
  {
    slug: 'posthog',
    competitorName: 'PostHog',
    metaTitle: 'PostHog Alternative for Lean Sites: PrismUV vs PostHog',
    metaDescription:
      'Compare PrismUV vs PostHog across bundle weight (3.9 KB vs heavy client SDKs), setup time, AdSense bot defense, AI crawler logs & GEO tools.',
    badge: 'Comparison · Lean Optical Analytics vs Product Suite',
    h1Title: 'PostHog Alternative for Content & Lean SaaS Sites: PrismUV vs. PostHog',
    executiveVerdict:
      'PostHog is a powerhouse product engineering suite for teams needing full session video replays, multi-variant feature flags, and clickhouse product warehousing. Choose PrismUV when sending ~50–100 KB of replay/SDK JS hurts Core Web Vitals, when you run AdSense monetization, or when you want out-of-the-box AI crawler monitoring, SEO/GEO audits, and fast cookieless attribution in 3.9 KB.',
    whenCompetitorWins: [
      'Your product engineering org relies daily on DOM session video recordings, multivariate feature flags, and SQL product cohorts.',
      'You build a complex logged-in B2B application where client bundle size is secondary to deep clickstream replay.',
    ],
    whenPrismuvWins: [
      'You run SEO-sensitive marketing pages, content hubs, or web utility tools where Core Web Vitals (INP/LCP) and `<4 KB` JS budgets directly determine Google rankings.',
      'You need 300ms Fail-Open Google AdSense IVT protection before ad slots render.',
      'You want integrated AI crawler edge telemetry (`OAI-SearchBot`/`ClaudeBot`), GEO Citability Audits, GSC query integration, and 36 MCP tools without ClickHouse ops.',
    ],
    comparisonRows: [
      ['Core Focus', 'Clean Human UV, IVT AdGuard, GEO/AI Radar & Net RPV', 'Product analytics, session video replays & feature flags'],
      ['JS Payload Impact', '3.9 KB gzip fixed footprint; zero replay overhead', 'Full SDK + session recording bundles often 45–120+ KB'],
      ['Cookieless by Default', 'Yes — zero cookie banner required out of the box', 'Requires explicit persistence configuration (`memory`)'],
      ['Self-Hosting Footprint', 'Lightweight FastAPI + PostgreSQL 17 Docker Compose', 'Multi-container ClickHouse + Kafka + Redis cluster'],
      ['AdSense Bot Protection', 'Pre-bid `/t/v` 300ms Fail-Open AdGuard included', 'Not supported'],
      ['GEO & AI Crawler Telemetry', 'Native Sitemap GEO Audit, AI bot radar & ChatGPT AIO checks', 'Not supported natively'],
    ],
    deepSections: [
      {
        heading: 'Why SEO & Tool Sites Avoid Heavy Replay SDKs on Marketing Pages',
        paragraphs: [
          'Session recording libraries inject MutationObservers that track DOM diffs across user interactions. On content and SEO tool landing pages, heavier third-party initialization increases Total Blocking Time (TBT) and risks Interaction to Next Paint (INP) degradation—while offering zero visibility into non-JS AI retrieval crawlers like `OAI-SearchBot` or `ClaudeBot`.',
          'Many engineering teams actually adopt a clean split architecture: keep PostHog inside authenticated heavy SaaS workspaces (`/app/`) if session replay is critical, while serving PrismUV’s 3.9 KB optical script across public acquisition pages for pure human attribution, AI crawler telemetry, and CWV protection.',
        ],
      },
      {
        heading: 'PostgreSQL 17 simplicity vs. managing ClickHouse & Kafka clusters',
        paragraphs: [
          'Self-hosting full PostHog infrastructure demands substantial RAM for ClickHouse, Kafka, ZooKeeper, and object storage pipelines. PrismUV runs comfortably on a single lightweight $5–$12 VPS backed by PostgreSQL 17 with daily rotating hashed IPs and zero data-warehouse maintenance.',
        ],
      },
    ],
    migrationSnippetTitle: 'Drop 3.9 KB PrismUV on public SEO pages while keeping PostHog only inside /app',
    migrationSnippet: `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js" data-release="v1.0.0"></script>`,
    faqs: [
      {
        qEn: 'Should I replace PostHog everywhere or run a hybrid setup?',
        qZh: '我应该完全替换掉 PostHog，还是公开页与后台混合使用？',
        aEn: 'Both work seamlessly: run PrismUV everywhere on lean SaaS/tool sites, or keep PostHog purely inside complex logged-in `/app/` flows while serving PrismUV’s 3.9 KB script across public SEO landing pages.',
        aZh: '如果站点不需要视频录屏可直接全站使用 PrismUV；如果需要复杂后台用户录屏，常见最佳实践是公开 SEO 页用 3.9 KB PrismUV，深水区产品后台保留 PostHog。',
      },
      {
        qEn: 'Does PrismUV support product conversion funnels and custom events without PostHog?',
        qZh: '不用 PostHog 的话，PrismUV 本身支持多步转化漏斗和自定义事件吗？',
        aEn: 'Yes. Trigger any custom milestone with `window.pvuv?.("event", "tool_run_success")` and build multi-step conversion funnels across Clean Human sessions only.',
        aZh: '完全支持，通过 `window.pvuv?.("event", "事件名")` 上报即可在控制台创建只基于干净人类流量的多步漏斗。',
      },
      {
        qEn: 'How much server RAM does self-hosted PrismUV require compared to PostHog?',
        qZh: '相比动辄需要大内存集群的 PostHog，自托管 PrismUV 对服务器硬件要求多低？',
        aEn: 'PrismUV runs on standard FastAPI + Next.js + PostgreSQL 17 containers—operating reliably inside 1–2 GB RAM VPS nodes instead of heavy ClickHouse clusters.',
        aZh: '基于标准 FastAPI + PostgreSQL 17，轻量云主机（1–2 GB 内存）即可流畅运行，远低于 ClickHouse + Kafka 体系。',
      },
      {
        qEn: 'Can Cursor or Claude Code query PrismUV directly like a product assistant?',
        qZh: '能像产品助手一样用 Claude Code 或 Cursor 直接问 PrismUV 数据吗？',
        aEn: 'Yes. `prismuv-mcp` exposes 36 analytics, error, keyword, GEO, and RPV tools natively via Model Context Protocol.',
        aZh: '支持，通过 `npx -y prismuv-mcp` 即可把 36 个查询与诊断工具直接暴露给 AI IDE。',
      },
      {
        qEn: 'Does PrismUV support signed Stripe and Creem payment webhooks?',
        qZh: 'PrismUV 能直接对齐 Stripe 与 Creem 后台账单吗？',
        aEn: 'Yes, automatically matching checkout `metadata.prism_vid` to visitor funnels and deducting refunds in Net RPV.',
        aZh: '原生支持，通过 `metadata.prism_vid` 自动对应进站路径并净扣除退款计算 RPV。',
      },
      {
        qEn: 'Does PrismUV track feature clicks without manual code instrumentation?',
        qZh: '除基础 PV 外还采集哪些开箱即用指标？',
        aEn: 'Pageviews, scroll/time exit leaves, outbound clicks, file downloads, UTM breakdowns, Core Web Vitals (`LCP`/`INP`/`CLS`), and release-tagged JS errors are captured automatically.',
        aZh: '开箱即采集出站点击、文件下载、UTM 来源、P75 Core Web Vitals 与按版本归类的 JS 崩溃。',
      },
    ],
  },
  {
    slug: 'cloudflare-web-analytics',
    competitorName: 'Cloudflare Web Analytics',
    metaTitle: 'Cloudflare Web Analytics Alternative: PrismUV Comparison',
    metaDescription:
      'Compare PrismUV vs Cloudflare Web Analytics: why builders upgrade for AdSense bot isolation, conversion funnels, AI crawlers, RPV & MCP tools.',
    badge: 'Comparison · Basic Beacon vs Full Growth Observatory',
    h1Title: 'Cloudflare Web Analytics Alternative: Upgrading Beyond Basic Free Beacons',
    executiveVerdict:
      'Cloudflare Web Analytics is an ultra-simple free beacon when you already sit on Cloudflare DNS and need only rough top-level pageviews and Core Web Vitals. Upgrade to PrismUV when you need custom conversion funnels, UTM & Search Console attribution, headless bot vs. AdSense IVT separation, OAI-SearchBot/ClaudeBot crawl telemetry, Creem/Stripe Net RPV, or programmable MCP access.',
    whenCompetitorWins: [
      'You strictly need a zero-effort high-level traffic counter included free inside Cloudflare’s dashboard.',
      'You never track custom conversion goals, multi-step funnels, UTM ROI, AI crawlers, or payment revenue.',
    ],
    whenPrismuvWins: [
      'You want custom events, multi-step funnels, file downloads, outbound clicks, and full UTM breakdowns.',
      'You want to protect Google AdSense revenue via 300ms Fail-Open IVT checks (`/t/v`) and expose headless datacenter crawlers separately.',
      'You want first-party Cloudflare Workers edge crawler logging (`/t/edge`) capturing GPTBot, OAI-SearchBot, and ClaudeBot alongside GSC & GEO audits.',
    ],
    comparisonRows: [
      ['Custom Events & Funnels', 'Full custom events, Goals & multi-step Clean Funnels', 'No custom goal funnels or event property queries'],
      ['AI Crawler Path Telemetry', 'Logs `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot` via Worker `/t/edge`', 'Aggregated Cloudflare Security stats only; zero funnel link'],
      ['3-Layer Bot & AdGuard', 'Separates Clean Human vs Bot + pre-bid `/t/v` AdSense guard', 'No pre-bid AdSense protection or IVT simulation'],
      ['GSC, GEO Audit & AIO Checks', 'Integrated Search Console + 50-page Sitemap GEO Audit', 'Not included'],
      ['Creem / Stripe Net RPV', 'Verified refund-adjusted USD RPV per source & page', 'Not supported'],
      ['Self-Host & Open API / MCP', 'Full REST API, CSV export, MIT self-host & 36 MCP tools', 'Limited dashboard exports; closed backend'],
    ],
    deepSections: [
      {
        heading: 'Turning Cloudflare Workers from passive proxy into an AI & Revenue Observatory',
        paragraphs: [
          'If your site already deploys behind Cloudflare Pages or Cloudflare Workers, PrismUV plugs directly into your existing edge workflow: deploy our lightweight `/_t/*` first-party route handler inside your Worker to forward non-blocking `/t/edge` AI crawler telemetry via `ctx.waitUntil()`, keep zero-cookie frontend tracking safe from third-party script blockers, and enforce public edge HTML caching for instant TTFB.',
        ],
      },
      {
        heading: 'Closing the attribution gap that free counters leave open',
        paragraphs: [
          'Free beacons tell you how many hits landed on `/tools/my-calculator`, but cannot tell you whether those hits came from high-intent ChatGPT Search buyers or automated scraper ASNs—nor which page drove real paid checkouts after refunds. PrismUV bridges traffic quality, AI discovery, technical GEO audits, and Net RPV in one lightweight layer.',
        ],
      },
    ],
    migrationSnippetTitle: 'Connect PrismUV directly via Cloudflare Worker first-party proxy (`/_t/*`)',
    migrationSnippet: `<script defer src="https://yourdomain.com/_t/f.js" data-site="YOUR_SITE_ID"></script>`,
    faqs: [
      {
        qEn: 'Can I keep using Cloudflare Proxy/CDN while switching analytics to PrismUV?',
        qZh: '我继续把网站托管在 Cloudflare 上，能无缝配合 PrismUV 吗？',
        aEn: 'Yes—in fact PrismUV works best on Cloudflare! Turn on our edge HTML Cache Rule and optional `/_t/*` Worker proxy to measure both humans and edge AI crawlers cleanly.',
        aZh: '当然，而且两者是绝佳拍档！开启 Cloudflare 边缘缓存与可选 `/_t/*` Worker 代理后，既提速又能毫秒级抓出全部 AI 爬虫记录。',
      },
      {
        qEn: 'Why do Cloudflare Analytics numbers often differ sharply from Google Analytics or PrismUV?',
        qZh: '为什么 Cloudflare 后台看到的访问量总是比 GA 或 PrismUV 高出一截？',
        aEn: 'Cloudflare HTTP Traffic stats count every raw edge request (including assets, bots, and background prefetches), whereas PrismUV isolates verified human JS sessions into Clean Human UV cleanly.',
        aZh: 'Cloudflare 边缘统计包含大量原始请求、静态资源与未过滤爬虫；PrismUV 则专门通过三层评分剔除自动化流量，还原真人数据。',
      },
      {
        qEn: 'Does PrismUV measure Core Web Vitals like Cloudflare Web Analytics?',
        qZh: '替换之后，还能继续看到 LCP、INP、CLS 等 Core Web Vitals 指标吗？',
        aEn: 'Yes. The 3.9 KB script tracks real visitor P75 LCP, INP, and CLS grouped alongside release JS errors and AdGuard metrics.',
        aZh: '可以，3.9 KB 单文件自动上报真人 P75 LCP、INP 与 CLS。',
      },
      {
        qEn: 'Is there a free plan if I upgrade from Cloudflare Web Analytics?',
        qZh: '从 Cloudflare 自带统计切过来需要一上来就付费吗？',
        aEn: 'Cloud Free starts at $0/month (3 sites, 100k events/mo), and the MIT open-source Docker edition is $0 forever for unlimited sites.',
        aZh: '无需先付费：云端免费版（3 站点/10 万事件）永久 $0，MIT 自部署亦永久开源免费。',
      },
      {
        qEn: 'How do I inspect step-by-step Cloudflare Worker /_t setup code?',
        qZh: '哪里能看 Cloudflare Worker 挂载 `/_t/*` 第一方代理的完整代码？',
        aEn: 'Follow our copy-paste `/integrations/cloudflare-workers` setup guide covering `ctx.waitUntil`, `PRISMUV_EDGE_SECRET`, and `Claude-SearchBot` logging.',
        aZh: '直接查阅我们的 `/integrations/cloudflare-workers` 专题接入指南即可一键复制生产级代码。',
      },
      {
        qEn: 'Can I query PrismUV reports via REST API or AI coding assistants?',
        qZh: '支持通过 API 或编程 Agent 查询统计报表吗？',
        aEn: 'Yes, via scoped Bearer REST API (`/openapi.json`) or 36 native MCP tools (`npx -y prismuv-mcp`).',
        aZh: '支持标准 Bearer REST API 与 36 项官方 MCP 工具调用。',
      },
    ],
  },
];

export const VS_COMPARISONS_BY_SLUG: Record<string, VsComparisonSpec> = Object.fromEntries(
  VS_COMPARISONS.map((v) => [v.slug, v])
);
