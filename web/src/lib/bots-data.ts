import type { PublicFaqItem } from '@/components/PublicDarkShell';

export interface AiBotProfile {
  slug: string;
  name: string;
  operator: string;
  category: 'ai_search' | 'ai_training';
  categoryLabel: string;
  userAgentToken: string;
  sampleUserAgent: string;
  officialDocsUrl: string;
  ipVerification: string;
  respectsRobotsTxt: string;
  searchVisibilityImpact: string;
  recommendedPolicy: 'allow' | 'conditional' | 'block';
  recommendedLabel: string;
  metaTitle: string;
  metaDescription: string;
  h1Title: string;
  executiveSummary: string;
  behaviorNotes: string[];
  comparisonRows: [string, string, string][];
  robotsAllowSnippet: string;
  robotsBlockSnippet: string;
  cloudflareWafSnippet: string;
  edgeTrackingNote: string;
  relatedSlugs: string[];
  faqs: PublicFaqItem[];
}

export const AI_BOTS: AiBotProfile[] = [
  {
    slug: 'oai-searchbot',
    name: 'OAI-SearchBot',
    operator: 'OpenAI',
    category: 'ai_search',
    categoryLabel: 'AI Search & Citation Retrieval',
    userAgentToken: 'OAI-SearchBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
    officialDocsUrl: 'https://platform.openai.com/docs/bots',
    ipVerification: 'Published OpenAI JSON CIDR ranges (searchbot.json) with reverse/forward DNS verification.',
    respectsRobotsTxt: 'Yes — honors User-agent: OAI-SearchBot and wildcard (*) Allow/Disallow rules independently of GPTBot.',
    searchVisibilityImpact: 'High — directly powers site link citations and product discovery inside ChatGPT Search results.',
    recommendedPolicy: 'allow',
    recommendedLabel: 'Allow on Public Pages',
    metaTitle: 'OAI-SearchBot Crawler Guide: robots.txt, IPs & GEO',
    metaDescription:
      'Allow OAI-SearchBot safely without enabling model training. Official OpenAI IP ranges, robots.txt snippets, Cloudflare WAF rules, and edge logs.',
    h1Title: 'OAI-SearchBot User-Agent: ChatGPT Search Indexing, IP Ranges & robots.txt Guide',
    executiveSummary:
      'OAI-SearchBot is OpenAI’s dedicated search-indexing crawler for ChatGPT Search. Blocking OAI-SearchBot prevents your documentation, tools, and pricing pages from surfacing as live clickable citations in ChatGPT answers, even when GPTBot (model training) is disallowed.',
    behaviorNotes: [
      'OpenAI intentionally separates search retrieval (`OAI-SearchBot`) from foundation model pre-training (`GPTBot`). Publishers who disallow `GPTBot` in `robots.txt` while keeping `OAI-SearchBot` allowed preserve brand visibility and referral traffic inside ChatGPT Search without contributing content to offline training weights.',
      'In production edge telemetry, OAI-SearchBot prioritizes clean non-JS server-rendered HTML, canonical `/llms.txt` route maps, valid XML sitemaps, and standalone JSON-LD metadata. Slow origin TTFB (>1,000 ms) or interstitial Cloudflare Managed Challenges routinely drop citation eligibility before page content is parsed.',
      'Verify genuine OAI-SearchBot requests at the CDN or gateway layer against OpenAI’s published `searchbot.json` CIDR ranges rather than trusting the `User-Agent` header alone. Scrapers spoofing OAI-SearchBot from unverified residential or hosting ASNs can be filtered by Cloudflare Bot Management or custom ASN rules.',
    ],
    comparisonRows: [
      ['Primary Role', 'ChatGPT Search citation discovery & link indexing', 'Unlike GPTBot, never triggers foundation pre-training runs'],
      ['robots.txt Inheritance', 'Follows OAI-SearchBot block first, falls back to *', 'Requires up to 24h after robots.txt change to propagate'],
      ['HTML / JS Handling', 'Optimized for fast initial SSR HTML & Markdown endpoints', 'Keep key tables, FAQs & /llms.txt free of client-only gates'],
      ['AdSense / Ad Safety', 'Edge crawler — does not execute human ad viewability loops', 'Isolate from ad impressions via server/edge crawler separation'],
    ],
    robotsAllowSnippet: `User-agent: OAI-SearchBot\nAllow: /\nAllow: /llms.txt\nAllow: /llms-full.txt\nAllow: /sitemap.xml\nDisallow: /app/\nDisallow: /login`,
    robotsBlockSnippet: `User-agent: OAI-SearchBot\nDisallow: /`,
    cloudflareWafSnippet: `# Cloudflare WAF Skip Rule for Verified OpenAI SearchBot\n(http.user_agent contains "OAI-SearchBot" and cf.client.bot)`,
    edgeTrackingNote:
      'Connect your Next.js middleware or Cloudflare Worker `/t/edge` endpoint to log every OAI-SearchBot hit path, HTTP status code, and latency inside PrismUV AI Crawler Observatory.',
    relatedSlugs: ['gptbot', 'chatgpt-user', 'claude-searchbot', 'perplexitybot'],
    faqs: [
      {
        qEn: 'Does allowing OAI-SearchBot feed OpenAI model training data?',
        qZh: '放行 OAI-SearchBot 会把网页内容拿去训练 OpenAI 大模型吗？',
        aEn: 'No. OpenAI operates OAI-SearchBot strictly for ChatGPT Search discovery and link attribution, separate from GPTBot used for foundation model training.',
        aZh: '不会。OpenAI 将用于 ChatGPT 搜索与引用展示的 OAI-SearchBot 与用于大模型预训练的 GPTBot 明确拆分开，两者在 robots.txt 中可独立控制。',
      },
      {
        qEn: 'How long does ChatGPT Search take to pick up robots.txt changes for OAI-SearchBot?',
        qZh: '修改 robots.txt 放行 OAI-SearchBot 后，ChatGPT Search 多久生效？',
        aEn: 'OpenAI documentation notes approximately 24 hours for crawler systems to refresh robots.txt policies. Submitting updated URLs via IndexNow also accelerates Bing-backed retrieval.',
        aZh: '通常约 24 小时内刷新规则生效，配合 Bing IndexNow 主动推送可进一步加速检索发现。',
      },
      {
        qEn: 'Should OAI-SearchBot bypass Cloudflare Managed Challenges?',
        qZh: 'Cloudflare WAF 是否应该对 OAI-SearchBot 放行？',
        aEn: 'Yes, for verified OpenAI search IP ranges (`cf.client.bot`). Non-browser search crawlers cannot solve interactive Turnstile or JS challenges and will drop pages from index.',
        aZh: '建议对已验证的官方搜索引擎爬虫节点跳过 JS 质询与 Turnstile，否则爬虫拿不到正文会直接丢弃索引。',
      },
      {
        qEn: 'How do I verify an incoming OAI-SearchBot request is not spoofed?',
        qZh: '如何防止恶意采集器伪造 OAI-SearchBot UA？',
        aEn: 'Validate source IPs against OpenAI’s official published `searchbot.json` CIDR ranges and Cloudflare Verified Bot flags before granting WAF exemptions.',
        aZh: '不要只看 User-Agent，应在网关或 Cloudflare 中校验 OpenAI 官方公开的 `searchbot.json` IP 段或已验证爬虫标签。',
      },
      {
        qEn: 'How can I track which URLs OAI-SearchBot crawls on my domain?',
        qZh: '怎样实时监控 OAI-SearchBot 到底抓取了哪些页面与状态码？',
        aEn: 'Forward server or edge User-Agent logs to `/t/edge` (built into PrismUV Next.js & Cloudflare Workers recipes) to visualize exact crawled paths alongside human ChatGPT referral UV.',
        aZh: '在 Next.js 中间件或 Cloudflare Worker 将抓取请求异步发往 PrismUV `/t/edge`，即可按路径、状态码实时看板跟踪。',
      },
    ],
  },
  {
    slug: 'gptbot',
    name: 'GPTBot',
    operator: 'OpenAI',
    category: 'ai_training',
    categoryLabel: 'Foundation Model Training',
    userAgentToken: 'GPTBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
    officialDocsUrl: 'https://platform.openai.com/docs/bots',
    ipVerification: 'Published OpenAI `gptbot.json` IPv4 CIDR ranges.',
    respectsRobotsTxt: 'Yes — responds immediately to `User-agent: GPTBot` Disallow directives.',
    searchVisibilityImpact: 'Low for live search (handled by OAI-SearchBot), moderate for long-term parametric brand recall.',
    recommendedPolicy: 'conditional',
    recommendedLabel: 'Allow Docs / Control Proprietary Content',
    metaTitle: 'GPTBot Crawler Explained: robots.txt, Opt-Out & WAF',
    metaDescription:
      'Control OpenAI GPTBot without blocking ChatGPT Search (OAI-SearchBot). Includes verified gptbot.json IP checks, robots.txt templates, and WAF rules.',
    h1Title: 'GPTBot User-Agent: Controlling OpenAI Training Crawls Without Losing Search Citations',
    executiveSummary:
      'GPTBot is OpenAI’s foundation-model corpus crawler. Disallowing GPTBot opts future OpenAI model training runs out of your pages without harming live ChatGPT Search citations—as long as OAI-SearchBot and Bingbot stay explicitly allowed.',
    behaviorNotes: [
      'Many publishers accidentally wipe out their ChatGPT Search traffic when turning on generic CDN "Block All AI Crawlers" switches because those toggles block OAI-SearchBot and ChatGPT-User alongside GPTBot.',
      'For open-source tools, public documentation hubs, and SaaS marketing pages, allowing GPTBot increases parametric brand recognition inside future base models. Conversely, paywalled publishers or proprietary datasets often disallow GPTBot selectively while welcoming search retrievers.',
      'Because GPTBot ignores JavaScript-only tracking beacons, edge middleware or Cloudflare Worker reporting (`/t/edge`) is required to measure real crawl volume and spot bandwidth spikes across noisy query parameters.',
    ],
    comparisonRows: [
      ['Primary Role', 'Foundation model training & safety filtering dataset collection', 'Separate from live OAI-SearchBot web search index'],
      ['Selective Disallow', 'Block `/member/` or `/private/` while allowing `/docs/`', 'Fine-grained path control beats sitewide IP blocks'],
      ['Bandwidth Impact', 'Bursty periodic sweeps across full sitemap & internal links', 'Serve cached edge HTML (`s-maxage=86400`) to protect origin CPU'],
      ['Analytics Isolation', 'Zero human intent or ad viewability', 'Log solely under `ai_training` bucket in PrismUV'],
    ],
    robotsAllowSnippet: `User-agent: GPTBot\nAllow: /\nDisallow: /app/\nDisallow: /private/`,
    robotsBlockSnippet: `User-agent: GPTBot\nDisallow: /\n\n# Keep live ChatGPT Search active:\nUser-agent: OAI-SearchBot\nAllow: /`,
    cloudflareWafSnippet: `# Rate-limit uncached GPTBot bursts above 60 req/min while allowing search bots\n(http.user_agent contains "GPTBot")`,
    edgeTrackingNote:
      'PrismUV classifies `GPTBot` automatically under `ai_training` separately from `OAI-SearchBot` (`ai_search`), preventing training sweeps from diluting real search-crawl conversion ratios.',
    relatedSlugs: ['oai-searchbot', 'chatgpt-user', 'google-extended', 'claudebot'],
    faqs: [
      {
        qEn: 'If I block GPTBot, will my site disappear from ChatGPT Search?',
        qZh: '如果在 robots.txt 禁止 GPTBot，站点会从 ChatGPT Search 消失吗？',
        aEn: 'No, provided OAI-SearchBot and ChatGPT-User remain allowed in robots.txt and are not challenged by Cloudflare WAF.',
        aZh: '不会，只要保留 OAI-SearchBot 和 ChatGPT-User 放行，实时搜索检索与引用不受影响。',
      },
      {
        qEn: 'Can I allow GPTBot only on public documentation pages?',
        qZh: '能不能只放行文档页给 GPTBot，同时屏蔽定价/内页目录？',
        aEn: 'Yes. Specify `Allow: /docs/` and `Disallow: /` or target specific prefixes under `User-agent: GPTBot`.',
        aZh: '可以，在 `User-agent: GPTBot` 段落内通过路径级 `Allow:` 与 `Disallow:` 精细控制。',
      },
      {
        qEn: 'Why should edge HTML cache stay enabled for GPTBot?',
        qZh: '为什么建议配合边缘 HTML 缓存来应对 GPTBot 抓取？',
        aEn: 'Cached responses serve directly from CDN POPs in <50ms, protecting SSR Node/origin workers when deep crawls sweep dozens of URLs simultaneously.',
        aZh: '开启边缘静态 HTML 缓存后，高频并发抓取直接由 CDN 节点响应，不会压垮源站 SSR 服务。',
      },
      {
        qEn: 'Does GPTBot execute third-party JavaScript like AdSense or gtag.js?',
        qZh: 'GPTBot 会触发客户端 JS 统计或广告标签吗？',
        aEn: 'Standard GPTBot fetches raw HTTP documents without rendering browser ads, so edge middleware logging is the reliable way to audit crawl counts.',
        aZh: 'GPTBot 通常只抓取原始 HTML 而非完整广告脚本，因此通过边缘中间件记录最准确。',
      },
      {
        qEn: 'How can I test my GPTBot robots.txt rule live right now?',
        qZh: '怎样立刻检查线上 robots.txt 是否正确放行或屏蔽 GPTBot？',
        aEn: 'Paste your domain into PrismUV’s free `/robots-txt-ai-checker` to verify live HTTP status and rule inheritance across 12 bots in seconds.',
        aZh: '打开免费工具 `/robots-txt-ai-checker` 输入网址即可实测 12 大主流 AI 爬虫规则。',
      },
    ],
  },
  {
    slug: 'chatgpt-user',
    name: 'ChatGPT-User',
    operator: 'OpenAI',
    category: 'ai_search',
    categoryLabel: 'On-Demand User Retrieval',
    userAgentToken: 'ChatGPT-User',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
    officialDocsUrl: 'https://platform.openai.com/docs/bots',
    ipVerification: 'Published OpenAI `chatgpt-user.json` CIDR ranges.',
    respectsRobotsTxt: 'Operates on user-initiated fetches; check OpenAI bot docs for robots.txt and rate compliance.',
    searchVisibilityImpact: 'High — triggered when an active ChatGPT user clicks or asks ChatGPT to read a specific URL live.',
    recommendedPolicy: 'allow',
    recommendedLabel: 'Allow Fast Direct Fetch',
    metaTitle: 'ChatGPT-User Bot Guide: Real-Time Fetches & Speed',
    metaDescription:
      'Understand OpenAI ChatGPT-User live browsing fetches, timeout budgets, robots.txt handling, and how fast SSR + /llms.txt boost answer accuracy.',
    h1Title: 'ChatGPT-User Agent: How Real-Time ChatGPT Link Browsing Reads Your Pages',
    executiveSummary:
      'ChatGPT-User fires on demand when a ChatGPT user pastes your URL or triggers live browsing/Custom GPT actions. Because a human user is waiting in real time, slow TTFB (>2s), heavy client-side hydration, or CDN challenges cause immediate read timeouts.',
    behaviorNotes: [
      'Unlike scheduled indexers, ChatGPT-User spikes directly correlate with real user interest—when someone asks ChatGPT to summarize your pricing tiers, verify documentation, or compare your tool against an alternative.',
      'Edge latency matters enormously here. Static or edge-cached HTML under 200 ms plus machine-readable `/llms.txt` and `/pricing.md` files ensure ChatGPT-User captures exact specs before aborting on timeout.',
      'Note that ChatGPT-User typically precedes downstream clicks into your landing page carrying `utm_source=chatgpt.com` or HTTP referrers from `chatgpt.com`.',
    ],
    comparisonRows: [
      ['Trigger Source', 'Live human prompt or URL inspection in ChatGPT', 'Direct real-time indicator of brand consideration'],
      ['Latency Sensitivity', 'Very high — human waiting on interactive answer', 'Keep Cloudflare Edge HTML caching enabled (`< 150ms` TTFB)'],
      ['Payload Preference', 'Clean SSR HTML body + Markdown links (`/llms.txt`)', 'Avoid empty SPA skeletons or cookie-wall modals'],
      ['Downstream Signal', 'Often followed by `chatgpt.com` human referral click', 'Track both ends together in PrismUV Observatory'],
    ],
    robotsAllowSnippet: `User-agent: ChatGPT-User\nAllow: /\nAllow: /pricing.md\nAllow: /llms.txt\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: ChatGPT-User\nDisallow: /`,
    cloudflareWafSnippet: `# Allow Verified ChatGPT-User Egress IPs (no interactive JS challenge)\n(http.user_agent contains "ChatGPT-User" and cf.client.bot)`,
    edgeTrackingNote:
      'Pairing `/t/edge` captures of `ChatGPT-User` with frontend `chatgpt.com` referral sessions shows your exact prompt-fetch to human-click conversion ratio.',
    relatedSlugs: ['oai-searchbot', 'claude-user', 'perplexitybot', 'gptbot'],
    faqs: [
      {
        qEn: 'What is the difference between OAI-SearchBot and ChatGPT-User?',
        qZh: 'OAI-SearchBot 与 ChatGPT-User 有什么区别？',
        aEn: 'OAI-SearchBot crawls proactively to build the ChatGPT Search index, while ChatGPT-User fetches specific URLs live when triggered by a user prompt or Custom GPT.',
        aZh: 'OAI-SearchBot 负责定时建立搜索索引；ChatGPT-User 则是用户提问或贴入链接时实时拉取目标网页。',
      },
      {
        qEn: 'Does ChatGPT-User run client-side React or Vue hydration?',
        qZh: 'ChatGPT-User 会等待页面执行完前端 React/Vue 渲染再读内容吗？',
        aEn: 'Real-time fetchers prioritize fast direct HTML or Markdown extraction, so key pricing tables and comparison claims should always render cleanly in SSR HTML.',
        aZh: '实时拉取通常依赖快速直出的 HTML 或 Markdown 文本，因此价格表与核心能力务必在服务端 SSR 中直接渲染输出。',
      },
      {
        qEn: 'Why do ChatGPT-User spikes predict future referral traffic?',
        qZh: '为什么 ChatGPT-User 抓得勤通常预示后续真人引流？',
        aEn: 'Each ChatGPT-User fetch reflects an active user researching or validating your URL inside an LLM conversation right before clicking source citations.',
        aZh: '每次 ChatGPT-User 抓取都代表当时正有真实用户让 AI 评估或对比你的产品，随后极易点击来源链接进站。',
      },
      {
        qEn: 'Can I serve Markdown cleanly when ChatGPT-User inspects docs?',
        qZh: '可以专门提供给 ChatGPT-User 读取的精简 Markdown 文档吗？',
        aEn: 'Yes. Linking `/llms.txt`, `/llms-full.txt`, and `/pricing.md` in HTML `<head>` gives live fetchers concise verified facts without HTML chrome noise.',
        aZh: '可以，在页面 `<head>` 暴露 `/llms.txt` 与 `/pricing.md` 可让实时读取准确无歧义。',
      },
      {
        qEn: 'Should ChatGPT-User be counted in human Unique Visitors?',
        qZh: 'ChatGPT-User 应该计入人类 UV（独立访客）吗？',
        aEn: 'Never. PrismUV keeps automated fetcher traffic isolated under AI Crawler reports so conversion rates and AdSense RPM remain unpolluted.',
        aZh: '绝不能混入人类 UV。PrismUV 将其单列于 AI 爬虫维度，只把真正点击链接进站的访客算作 AI 引流。',
      },
    ],
  },
  {
    slug: 'claudebot',
    name: 'ClaudeBot',
    operator: 'Anthropic',
    category: 'ai_search',
    categoryLabel: 'AI Search & Indexing',
    userAgentToken: 'ClaudeBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    officialDocsUrl: 'https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-it',
    ipVerification: 'Reverse DNS & Cloudflare Verified Bot directory.',
    respectsRobotsTxt: 'Yes — honors standard `User-agent: ClaudeBot` and Crawl-delay directives.',
    searchVisibilityImpact: 'High — primary web crawler supporting Claude search retrieval & Anthropic indexing.',
    recommendedPolicy: 'allow',
    recommendedLabel: 'Allow Public Docs & Guides',
    metaTitle: 'ClaudeBot Crawler Guide: robots.txt, Crawl-Delay & WAF',
    metaDescription:
      'Manage Anthropic ClaudeBot safely with robots.txt allow/disallow rules, Crawl-delay throttling, Cloudflare Verified Bot skips, and edge logs.',
    h1Title: 'ClaudeBot Crawler: Anthropic robots.txt Policy, Crawl-Delay & WAF Configuration',
    executiveSummary:
      'ClaudeBot is Anthropic’s primary web crawler alongside specialized search tokens (`Claude-SearchBot`, `Claude-User`). Unlike some aggressive scrapers, ClaudeBot honors explicit `Crawl-delay` directives in `robots.txt` while indexing public content for Claude responses.',
    behaviorNotes: [
      'Anthropic operates three distinct tokens worth separating in analytics and access control: `ClaudeBot` (general web indexing), `Claude-SearchBot` (search index retrieval), and `Claude-User` (interactive user-driven page fetches).',
      'If ClaudeBot hits uncached SSR endpoints aggressively, add a polite `Crawl-delay: 2` directive alongside Cloudflare Edge HTML caching rather than slamming `Disallow: /` sitewide—preserving inclusion inside Claude’s live search answers.',
      'Ensure `/llms.txt` and JSON-LD blocks appear directly in initial SSR HTML because Claude’s retrieval pipeline reads lightweight markup reliably.',
    ],
    comparisonRows: [
      ['Crawl-delay Support', 'Honors `Crawl-delay` in robots.txt', 'Use `Crawl-delay: 2` if origin runs tight CPU quotas'],
      ['Companion Agents', '`Claude-SearchBot` & `Claude-User`', 'Allow search agents if you only intend to block `ClaudeBot`'],
      ['Content Format', 'Excels on clean semantic HTML & Markdown manifests', 'Pair `/llms.txt` `<link rel="alternate">` tags in `<head>`'],
      ['PrismUV Tracking', 'Auto-classified as `ai_search` via `/t/edge`', 'Full path + country breakdown without client cookies'],
    ],
    robotsAllowSnippet: `User-agent: ClaudeBot\nAllow: /\nCrawl-delay: 2\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: ClaudeBot\nDisallow: /\n\n# Optional: keep live search retrieval active\nUser-agent: Claude-SearchBot\nAllow: /`,
    cloudflareWafSnippet: `# Cloudflare Verified Bot rule for Anthropic ClaudeBot\n(http.user_agent contains "ClaudeBot" and cf.client.bot)`,
    edgeTrackingNote:
      'PrismUV separates `ClaudeBot`, `Claude-SearchBot`, and `Claude-User` into distinct named lines inside your site AI Crawler Observatory.',
    relatedSlugs: ['claude-searchbot', 'claude-user', 'oai-searchbot', 'perplexitybot'],
    faqs: [
      {
        qEn: 'What are the differences between ClaudeBot, Claude-SearchBot, and Claude-User?',
        qZh: 'ClaudeBot、Claude-SearchBot 和 Claude-User 有什么区别？',
        aEn: 'ClaudeBot handles broad Anthropic web indexing, Claude-SearchBot indexes strictly for Claude Search quality, and Claude-User fetches pages on behalf of active Claude users.',
        aZh: 'ClaudeBot 用于通用网页抓取，Claude-SearchBot 专注搜索索引构建，Claude-User 则是用户对话触发的即时抓取。',
      },
      {
        qEn: 'Does ClaudeBot respect Crawl-delay in robots.txt?',
        qZh: 'ClaudeBot 会遵守 robots.txt 中的 Crawl-delay 吗？',
        aEn: 'Yes. Adding `Crawl-delay: 2` or `5` slows aggressive sweep cadence without forfeiting visibility inside Anthropic’s search systems.',
        aZh: '是的，添加 `Crawl-delay: 2` 可有效降低并发压力，同时保留收录资格。',
      },
      {
        qEn: 'Why did my analytics show zero ClaudeBot hits before adding /t/edge?',
        qZh: '为什么接入前端 JS 后却看不到 ClaudeBot 抓取记录？',
        aEn: 'ClaudeBot typically reads raw HTTP documents without executing client analytics scripts. Edge middleware or Cloudflare Worker `/t/edge` forwarding is required.',
        aZh: '因为 ClaudeBot 默认不执行前端统计 JS，必须通过 Next.js 中间件或 Cloudflare Worker 在服务端向 `/t/edge` 上报。',
      },
      {
        qEn: 'Can blocking ClaudeBot accidentally block Claude.ai referrals?',
        qZh: '全部拦截 Anthropic 爬虫会影响 Claude.ai 引流吗？',
        aEn: 'Yes. Sites blocked from search indexing rarely appear as cited sources with clickable `claude.ai` referral links in user answers.',
        aZh: '会。一旦页面在搜索索引与实时读取中被拦截，Claude 回答中就很难附带你的原文引用链接。',
      },
      {
        qEn: 'Does PrismUV’s /robots-txt-ai-checker test ClaudeBot automatically?',
        qZh: 'PrismUV 免费工具是否默认检测 ClaudeBot 状态？',
        aEn: 'Yes. Both `/geo-audit` and `/robots-txt-ai-checker` audit ClaudeBot and Claude-SearchBot permissions automatically on any public domain.',
        aZh: '是的，`/geo-audit` 与 `/robots-txt-ai-checker` 均实时验证 ClaudeBot 与 Claude-SearchBot 放行策略。',
      },
    ],
  },
  {
    slug: 'claude-searchbot',
    name: 'Claude-SearchBot',
    operator: 'Anthropic',
    category: 'ai_search',
    categoryLabel: 'AI Search & Retrieval',
    userAgentToken: 'Claude-SearchBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +searchbot@anthropic.com)',
    officialDocsUrl: 'https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-it',
    ipVerification: 'Anthropic published IP checks & Cloudflare Verified AI search taxonomy.',
    respectsRobotsTxt: 'Yes — honors `User-agent: Claude-SearchBot` directives independently.',
    searchVisibilityImpact: 'High — directly feeds Claude Web Search answer citations and source snippets.',
    recommendedPolicy: 'allow',
    recommendedLabel: 'Allow on Public Pages',
    metaTitle: 'Claude-SearchBot Guide: Allow Claude Search Safely',
    metaDescription:
      'Allow Anthropic Claude-SearchBot in robots.txt and Cloudflare WAF to rank in Claude Web Search citations while keeping edge crawler visibility.',
    h1Title: 'Claude-SearchBot User-Agent: Dedicated Claude Web Search Crawler Guide',
    executiveSummary:
      'Claude-SearchBot is Anthropic’s dedicated web search indexing bot powering cited live answers inside Claude. Allowing Claude-SearchBot ensures developers, buyers, and researchers discover your tools inside Claude without granting blanket permission to every third-party scraper.',
    behaviorNotes: [
      'Just like OpenAI separates `OAI-SearchBot` from `GPTBot`, Anthropic distinguishes `Claude-SearchBot` (search quality & URL citations) from general corpus collection. Always inspect custom CDN WAF rules to make sure security expressions do not accidentally catch `Claude-SearchBot`.',
      'Make sure your comparison pages (`/vs/*`), documentation (`/docs`), and tool hubs return clean HTTP 200 status codes without soft-404 text or Cloudflare Bot Fight Mode JS challenges.',
      'Edge crawler analytics should treat `Claude-SearchBot` as a first-class `ai_search` signal—never collapsing it into generic `Unknown Bot` logs.',
    ],
    comparisonRows: [
      ['Mission', 'Build fresh citation index for Claude Web Search', 'Keep docs, pricing, and tools explicitly allowed'],
      ['GEO Priority', 'High — extracts clean headings, tables & `<title>` metadata', 'Short `<title>` (<=60 chars) + standalone JSON-LD shine here'],
      ['Middleware Detection', 'Check case-insensitive substring `claude-searchbot`', 'Often missed by outdated 2024 analytics bot regexes'],
      ['Referral Attribution', 'Drives clickable source referrals from `claude.ai`', 'Attributed natively inside PrismUV AI Referral metrics'],
    ],
    robotsAllowSnippet: `User-agent: Claude-SearchBot\nAllow: /\nAllow: /llms.txt\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: Claude-SearchBot\nDisallow: /`,
    cloudflareWafSnippet: `(http.user_agent contains "Claude-SearchBot" and cf.client.bot)`,
    edgeTrackingNote:
      'PrismUV natively recognizes `Claude-SearchBot` inside both backend `classify_crawler()` and Next.js edge middleware (`ai_search` category).',
    relatedSlugs: ['claudebot', 'claude-user', 'oai-searchbot', 'perplexitybot'],
    faqs: [
      {
        qEn: 'Why is Claude-SearchBot often missing from older analytics tools?',
        qZh: '为什么很多老统计工具识别不到 Claude-SearchBot？',
        aEn: 'Anthropic introduced Claude-SearchBot separately from legacy ClaudeBot tokens; outdated regex filters either ignore it or miscount hits as generic bots or unknown browsers.',
        aZh: 'Claude-SearchBot 是较晚拆分出的专用搜索爬虫，旧版统计正则库未收录时会将其漏掉或归类为未知流量。',
      },
      {
        qEn: 'Should I disallow Claude-SearchBot if I allow OAI-SearchBot?',
        qZh: '既然放行了 OAI-SearchBot，还需要同步放行 Claude-SearchBot 吗？',
        aEn: 'Keeping both allowed captures developer and SaaS discovery across both ChatGPT Search and Claude Search with zero extra content work.',
        aZh: '强烈建议同时放行。同一套 SSR + `/llms.txt` 结构可以同时赢得 ChatGPT 与 Claude 搜索引用。',
      },
      {
        qEn: 'Does Claude-SearchBot read JSON-LD schemas?',
        qZh: 'Claude-SearchBot 能读取页面上的 JSON-LD 吗？',
        aEn: 'Yes, especially when each entity (`SoftwareApplication`, `FAQPage`, `TechArticle`) is emitted as a standalone `<script type="application/ld+json">` object inside initial SSR HTML.',
        aZh: '可以，特别是以独立 script 标签直出在初始 HTML 中的结构化实体更容易被完整抽取。',
      },
      {
        qEn: 'How should I configure caching headers for Claude-SearchBot?',
        qZh: '应该怎么配合缓存策略响应 Claude-SearchBot？',
        aEn: 'Serve public pages with CDN Edge caching (`s-maxage=3600`+) so bot sweeps receive sub-150ms cached responses without origin database hits.',
        aZh: '配合公共边缘 HTML 缓存，确保爬虫在百毫秒内拿到完整文档，节省源站计算成本。',
      },
      {
        qEn: 'How do I verify my site logs Claude-SearchBot accurately?',
        qZh: '如何自测网站已经正确采集 Claude-SearchBot 抓取日志？',
        aEn: 'Send a test request or inspect your Cloudflare Worker / Next.js middleware filters for `claude-searchbot`, then check Edge Crawlers inside PrismUV.',
        aZh: '检查 Next.js 中间件或 Worker 的 `claude-searchbot` 规则，随后在 PrismUV Edge Crawlers 面板即可看到实时分类明细。',
      },
    ],
  },
  {
    slug: 'claude-user',
    name: 'Claude-User',
    operator: 'Anthropic',
    category: 'ai_search',
    categoryLabel: 'On-Demand User Retrieval',
    userAgentToken: 'Claude-User',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +https://support.anthropic.com/)',
    officialDocsUrl: 'https://support.anthropic.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-it',
    ipVerification: 'Anthropic official network ranges & Verified Bot metadata.',
    respectsRobotsTxt: 'User-initiated real-time retrieval; follows Anthropic crawler policy controls.',
    searchVisibilityImpact: 'High — executes live reads when a Claude user pastes or opens your page during a chat session.',
    recommendedPolicy: 'allow',
    recommendedLabel: 'Allow Fast Direct Reads',
    metaTitle: 'Claude-User Bot Explained: Real-Time Claude Fetches',
    metaDescription:
      'See how Anthropic Claude-User fetches pages on demand for Claude users, how to track it with edge telemetry, and avoid WAF blocks.',
    h1Title: 'Claude-User Agent: Tracking & Optimizing Real-Time Claude Page Reads',
    executiveSummary:
      'Claude-User fetches individual pages in real time when an active Claude user asks Claude to read, summarize, or inspect a link. Every hit signals immediate human evaluation intent—making fast edge response and concise SSR specs essential.',
    behaviorNotes: [
      'When developers share documentation links, SaaS comparison URLs, or GitHub/API references inside Claude Code or Claude web chats, `Claude-User` is often the exact HTTP client retrieving that page.',
      'Pages bloated with cookie consent walls, client-only loading spinners, or aggressive 403 WAF blocks force Claude to reply "I could not read that URL"—pushing buyers straight to competitors whose pages return readable text cleanly.',
      'Expose plain Markdown documentation endpoints (`/llms.txt`, `/docs/api.md`, `/pricing.md`) alongside fast SSR pages so real-time fetchers retrieve structured specs cleanly.',
    ],
    comparisonRows: [
      ['Execution Model', 'On-demand single-URL fetch triggered by an active user', 'Zero crawl-budget waste; highest commercial intent'],
      ['Common Failure', '403 from Bot Fight Mode or empty client-rendered JS app', 'Whitelist Verified Bots and render specs in initial HTML'],
      ['Best Companion Endpoints', '`/llms.txt`, `/pricing.md`, `<meta name="description">`', 'Concise facts reduce hallucination when summarized'],
      ['Telemetry Classification', 'Logged as `ai_search` (`Claude-User`) in PrismUV', 'Pairs cleanly with `claude.ai` referral human visits'],
    ],
    robotsAllowSnippet: `User-agent: Claude-User\nAllow: /\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: Claude-User\nDisallow: /`,
    cloudflareWafSnippet: `(http.user_agent contains "Claude-User" and cf.client.bot)`,
    edgeTrackingNote:
      'Unlike browser analytics that miss server-side URL readers entirely, PrismUV edge forwarding records every `Claude-User` fetch path cleanly.',
    relatedSlugs: ['claude-searchbot', 'claudebot', 'chatgpt-user', 'perplexitybot'],
    faqs: [
      {
        qEn: 'Why does Claude-User only visit a single specific page instead of crawling my whole site?',
        qZh: '为什么 Claude-User 通常只抓一两个特定 URL 而非遍历全站？',
        aEn: 'Claude-User operates strictly on demand in response to a specific user prompt or link paste rather than running scheduled background sitemap sweeps.',
        aZh: '因为 Claude-User 是由某位具体用户的对话或粘贴链接触发的单次按需读取，属于高意向即时信号。',
      },
      {
        qEn: 'How can I make SaaS pricing and feature comparisons accurate for Claude-User?',
        qZh: '怎样确保 Claude-User 读取到的产品定价和规格零误差？',
        aEn: 'Publish exact prices and quotas in clean HTML tables and expose a machine-readable `/pricing.md` linked from `<head>` and `/llms.txt`.',
        aZh: '将定价与配额清晰输出在服务端 HTML 表格里，并在根目录与 `<head>` 提供标准 `/pricing.md`。',
      },
      {
        qEn: 'Does Claude-User trigger Google AdSense impressions?',
        qZh: 'Claude-User 会误触发 Google AdSense 广告展示吗？',
        aEn: 'Non-interactive HTTP fetchers do not stay for human ad rendering, and pre-bid `/t/v` gating guarantees datacenter fetchers never initialize ad slots.',
        aZh: '纯 HTTP 实时拉取不会跑完人类广告渲染流程，配合 AdGuard 事前检测更安全。',
      },
      {
        qEn: 'How is Claude-User categorized inside PrismUV?',
        qZh: 'Claude-User 在 PrismUV 中归为哪一类流量？',
        aEn: 'PrismUV classifies `Claude-User` under verified `ai_search` crawler telemetry rather than `ai_training` or noisy human pageviews.',
        aZh: 'PrismUV 将 `Claude-User` 归类在已验证的 `ai_search` 爬虫维度中，不污染人类转化漏斗。',
      },
      {
        qEn: 'What HTTP response code breaks Claude-User citations fastest?',
        qZh: '哪类 HTTP 响应最容易导致 Claude-User 读取失败？',
        aEn: 'HTTP 403/429 WAF challenges and HTTP 200 empty `<div id="root"></div>` SPA shells without SSR copy cause immediate read failures.',
        aZh: 'CDN WAF 返回的 403/429 拦截页，以及只返回空 `<div id="root">` 壳子的纯客户端渲染页面。',
      },
    ],
  },
  {
    slug: 'perplexitybot',
    name: 'PerplexityBot',
    operator: 'Perplexity AI',
    category: 'ai_search',
    categoryLabel: 'AI Answer Engine',
    userAgentToken: 'PerplexityBot',
    sampleUserAgent: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
    officialDocsUrl: 'https://docs.perplexity.ai/guides/bots',
    ipVerification: 'Published Perplexity official CIDR JSON ranges (`perplexity.ai/perplexitybot.json`).',
    respectsRobotsTxt: 'Yes — evaluates `User-agent: PerplexityBot` directives against official docs.',
    searchVisibilityImpact: 'High — directly drives numbered inline citation footnotes inside Perplexity Pro & Sonar answers.',
    recommendedPolicy: 'allow',
    recommendedLabel: 'Allow Public Pages',
    metaTitle: 'PerplexityBot Crawler Guide: IPs, robots.txt & GEO',
    metaDescription:
      'Verify PerplexityBot official IPs, configure robots.txt & Cloudflare WAF cleanly, and earn inline citations in Perplexity Search answers.',
    h1Title: 'PerplexityBot User-Agent: Indexing, Official IPs & Earning Inline Citations',
    executiveSummary:
      'PerplexityBot indexes public web pages for Perplexity’s real-time answer engine and Sonar API. Sites with scannable headings, concrete quantitative tables, and unobstructed PerplexityBot access frequently win prominent clickable footnotes (`perplexity.ai` referrals) long before classic Google rankings stabilize.',
    behaviorNotes: [
      'Perplexity answers rely heavily on sentence-level extractability: answer-first executive paragraphs, crisp numbered steps, and fact-dense HTML tables consistently outperform fluffy marketing paragraphs during Perplexity’s retrieval re-ranking.',
      'Alongside `PerplexityBot`, monitor `Perplexity-User` (on-demand user link reads) and verify official Perplexity IP ranges before exempting from strict Cloudflare Bot Fight challenges.',
      'Unlike zero-click summaries, Perplexity renders numbered citation pills directly above and beside claims—driving surprisingly high-intent B2B and SaaS referral sessions when your domain hosts original data or free interactive utilities.',
    ],
    comparisonRows: [
      ['Citation Surface', 'Numbered inline pills + source cards on every answer', 'High referral CTR for benchmarks, guides & free tools'],
      ['Bot Ecosystem', '`PerplexityBot` (index) + `Perplexity-User` (live fetch)', 'Verify via official Perplexity JSON IP feed'],
      ['GEO Content Fit', 'Original benchmarks, comparison matrices, clear pricing', 'Avoid burying specs inside screenshots without HTML text'],
      ['Telemetry in PrismUV', 'Classified `ai_search` + tracks `perplexity.ai` human clicks', 'Connect `/t/edge` + 1-line `<script>` for full attribution'],
    ],
    robotsAllowSnippet: `User-agent: PerplexityBot\nAllow: /\nAllow: /llms.txt\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: PerplexityBot\nDisallow: /`,
    cloudflareWafSnippet: `(http.user_agent contains "PerplexityBot" and cf.client.bot)`,
    edgeTrackingNote:
      'PrismUV tracks both `PerplexityBot` / `Perplexity-User` edge crawls and downstream human clicks carrying `perplexity.ai` referrers in the same dashboard.',
    relatedSlugs: ['oai-searchbot', 'claude-searchbot', 'chatgpt-user', 'google-extended'],
    faqs: [
      {
        qEn: 'Does PerplexityBot send actual referral traffic back to websites?',
        qZh: '被 PerplexityBot 收录引用后，真的会带来可观的站外引流吗？',
        aEn: 'Yes. Perplexity displays numbered inline citation badges that users click regularly to inspect pricing, try free online calculators/tools, or read full methodology.',
        aZh: '是的。Perplexity 会在每条结论旁附带可点击编号角标，工具页和实测对比文章的点击转化率通常优于泛科普页。',
      },
      {
        qEn: 'How do I verify PerplexityBot IP addresses cleanly?',
        qZh: '如何验证来源 IP 是否为官方 PerplexityBot？',
        aEn: 'Cross-check requests against Perplexity’s published JSON IP list or Cloudflare Verified Bot classifications instead of trusting raw User-Agent headers alone.',
        aZh: '核对 Perplexity 官方公布的 CIDR JSON IP 列表或 Cloudflare Verified Bot 标签，切勿仅凭 UA 放行 WAF。',
      },
      {
        qEn: 'What page format wins the most Perplexity citations?',
        qZh: '什么排版结构最容易被 Perplexity 选作引用来源？',
        aEn: 'Short answer-first summaries at the top of sections, crisp `<h2>` question headings, comparison `<table>` benchmarks, and verifiable numbers in raw SSR HTML.',
        aZh: '段落首句直给结论、清晰的问答型 `<h2>` 标题、结构化 HTML 对比表格以及可核验的真实指标最受青睐。',
      },
      {
        qEn: 'Can I audit if PerplexityBot is accidentally blocked on my domain?',
        qZh: '怎么一键检测域名现在有没有误封 PerplexityBot？',
        aEn: 'Run your URL through `/robots-txt-ai-checker` or `/geo-audit` to inspect both HTTP status and explicit/wildcard `robots.txt` rules for PerplexityBot.',
        aZh: '直接用 PrismUV 的 `/robots-txt-ai-checker` 或 `/geo-audit` 输入域名即可秒检。',
      },
      {
        qEn: 'How does PerplexityBot behave with /llms.txt files?',
        qZh: 'PerplexityBot 会辅助读取 /llms.txt 吗？',
        aEn: 'Keeping a concise `/llms.txt` under 8 KB alongside clean HTML sitemaps makes site structure, pricing boundaries, and canonical documentation instantly clear.',
        aZh: '规范小于 8 KB 的 `/llms.txt` 与清晰的 XML Sitemap 能显著降低入口发现与误解成本。',
      },
    ],
  },
  {
    slug: 'google-extended',
    name: 'Google-Extended',
    operator: 'Google',
    category: 'ai_training',
    categoryLabel: 'Gemini & Vertex AI Control',
    userAgentToken: 'Google-Extended',
    sampleUserAgent: 'Standalone robots.txt product token controlled via Googlebot crawl infrastructure.',
    officialDocsUrl: 'https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers',
    ipVerification: 'Operates via official verified `Googlebot` reverse DNS (`*.googlebot.com` / `*.google.com`).',
    respectsRobotsTxt: 'Yes — standalone `robots.txt` token governing Gemini training & Vertex AI grounding, NOT classic Search ranking.',
    searchVisibilityImpact: 'Neutral on classic Google Search & Google AI Overviews (governed by Googlebot/snippet tags).',
    recommendedPolicy: 'conditional',
    recommendedLabel: 'Policy Decision (Separate From Search)',
    metaTitle: 'Google-Extended Explained: Gemini Opt-Out vs Search',
    metaDescription:
      'Understand Google-Extended in robots.txt: control Gemini model training separately without hurting Google Search indexing or Google AI Overviews.',
    h1Title: 'Google-Extended Token: Managing Gemini Training Opt-Out Without Dropping Google Search',
    executiveSummary:
      'Google-Extended is not a separate HTTP crawler with its own IP fleet—it is a standalone `robots.txt` control token read by Google’s infrastructure to decide whether crawled pages may train Gemini models and power Vertex AI grounding APIs, without removing pages from classic Google Search.',
    behaviorNotes: [
      'Because `Google-Extended` is governed via `Googlebot` crawls, never block `Googlebot` IPs when intending only to opt out of Gemini training (`User-agent: Google-Extended -> Disallow: /`).',
      'Google AI Overviews (AIO) eligibility inside Google Search relies primarily on standard `Googlebot` indexing and snippet permissions (`nosnippet` / `max-snippet`), whereas `Google-Extended` targets Gemini app training and enterprise grounding.',
      'For SaaS tools, developer utilities, and open documentation sites seeking maximum discovery across Gemini and AI search ecosystems, leaving `Google-Extended` allowed increases brand visibility inside Google’s AI ecosystem.',
    ],
    comparisonRows: [
      ['Transport Mechanism', 'Evaluated as a `robots.txt` token alongside `Googlebot`', 'No distinct User-Agent network sweep to firewall separately'],
      ['Impact on Google Search', 'Disallowing `Google-Extended` keeps Google Search intact', 'Do NOT confuse with `Disallow: /` under `Googlebot`'],
      ['Impact on Google AIO', 'Search snippets/AIO depend on `Googlebot` & `max-snippet`', 'Track actual AIO brand mentions directly inside PrismUV'],
      ['Recommended SaaS Default', 'Allow unless proprietary licensing prohibits AI training', 'Helps reinforce entity associations across Google surfaces'],
    ],
    robotsAllowSnippet: `User-agent: Google-Extended\nAllow: /\n\nUser-agent: Googlebot\nAllow: /\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: Google-Extended\nDisallow: /\n\n# Keep classic Google Search & AI Overviews indexed:\nUser-agent: Googlebot\nAllow: /`,
    cloudflareWafSnippet: `# Verify Googlebot natively via Cloudflare Verified Bot\n(cf.verified_bot_category eq "Search Engine Crawler" and http.user_agent contains "Googlebot")`,
    edgeTrackingNote:
      'Monitor `Googlebot` edge hits per URL in PrismUV alongside real Search Console query impressions and Google AI Overview citation checks.',
    relatedSlugs: ['applebot-extended', 'gptbot', 'oai-searchbot', 'claudebot'],
    faqs: [
      {
        qEn: 'Will disallowing Google-Extended drop my Google Search rankings?',
        qZh: '屏蔽 Google-Extended 会导致网站从 Google 搜索掉排名吗？',
        aEn: 'No. Google officially separates `Google-Extended` (Gemini model training & Vertex grounding control) from `Googlebot` classic Search crawling and indexing.',
        aZh: '不会。Google-Extended 仅用于控制 Gemini 训练与 Vertex AI，只要 Googlebot 正常放行，经典搜索索引不受影响。',
      },
      {
        qEn: 'Does Google-Extended send HTTP requests with User-Agent: Google-Extended?',
        qZh: '服务器日志里会看到 User-Agent 叫 Google-Extended 的访问吗？',
        aEn: 'Typically no—Google applies the `Google-Extended` robots.txt directive directly on pages crawled by Googlebot rather than running an entirely separate duplicate crawler.',
        aZh: '通常不会单独发一份重复抓取请求，而是由 Googlebot 抓取时合并校验 robots.txt 中的 `Google-Extended` 策略。',
      },
      {
        qEn: 'How do I control snippets inside Google AI Overviews instead?',
        qZh: '如果想限制内容出现在搜索摘要与 AI Overviews 中用什么指令？',
        aEn: 'Meta directives like `nosnippet` or `max-snippet` restrict Search snippets and AI Overview inclusions, which operates independently of `Google-Extended`.',
        aZh: '搜索结果摘要与 AI Overviews 的引用受页面 `nosnippet` / `max-snippet` 元标签控制，而非 `Google-Extended`。',
      },
      {
        qEn: 'Should SaaS sites allow or block Google-Extended?',
        qZh: '独立站和 SaaS 工具站应该放行还是屏蔽 Google-Extended？',
        aEn: 'Most SaaS products and public developer tools leave `Google-Extended` allowed to strengthen entity recognition across Gemini surfaces while gating `/app/` login routes.',
        aZh: '绝大多数产品站点与技术文档选择公开页面放行、私有工作区 `/app/` 屏蔽，有助于提升 AI 实体理解度。',
      },
      {
        qEn: 'Where can I check my Google AI Overview visibility after fixing robots.txt?',
        qZh: '配置完爬虫放行后，怎样跟踪品牌是否真的出现在 Google AI Overview 中？',
        aEn: 'PrismUV workspaces run live Google AI Overview prompt checks powered by DataForSEO alongside Search Console click/impression tracking.',
        aZh: '可在 PrismUV 工作区配合 DataForSEO AI Overview 监测与 GSC 数据联动跟踪。',
      },
    ],
  },
  {
    slug: 'applebot-extended',
    name: 'Applebot-Extended',
    operator: 'Apple',
    category: 'ai_training',
    categoryLabel: 'Apple Intelligence Control',
    userAgentToken: 'Applebot-Extended',
    sampleUserAgent: 'Standalone robots.txt token evaluated alongside Applebot crawls.',
    officialDocsUrl: 'https://support.apple.com/en-us/119829',
    ipVerification: 'Apple `17.0.0.0/8` netblock + reverse DNS (`*.applebot.apple.com`).',
    respectsRobotsTxt: 'Yes — standalone token opting out of Apple Intelligence training without blocking Siri/Spotlight search.',
    searchVisibilityImpact: 'Neutral on Safari / Spotlight / Siri Search (governed by `Applebot`).',
    recommendedPolicy: 'conditional',
    recommendedLabel: 'Policy Decision (Search Separate)',
    metaTitle: 'Applebot-Extended Guide: Applebot Search vs Training',
    metaDescription:
      'Control Applebot-Extended in robots.txt without losing Spotlight, Safari Suggestions, or Siri search indexing from Applebot.',
    h1Title: 'Applebot-Extended vs Applebot: Safari/Spotlight Indexing & Apple Intelligence Opt-Out',
    executiveSummary:
      'Like `Google-Extended` and `GPTBot`, `Applebot-Extended` gives site owners a dedicated `robots.txt` control to opt content out of Apple Intelligence foundation model training while keeping `Applebot` active for Siri, Spotlight, and Safari Search links.',
    behaviorNotes: [
      'Blocking `Applebot` altogether removes your brand from Siri suggestions and iOS Spotlight web answers—often hurting mobile SaaS and consumer utility discovery.',
      'To opt out of generative model training cleanly without touching mobile Spotlight discovery, disallow `Applebot-Extended` specifically while explicitly leaving `Applebot` allowed.',
      'Note that Applebot shares Apple’s `17.x.x.x` IP space and renders JavaScript selectively, though fast cached SSR HTML guarantees higher extraction reliability across all mobile search indexers.',
    ],
    comparisonRows: [
      ['Search Token (`Applebot`)', 'Powers Safari Suggestions, Siri & iOS Spotlight', 'Recommended Allow on public landing & tool pages'],
      ['Training Token (`Applebot-Extended`)', 'Controls Apple Intelligence foundation training eligibility', 'Opt out cleanly via `User-agent: Applebot-Extended`'],
      ['Verification', 'Forward/reverse DNS ending in `.applebot.apple.com`', 'Avoid blocking Apple IP space generically'],
      ['Robots Compliance', 'Explicit block inherits before wildcard `*`', 'Inspect live status via `/robots-txt-ai-checker`'],
    ],
    robotsAllowSnippet: `User-agent: Applebot\nAllow: /\n\nUser-agent: Applebot-Extended\nAllow: /`,
    robotsBlockSnippet: `User-agent: Applebot-Extended\nDisallow: /\n\n# Preserve Siri & Spotlight search discovery:\nUser-agent: Applebot\nAllow: /`,
    cloudflareWafSnippet: `(http.user_agent contains "Applebot" and cf.client.bot)`,
    edgeTrackingNote:
      'Include `Applebot` inside edge crawler filters so mobile Safari/Spotlight indexing sweeps remain visible separately from human iOS visitors.',
    relatedSlugs: ['google-extended', 'gptbot', 'oai-searchbot', 'claudebot'],
    faqs: [
      {
        qEn: 'What does Applebot-Extended control compared to Applebot?',
        qZh: 'Applebot-Extended 和普通 Applebot 的作用有什么差异？',
        aEn: 'Applebot indexes pages for Siri, Spotlight, and Safari Search; Applebot-Extended governs whether that crawled content may train Apple Intelligence models.',
        aZh: 'Applebot 用于 Siri 与 Spotlight 搜索索引，而 Applebot-Extended 专门控制数据是否可用于训练 Apple Intelligence 模型。',
      },
      {
        qEn: 'Will disallowing Applebot-Extended hurt iOS Siri or Spotlight results?',
        qZh: '禁用 Applebot-Extended 会影响网站在 iPhone Siri/Spotlight 的展示吗？',
        aEn: 'No, as long as `User-agent: Applebot` stays allowed.',
        aZh: '不会，只要保留 `Applebot` 放行，iOS 端搜索展示不会受影响。',
      },
      {
        qEn: 'If my robots.txt has no Applebot-Extended rule, what happens?',
        qZh: '如果 robots.txt 里根本没写 Applebot-Extended 会怎样？',
        aEn: 'If disallowed under `User-agent: *`, Applebot-Extended treats access according to wildcard rules; otherwise public pages remain eligible.',
        aZh: '未单独指定时会回退遵守通用 `User-agent: *` 规则。',
      },
      {
        qEn: 'How can I confirm Applebot actually crawls my pages?',
        qZh: '如何判断 Applebot 是否真的在抓我的网站？',
        aEn: 'Inspect edge middleware logs for verified `.applebot.apple.com` hostnames returning HTTP 200.',
        aZh: '通过反向 DNS 校验 `.applebot.apple.com` 并统计边缘响应状态码即可。',
      },
      {
        qEn: 'Should public developer documentation allow Applebot-Extended?',
        qZh: '公开技术文档通常怎么设置 Applebot-Extended？',
        aEn: 'Most developer tools allow public documentation and blog resources while disallowing logged-in user portals (`/app/`, `/account/`).',
        aZh: '常见策略是公开文档放行，用户登录后的私有路径一律 Disallow。',
      },
    ],
  },
  {
    slug: 'bytespider',
    name: 'Bytespider',
    operator: 'ByteDance',
    category: 'ai_training',
    categoryLabel: 'High-Volume Training Scraper',
    userAgentToken: 'Bytespider',
    sampleUserAgent: 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
    officialDocsUrl: 'https://www.cloudflare.com/application-services/solutions/ai-crawler-management/',
    ipVerification: 'ByteDance ASNs and regional datacenter ranges; verify behavior against robots.txt logs.',
    respectsRobotsTxt: 'Mixed historical reports — always enforce at CDN WAF level if origin bandwidth spikes.',
    searchVisibilityImpact: 'Minimal for Western Google / ChatGPT Search visibility.',
    recommendedPolicy: 'block',
    recommendedLabel: 'Rate-Limit or Block at WAF',
    metaTitle: 'Bytespider Crawler: Should You Block It in WAF?',
    metaDescription:
      'Learn what ByteDance Bytespider does, why it can overwhelm small origin servers, and how to block or rate-limit it in robots.txt and Cloudflare WAF.',
    h1Title: 'Bytespider Crawler Analysis: Bandwidth Impact, robots.txt & Cloudflare WAF Controls',
    executiveSummary:
      'Bytespider is ByteDance’s high-concurrency scraping and model-training crawler. Because Bytespider frequently sweeps deep query paths aggressively without contributing Western Google, ChatGPT Search, or Perplexity referrals, many indie SaaS teams rate-limit or block it directly at the CDN WAF.',
    behaviorNotes: [
      'Unlike polite search indexers, Bytespider bursts frequently hit dynamic endpoints, pagination links, and uncached search query URLs simultaneously—inflating VPS CPU load and misleading naive server-log pageview counters.',
      'Relying purely on `robots.txt` is often insufficient if bandwidth cost is your priority; enforce a Cloudflare Custom WAF rule blocking or rate-limiting `http.user_agent contains "Bytespider"` directly at edge POPs before hitting origin.',
      'Keep your WAF rule tightly scoped to `Bytespider` so search retrieval bots (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, `Googlebot`) remain completely unaffected.',
    ],
    comparisonRows: [
      ['Traffic Profile', 'Very high concurrency across deep parameter paths', 'Frequent source of unexpected origin CPU spikes'],
      ['SEO / Search Upside', 'Minimal Western Google / ChatGPT / Claude search value', 'Safe to block for US/EU/global SaaS & utility sites'],
      ['Defense Layer', 'robots.txt alone can lag; enforce at Cloudflare WAF', 'Block at edge POP to pay $0 origin compute'],
      ['Analytics Impact', 'No real human buyers or AdSense ad safety benefit', 'Isolate cleanly under `ai_training` / bot telemetry'],
    ],
    robotsAllowSnippet: `# Only recommended if explicitly targeting ByteDance discovery\nUser-agent: Bytespider\nCrawl-delay: 10\nAllow: /\nDisallow: /app/`,
    robotsBlockSnippet: `User-agent: Bytespider\nDisallow: /`,
    cloudflareWafSnippet: `# Cloudflare WAF Block Rule for Bytespider\n(http.user_agent contains "Bytespider")`,
    edgeTrackingNote:
      'Audit whether Bytespider is hitting uncached routes in PrismUV Edge Crawlers before tightening WAF blocking rules.',
    relatedSlugs: ['gptbot', 'google-extended', 'oai-searchbot', 'claudebot'],
    faqs: [
      {
        qEn: 'Will blocking Bytespider hurt my Google, Bing, or ChatGPT Search rankings?',
        qZh: '屏蔽 Bytespider 会影响 Google、Bing 或 ChatGPT 搜索排名吗？',
        aEn: 'No. Bytespider belongs to ByteDance and has zero impact on Google, Bing, OpenAI ChatGPT Search, Anthropic Claude, or Perplexity rankings.',
        aZh: '不会。Bytespider 属于字节跳动爬虫体系，与 Google、Bing、ChatGPT Search 及 Perplexity 收录毫无关系。',
      },
      {
        qEn: 'Why do developers prefer blocking Bytespider in Cloudflare WAF instead of just robots.txt?',
        qZh: '为什么很多站长选择直接在 Cloudflare WAF 拦截 Bytespider，而不是只写 robots.txt？',
        aEn: 'Edge WAF blocks stop high-concurrency sweeps at Cloudflare POPs with zero origin CPU load or SSR rendering cost.',
        aZh: '在 Cloudflare 边缘直接拦截可以让高频并发请求零消耗挡在源站之外，节省 VPS 与数据库压力。',
      },
      {
        qEn: 'Can Bytespider trigger AdSense Invalid Traffic risk?',
        qZh: '放任 Bytespider 刷页面会增加广告或统计噪音吗？',
        aEn: 'Aggressive scrapers pollute naive server-side metrics and waste bandwidth; isolating them at the edge plus using pre-bid AdGuard checks eliminates both problems.',
        aZh: '超高并发抓取会严重扭曲传统服务器端统计指标并浪费带宽，在边缘或接入前置 IVT 检测可彻底隔绝。',
      },
      {
        qEn: 'Could blocking Bytespider accidentally match other crawlers?',
        qZh: '配置 Cloudflare 拦截规则时如何防止误伤其他搜索引擎爬虫？',
        aEn: 'Match specifically on `http.user_agent contains "Bytespider"` instead of sweeping ASN blocks or blanket AI bot toggles.',
        aZh: '精准匹配 `http.user_agent contains "Bytespider"`，切勿直接对大型云服务商整段 IP 或全局开关一刀切。',
      },
      {
        qEn: 'How can I check whether my site currently allows Bytespider in robots.txt?',
        qZh: '怎样快速确认自己域名当前的 robots.txt 对 Bytespider 的态度？',
        aEn: 'Test any URL in `/robots-txt-ai-checker` — Bytespider is one of the 12 audited bots checked live.',
        aZh: '使用 `/robots-txt-ai-checker` 免费检测即可立即看到 12 个爬虫的当前放行/屏蔽结果。',
      },
    ],
  },
];

export const AI_BOTS_BY_SLUG: Record<string, AiBotProfile> = Object.fromEntries(
  AI_BOTS.map((bot) => [bot.slug, bot])
);
