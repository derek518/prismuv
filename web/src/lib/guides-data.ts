import type { PublicFaqItem } from '@/components/PublicDarkShell';

export interface GuideTableBlock {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface GuideCodeBlock {
  label: string;
  code: string;
}

export interface GuideSectionBlock {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: GuideTableBlock;
  codeBlock?: GuideCodeBlock;
}

export interface EngineeringGuide {
  slug: string;
  badge: string;
  readingTime: string;
  updatedDate: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  verdictSummary: string;
  primaryToolCta: { label: string; href: string };
  secondaryToolCta: { label: string; href: string };
  sections: GuideSectionBlock[];
  walkthrough: {
    heading: string;
    summary: string;
    steps: string[];
  };
  honestBoundaries: {
    heading: string;
    items: string[];
  };
  selfVerifyTip: {
    heading: string;
    body: string;
    command: string;
  };
  faqs: PublicFaqItem[];
}

export const ENGINEERING_GUIDES: EngineeringGuide[] = [
  {
    slug: 'chatgpt-search-geo-playbook',
    badge: 'Playbook 01 · ChatGPT Search & Perplexity GEO',
    readingTime: '9 min read',
    updatedDate: '2026-12-05',
    title: 'How to Rank in ChatGPT Search & Perplexity: The 2026 Technical GEO Playbook',
    metaTitle: 'How to Rank in ChatGPT Search & Perplexity (GEO Guide)',
    metaDescription:
      'Technical GEO playbook covering OAI-SearchBot access, <=8KB llms.txt, standalone JSON-LD, /press entities, SSR density, and edge caching.',
    verdictSummary:
      'Generative search re-rankers consistently favor focused domains delivering four measurable signals in raw non-JS HTML: unobstructed OAI-SearchBot & Bingbot edge access, a concise <=8 KB /llms.txt paired with complete /llms-full.txt, 1,500+ SSR words rich with immutable specs and worked walkthroughs instead of thin programmatic parameter pages, and externally corroborated /press entity screenshots.',
    primaryToolCta: { label: 'Run Live GEO Audit on Your Site', href: '/geo-audit' },
    secondaryToolCta: { label: 'Inspect Your JSON-LD Schemas', href: '/schema-checker' },
    sections: [
      {
        id: 'focused-depth-vs-thin-bloat',
        heading: 'Why 32 dense, focused pages beat 650 cloned parameter presets in RAG re-ranking',
        paragraphs: [
          'Traditional programmatic SEO encourages spinning hundreds of parameter-preset landing URLs out of a single tool, hoping each slight title variation picks up long-tail clicks. Modern AI retrieval pipelines inside ChatGPT Search (OAI-SearchBot plus Bing grounding) and Perplexity behave fundamentally differently from old blue-link directories: after issuing candidate web queries, retrieval chunks are scored for information gain, numeric specificity, and semantic distinctness before citations ever render.',
          'When a domain publishes 600 near-duplicate pages sharing 85% identical onboarding text and identical FAQ boilerplate, crawler crawl-budget spreads thin while vector re-rankers struggle to isolate one authoritative canonical URL for the core buyer intent. Worse still, slow uncached serverless pages cause OAI-SearchBot fetchers operating under tight sub-second timeouts to drop deep routes mid-session.',
          'The winning architecture keeps convenience preset URLs alive at HTTP 200 for direct user bookmarks while marking thin variants noindex, follow with canonical tags aimed at the primary flagship workbench. All indexing equity and 1,500 to 2,500 words of authentic standards, worked walkthroughs, honest failure boundaries, and verified tables concentrate onto 25 to 60 cleanly scoped canonical URLs inside sitemap.xml.',
        ],
        bullets: [
          'Match the homepage H1 cleanly to primary searcher job intent rather than poetic adjectives.',
          'Reserve sitemap.xml inclusion strictly for canonical indexable pages carrying unique tables and >= 1,200 non-JS SSR words.',
          'Pair convenience presets with instant UI defaults and noindex, follow + parent canonical rather than duplicating parent body copy.',
          'Validate every <script type="application/ld+json"> tag separately so zero top-level JSON array wrapping slips past build checks.',
          'Verify public HTML and Markdown endpoints return CF-Cache-Status: HIT via s-maxage=86400 before running IndexNow pushes.',
        ],
      },
      {
        id: 'six-pillar-benchmark-table',
        heading: 'Quantitative engineering thresholds across the 6 ChatGPT Search authority pillars',
        paragraphs: [
          'Before running paid citation experiments or off-site link outreach, audit your production routes against concrete thresholds observed on top-cited technical utility sites:',
        ],
        table: {
          caption: 'ChatGPT Search & Perplexity Technical Authority Thresholds',
          headers: ['Engineering Signal', 'Minimum Baseline', 'Top-Cited Target', 'How PrismUV Measures It'],
          rows: [
            ['SSR Non-JS Copy Density', '150+ visible words', '1,500-2,200 unique SSR words + >=2 HTML tables', 'POST /v1/public/geo-audit & SSR token parser'],
            ['Root /llms.txt Footprint', 'HTTP 200 Markdown', '<= 8,192 UTF-8 bytes with Key facts + /llms-full.txt link', '/geo-audit + /llms-txt-generator byte budget check'],
            ['Structured Data Wiring', 'Valid JSON-LD present', 'Standalone <script> tags: SoftwareApplication + FAQPage + Organization + ImageObject', 'POST /v1/public/schema-check array-wrap guard'],
            ['Search Bot Edge Status', 'Allowed in robots.txt', 'HTTP 200 on OAI-SearchBot, ChatGPT-User, ClaudeBot & Bingbot (zero WAF 403)', '/robots-txt-ai-checker + live /t/edge crawler logs'],
            ['Edge HTML Cache Header', 'Cacheable static export', 'Cache-Control: public, max-age=3600, s-maxage=86400 -> CF-Cache-Status: HIT', 'Edge response inspection & Workers waitUntil logging'],
            ['External Entity Corroboration', 'Consistent brand bio', '/press Quick Facts + 1280x720 screenshots + GitHub/npm/directories', '5-day staggered directory submission & citation check'],
          ],
        },
      },
      {
        id: 'information-gain-writing-playbook',
        heading: 'Writing high-information-gain sections that LLMs cannot fabricate without citing you',
        paragraphs: [
          'Language models already know generic advice such as "compressing images speeds up websites." Pages repeating generic textbook summaries give an answer engine zero incentive to attach a clickable citation link back to your domain. Citations accrue disproportionately to pages hosting specific numbers, physical failure mechanisms, exact specifications, and rapid self-verification instructions.',
          'Document hidden edge cases: explain why printing PDFs with default "Fit to page" scaling shrinks physical ISO/IEC 7810 ID card dimensions by 4%, why drawing black annotation rectangles over sensitive PDF text leaves underlying character streams copyable via Cmd+F, or why browser-side GA4 ecommerce tags miss 15% of SaaS checkouts when Brave blocks scripts. Follow every mechanism directly with a concrete numeric worked example, a clean table comparing honest product limitations, and a 5-second curl or DevTools verification check.',
          'Finally, keep the same verified product numbers synchronized across your visible page copy, standalone JSON-LD schemas, /press Quick Facts table, /llms.txt, and external GitHub or SaaSHub profiles so AI models encounter zero conflicting specs across sources.',
        ],
      },
      {
        id: 'edge-caching-and-measurement',
        heading: 'Edge caching HTML + measuring AI crawler velocity and Net RPV attribution',
        paragraphs: [
          'Even exhaustive documentation stalls in AI retrieval pipelines if cold Next.js SSR workers respond in 1,800ms or trigger Cloudflare Bot Fight interstitials. Serve static HTML exports and Markdown manifests (/llms.txt, /llms-full.txt) behind Cloudflare Workers with public edge caching (s-maxage=86400, stale-while-revalidate=86400) while emitting lightweight OAI-SearchBot and ClaudeBot edge hits asynchronously inside ctx.waitUntil(...).',
          'After deploying improvements, submit changed canonical URLs directly to IndexNow rather than waiting weeks for passive discovery, then track three independent gauges inside PrismUV: OAI-SearchBot/Bingbot crawl bursts via /t/edge, prompt citation rate in Google AIO and ChatGPT Web, and real human Clean UV plus Creem/Stripe Net RPV from chatgpt.com.',
          'Because OAI-SearchBot relies heavily on fresh web retrieval and strict HTTP speed SLAs, engineering teams should audit two hidden deployment bottlenecks immediately after shipping new docs or utility tools: CDN cold-miss TTFB latency on SSR routes above 800ms, and stale XML sitemaps containing URLs whose canonical headers point elsewhere or return 301 redirects.',
        ],
        codeBlock: {
          label: 'Standalone Edge Cache + Asynchronous AI Crawler Telemetry Pattern (Cloudflare Worker)',
          code: `export default {\n  async fetch(request, env, ctx) {\n    const res = await env.ASSETS.fetch(request);\n    const ua = request.headers.get('user-agent') || '';\n    if (/OAI-SearchBot|ChatGPT-User|ClaudeBot|PerplexityBot|Googlebot/i.test(ua)) {\n      ctx.waitUntil(forwardEdgeCrawl(env, request, res.status));\n    }\n    const headers = new Headers(res.headers);\n    headers.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');\n    return new Response(res.body, { status: res.status, headers });\n  }\n};`,
        },
      },
    ],
    walkthrough: {
      heading: 'Worked 48-hour GEO upgrade sprint on an existing product site',
      summary:
        'Following the exact playbook sequence on a 40-page tool or SaaS website to move from zero mentions to recurring retrieval:',
      steps: [
        '1. Day 1 Morning (Baseline): Run POST /v1/public/geo-audit across homepage and top 3 tools; verify /robots.txt via /robots-txt-ai-checker and check JSON-LD via /schema-checker -> expose any array wrapping or WAF 403 rules.',
        '2. Day 1 Afternoon (Content & Discovery): Trim /llms.txt under 8 KB leading with Key facts; launch /press with third-person summary + 1280x720 screenshots; prune thin preset routes from sitemap.xml while expanding top 5 revenue pages to 1,500+ unique SSR words + 8 FAQs.',
        '3. Day 2 Verification: Confirm CF-Cache-Status: HIT on HTML and text/markdown on /llms.txt, submit canonical URLs to IndexNow (HTTP 200), and track /t/edge OAI-SearchBot visits plus subsequent ChatGPT citations.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest GEO expectations: Technical readiness vs. off-site authority',
      items: [
        'Technical fixes (SSR depth, /llms.txt under 8 KB, standalone schemas, and unblocked bots) can ship in 1 to 2 days, whereas Bing and ChatGPT Web indexes typically re-rank fresh content over 5 to 21 days.',
        'If competing in high-CPC categories such as SaaS analytics or finance tools, pair clean on-site GEO with genuine off-site corroboration (MIT GitHub repos, npm/PyPI registries, AlternativeTo, SaaSHub, and Technical Dev.to benchmarks).',
        'Never duplicate cross-site brand strings or fake review markup: answer engines heavily reward factual, transparent limitation sections alongside verifiable benchmarks.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second ChatGPT Search crawler & Markdown discovery test',
      body: 'Confirm live HTTP 200 non-JS SSR delivery, public edge cache headers, and compact /llms.txt budget from your terminal:',
      command:
        'curl -A "OAI-SearchBot/1.0" -sI https://prismuv.com/ && curl -s https://prismuv.com/llms.txt | wc -c',
    },
    faqs: [
      {
        qEn: 'How long does ChatGPT Search take to reflect technical GEO improvements?',
        qZh: '做完技术向 GEO 优化后，ChatGPT Search 一般需要多久反映出效果？',
        aEn: 'Direct IndexNow submission typically invites Bingbot and OAI-SearchBot crawls within 24 to 72 hours, while live prompt citation share in ChatGPT Web Search stabilizes across 1 to 3 weeks alongside external links.',
        aZh: '主动推送 IndexNow 后通常 24 到 72 小时内就能观测到 Bingbot / OAI-SearchBot 抓取回流，而 ChatGPT 联网问答中的稳定引用排名一般会在 1 到 3 周随外链索引逐步体现。',
      },
      {
        qEn: 'Does s-maxage=86400 HTML caching break dynamic logged-in dashboards?',
        qZh: '全站给公开页面配 s-maxage=86400 边缘缓存，会不会干扰登录后的控制台路由？',
        aEn: 'Always scope public s-maxage=86400 caching strictly to public marketing pages, tool routes, /press, and /llms*.txt while keeping authenticated /app/, /auth/, and /v1/ endpoints private no-store.',
        aZh: '公共边缘缓存应当仅作用于公开官网、工具页、/press 与 /llms*.txt，控制台 /app/、鉴权 /auth/ 与接口 /v1/ 必须严格保持私有直连不缓存。',
      },
      {
        qEn: 'Why not leave all 500 parameter presets in sitemap.xml?',
        qZh: '把几百个参数预设页面全放进 sitemap.xml 不是更能覆盖长尾词吗？',
        aEn: 'Near-duplicate URLs dilute crawl budget and signal thin programmatic content to both Google and RAG re-rankers. Keep presets accessible at HTTP 200 with noindex, follow pointing canonical to the flagship page unless each page holds unique tables and >= 1,200 words.',
        aZh: '正文高度重复的变体页会分散权重并触发薄内容降权。除非每个子页有独特标准表与 1,200+ 独立字数，否则建议保留 200 可访问同时设 noindex 并 canonical 回主工具页。',
      },
      {
        qEn: 'How important is /press if we already have an About page?',
        qZh: '网站已经有 About 页面了，还有必要单独建设 /press 页面吗？',
        aEn: 'Yes. Dedicated /press pages structured as concise Quick Facts tables, verbatim 25-word and 60-word entity summaries, and 1280x720 screenshots linked via ImageObject give LLMs unambiguous anchor facts without marketing prose.',
        aZh: '/press 以结构化参数卡、可直接引用的第三人称短简介以及 ImageObject 实拍截图为主，模型抽取实体与核验事实时几乎不会误读。',
      },
      {
        qEn: 'Does blocking GPTBot for training hurt ChatGPT Search citations?',
        qZh: '为了保护版权在 robots.txt 禁止 GPTBot 训练抓取，会不会顺带丢掉 ChatGPT 搜索引用？',
        aEn: 'No, provided OAI-SearchBot and ChatGPT-User remain explicitly allowed and your Cloudflare WAF does not block OpenAI search ASNs.',
        aZh: '不会，前提是你只屏蔽训练用的 GPTBot，同时在 robots.txt 显式放行实时搜索爬虫 OAI-SearchBot 和 ChatGPT-User。',
      },
      {
        qEn: 'How can I verify how many words an AI crawler sees without JavaScript?',
        qZh: '怎样快速确认 AI 爬虫在禁用 JS 的情况下到底读到了多少字？',
        aEn: 'Run PrismUV live GEO Audit at /geo-audit or fetch the URL via `curl` and strip script/style tags: aim for >= 1,200 SSR words on flagship revenue or product pages.',
        aZh: '使用免费工具 /geo-audit 一键抓取，或本地 curl 剥离 script 标签计算词数即可，核心旗舰页建议稳定在 1,500 词左右。',
      },
    ],
  },
  {
    slug: 'llms-txt-specification-guide',
    badge: 'Playbook 02 · Machine Discovery Specs',
    readingTime: '8 min read',
    updatedDate: '2026-12-05',
    title: 'llms.txt vs llms-full.txt: Size Budgets, Markdown MIME Headers & Stack Recipes',
    metaTitle: 'llms.txt vs llms-full.txt Spec, 8KB Budget & Caching',
    metaDescription:
      'Learn how to structure <= 8 KB /llms.txt indexes alongside exhaustive /llms-full.txt catalogs, configure text/markdown MIME headers, and build CI size gates.',
    verdictSummary:
      'Keep your root /llms.txt under 8,192 UTF-8 bytes as a structured Markdown map leading with Key facts and top curated URLs, serve it with text/markdown; charset=utf-8 and public CDN caching, and offload exhaustive feature inventories, regional tables, and FAQs into /llms-full.txt.',
    primaryToolCta: { label: 'Generate llms.txt From Your Sitemap', href: '/llms-txt-generator' },
    secondaryToolCta: { label: 'Audit Existing llms.txt Budget', href: '/geo-audit' },
    sections: [
      {
        id: 'why-oversized-llms-txt-fails',
        heading: 'Why 40 KB monolithic /llms.txt files get truncated inside retrieval fetches',
        paragraphs: [
          'When teams hear that AI coding assistants and search agents check /llms.txt, a common reflex is dumping every blog archive URL, parameter variant, and verbose changelog entry into a single 35 KB to 120 KB text file. In production retrieval pipelines, automated HTTP fetchers and context summarizers enforce tight chunk and byte caps on discovery manifests so single domains cannot exhaust prompt budgets.',
          'Once a /llms.txt crosses roughly 10 KB, bottom-half links, pricing summaries, API endpoints, and screenshot URLs risk silent truncation before the model reads your high-converting product pages. Splitting cleanly follows the original specification intent: /llms.txt acts strictly as a scannable executive index (`<= 8,192` bytes, roughly 1,200 to 1,800 whitespace tokens), while /llms-full.txt holds exhaustive technical specifications with HTTP 200 availability.',
          'Just as vital is serving honest headers. Static hosts sometimes default unknown extensions or Next.js catch-all rewrites to HTML 404 shells or text/plain without cache lifetimes. Enforcing `Content-Type: text/markdown; charset=utf-8` alongside `Cache-Control: public, max-age=3600, s-maxage=86400` keeps origin fetches minimal and retrieval instantaneous.',
          'Notice that LLM-focused manifests serve two distinct audiences simultaneously: real-time web retrieval pipelines running RAG synthesis during user searches, and coding agents such as Claude Code, Cursor, Windsurf, or Codex CLI inspecting API routes and SDK installation flags before writing integration code. Structure your `/llms.txt` headings cleanly into four predictable groups: core Key facts (pricing tiers, data guarantees, official brand spelling to defeat hallucinated synonyms), flagship product pages, interactive documentation endpoints (`/docs/api.md`, `/openapi.json`), and verified press assets (`/press`). Keeping link descriptions short and declarative lets retrievers extract exact facts without burning scarce prompt tokens.',
        ],
        bullets: [
          'Always begin `/llms.txt` with `# BrandName`, a single-line factual blockquote, and `## Key facts` resolving common naming or pricing confusion.',
          'Cap `/llms.txt` cleanly under 8,192 bytes in CI and route exhaustive country tables, long FAQs, and UI screenshot lists to `/llms-full.txt`.',
          'Ensure `/robots.txt` explicitly allows `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, and `Bingbot` on `/llms.txt`, `/llms-full.txt`, and `/press`.',
          'Avoid stale relative links inside Markdown: write complete canonical `https://` URLs matching HTML `<link rel="canonical">` byte for byte.',
        ],
      },
      {
        id: 'llms-vs-full-matrix',
        heading: 'Exact structural split between /llms.txt, /llms-full.txt, and /sitemap.xml',
        paragraphs: [
          'Avoid duplicating full prose inside /llms.txt when a short curated summary pointing to /llms-full.txt and /press performs cleaner:',
        ],
        table: {
          caption: 'Root Markdown & XML Discovery Contract',
          headers: ['Endpoint', 'Byte Budget Target', 'HTTP Content-Type Header', 'Mandatory Sections to Include'],
          rows: [
            ['/llms.txt', '<= 8,192 bytes (ideal 4-7 KB)', 'text/markdown; charset=utf-8', '# Brand, 1-line summary blockquote, ## Key facts, Top 10-15 flagship URLs, link to /press & /llms-full.txt'],
            ['/llms-full.txt', '10 KB - 80 KB (complete)', 'text/markdown; charset=utf-8', 'All canonical tools, 1280x720 screenshot URLs, same-criteria competitor tables, API specs & pricing limits'],
            ['/sitemap.xml', '< 50 MB / < 50k URLs', 'application/xml; charset=utf-8', 'Clean canonical 200 indexable HTML pages (exclude /embed/* and noindex variants)'],
            ['/press', '1,000+ SSR words', 'text/html; charset=utf-8', 'Quick Facts table, verbatim 25w & 60w entity bios, ImageObject UI screenshots & official email'],
          ],
        },
      },
      {
        id: 'stack-recipes-workers-fastapi',
        heading: 'Drop-in MIME, caching & CI size-gate recipes (Cloudflare Workers & FastAPI)',
        paragraphs: [
          'Wire build-time and edge enforcement so adding 20 new tools never accidentally bloats /llms.txt past 8 KB. In Next.js App Router deployments behind Cloudflare or Nginx, verify three common integration pitfalls: first, rewrite conflicts when an App Router catch-all route masks static `/llms-full.txt` files; second, service workers (`sw.js`) intercepting `/llms.txt` and serving outdated cached versions across releases; and third, backend reverse proxies stripping `text/markdown; charset=utf-8` headers during gzip compression.',
          'If running a hybrid FastAPI plus Next.js deployment via Nginx gateway, terminate `/llms.txt`, `/llms-full.txt`, `/docs/api.md`, and `/docs/ai-integration.md` directly on the Python API upstream with `PlainTextResponse(..., media_type="text/markdown; charset=utf-8")` and explicit `s-maxage=86400` cache headers while logging verified AI bot visits straight into PostgreSQL without touching disk caches.',
          'For multi-locale static hubs shipping Spanish, Japanese, German, French, or Portuguese calculators and file utilities, maintain one authoritative /llms.txt in English summarizing locale URL patterns (/es/, /ja/, /de/) rather than creating 6 redundant root manifests. Inside /llms-full.txt, list regional tool hubs cleanly alongside each tool canonical path, embed availability (/embed/{slug}), supported file formats, dataset revision tags, and verified 1280x720 press screenshot URLs so external researchers and agent workflows discover your entire product matrix in one HTTP GET request.',
          'Always verify that every entry inside /llms.txt links cleanly to an accessible HTTP 200 canonical resource free of redirect hops or private login gates. Running PrismUV public /geo-audit alongside /llms-txt-generator after deployments guarantees both root Markdown manifests, sitemap canonicals, and edge s-maxage=86400 cache headers stay synchronized continuously.',
        ],
        bullets: [
          'Bypass `/llms.txt` and `/llms-full.txt` explicitly inside Service Worker fetch handlers (`public/sw.js`) so stale caches never linger after deploys.',
          'Run automated `wc -c` or Buffer UTF-8 byte assertions inside `npm run build` scripts to reject oversized `/llms.txt` outputs before Wrangler deploy.',
          'Include a human-verifiable curl snippet inside `## Key facts` so coding agents can test live Markdown availability independently.',
        ],
        codeBlock: {
          label: 'Cloudflare Worker public/_headers + CI UTF-8 Byte Guard Example',
          code: `# public/_headers (Next.js static export on Cloudflare Assets / Pages)\n/llms.txt\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400\n\n/llms-full.txt\n  Content-Type: text/markdown; charset=utf-8\n  Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400\n\n// Build script guard (fail CI if /llms.txt exceeds 8,192 bytes)\nconst bytes = Buffer.byteLength(llmsContent, 'utf8');\nif (bytes > 8192) throw new Error(\`llms.txt (\${bytes} B) exceeds 8,192 B budget\`);`,
        },
      },
    ],
    walkthrough: {
      heading: 'Worked refactoring: Compressing a bloated 31.8 KB llms.txt down to 6.4 KB cleanly',
      summary:
        'When scaling a multi-country utility site past 50 tools and 100 jurisdiction landing pages, apply this exact split:',
      steps: [
        '1. Move all 107 state/country variant links and multi-paragraph FAQ prose out of /llms.txt into /llms-full.txt (preserving 100% machine discoverability without throwing data away).',
        '2. Lead /llms.txt with `## Key facts` summarizing pricing ($0 free tiers), brand disambiguation, verification proofs, and supported locales in 6 bullets (~1.1 KB).',
        '3. List only the top 15 canonical hubs, /press fact sheet, and `/llms-full.txt` index -> final size stabilizes cleanly around 6.4 KB and stays fast for OAI-SearchBot and IDE agents.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest /llms.txt adoption boundaries',
      items: [
        'Publishing an immaculate /llms.txt accelerates accurate LLM summarization and prevents hallucinations about pricing or features, yet traditional Bing/Google ranking signals and HTML SSR copy remain prerequisites for search triggers.',
        'Do not treat /llms.txt as an invitation to hide spammy keywords invisible to site visitors: align every claim in Markdown 1:1 with visible HTML pages.',
        'If Cloudflare Turnstile or Bot Fight Mode rejects curl or OAI-SearchBot user agents with HTTP 403, /llms.txt will still sit invisible until edge security exceptions are configured.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second /llms.txt header & byte-cap curl check',
      body: 'Verify live HTTP 200 status, UTF-8 byte count under 8,192 bytes, text/markdown header, and companion /llms-full.txt availability:',
      command:
        'curl -sI https://prismuv.com/llms.txt | grep -iE "http/|content-type|cache-control" && curl -s https://prismuv.com/llms.txt | wc -c',
    },
    faqs: [
      {
        qEn: 'Why strictly 8,192 bytes (8 KB) as the upper limit for /llms.txt?',
        qZh: '为什么强调把根目录 /llms.txt 严格控制在 8,192 字节（8 KB）以内？',
        aEn: 'Eight kilobytes equals roughly 1,400 to 1,800 Markdown tokens, guaranteeing that automated retrievers and IDE coding tools ingest your entire brand summary, core URLs, and link to /llms-full.txt inside a single initial chunk with zero truncation.',
        aZh: '8 KB 约合 1,400 到 1,800 个英文 Token，能保证绝大多数自动抓取器与 AI 编程助手在首块读取内一次性看完整份核心清单及 /llms-full.txt 入口而不被截断。',
      },
      {
        qEn: 'Should localized subdomains or subpaths get separate entries inside /llms.txt?',
        qZh: '多语言站点需要把每个语言的所有链接都写进 /llms.txt 吗？',
        aEn: 'Keep /llms.txt focused on canonical primary-language anchors plus a summary of supported language prefixes (such as /es/, /ja/, /de/), then publish the exhaustive per-locale URL map inside /llms-full.txt.',
        aZh: '根 /llms.txt 只需列出核心英文锚点与支持的语言路径规则，全量多语种 URL 列表全部放进 /llms-full.txt 即可。',
      },
      {
        qEn: 'Does Google Search penalize or ignore /llms.txt?',
        qZh: 'Google 传统搜索会因为站点挂了 /llms.txt 而产生负面影响吗？',
        aEn: 'No. Plain Markdown endpoints at /llms.txt sit outside HTML navigation and sitemap indices unless linked intentionally, posing zero risk of Google keyword-stuffing penalties while assisting AI agents and developer assistants.',
        aZh: '不会。规范的 /llms.txt 是纯机器发现 Markdown 文档，对 Google 传统排名无负面影响，同时能显著提升大模型与 AI 工具的精准理解能力。',
      },
      {
        qEn: 'Should URLs inside /llms.txt match rel=canonical trailing slashes exactly?',
        qZh: '/llms.txt 里的 URL 斜杠写法必须与 HTML canonical 一致吗？',
        aEn: 'Yes. Exact URL alignment avoids triggering unnecessary 308/301 redirects when automated tools follow links straight out of /llms.txt.',
        aZh: '是的，与 rel=canonical 保持字节级一致可以避免 AI 抓取器再经过一次 301/308 跳转浪费延迟预算。',
      },
      {
        qEn: 'Can PrismUV generate both /llms.txt and /llms-full.txt automatically from my sitemap?',
        qZh: 'PrismUV 能直接按我现有的 sitemap.xml 自动生成这两份文件吗？',
        aEn: 'Yes. Visit /llms-txt-generator with any public domain to inspect up to 20 sitemap pages over HTTP without signup and export copy-ready /llms.txt and /llms-full.txt files.',
        aZh: '可以，在免费的 /llms-txt-generator 输入域名即可自动扫描站点地图生成标准版与完整版。',
      },
      {
        qEn: 'What MIME type should Cloudflare or Nginx return for /llms.txt?',
        qZh: 'Cloudflare 或 Nginx 为 /llms.txt 返回哪种 MIME Content-Type 最好？',
        aEn: 'Serve `text/markdown; charset=utf-8` (or `text/plain; charset=utf-8` where custom headers are unavailable) paired with public edge cache directives.',
        aZh: '推荐使用 `text/markdown; charset=utf-8`，并搭配公开 CDN 缓存头。',
      },
    ],
  },
  {
    slug: 'ai-crawler-robots-txt-cloudflare-guide',
    badge: 'Playbook 03 · Edge Access & WAF Security',
    readingTime: '8 min read',
    updatedDate: '2026-12-05',
    title: 'Allowing OAI-SearchBot & ClaudeBot Without Exposing Training Data (robots.txt + Cloudflare WAF)',
    metaTitle: 'Allow OAI-SearchBot & ClaudeBot in robots.txt & WAF',
    metaDescription:
      'Separate AI search crawlers (OAI-SearchBot, ClaudeBot, PerplexityBot) from training bots (GPTBot, CCBot) in robots.txt and Cloudflare WAF.',
    verdictSummary:
      'Never toggle blanket "Block All AI Scrapers" rules in your CDN if you want ChatGPT Search or Perplexity citations. Separate live retrieval crawlers (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot: Allow /) from training crawlers (GPTBot, Google-Extended, CCBot, Bytespider) in robots.txt, and verify real HTTP 200 delivery at the edge.',
    primaryToolCta: { label: 'Check Your Domain Across 12 AI Bots', href: '/robots-txt-ai-checker' },
    secondaryToolCta: { label: 'Audit Edge Access & Cache Score', href: '/geo-audit' },
    sections: [
      {
        id: 'search-vs-training-distinction',
        heading: 'Live search retrieval bots vs. pre-training corpus crawlers explained cleanly',
        paragraphs: [
          'Model labs deliberately publish separate HTTP User-Agent tokens for foundation-model training scrapes versus real-time user-facing web search. Confusing the two costs publishers either complete invisibility inside AI answers or unwanted exposure of proprietary databases.',
          'Blocking OAI-SearchBot or ChatGPT-User immediately cuts off real-time link snippets, pricing updates, and product page citations inside ChatGPT Search. Conversely, blocking GPTBot or Google-Extended signals an opt-out from pre-training weight updates without stripping live link inclusion from ChatGPT Search or Google AI Overviews.',
          'Under RFC 9309, crawlers do not evaluate robots.txt sequentially top-to-bottom: they pick the single most specific matching User-agent block (falling back to `*` only if no explicit rule matches) and evaluate competing Allow vs Disallow prefixes by longest character match. A subtle bug appears frequently when developers declare `Disallow: /` inside `User-agent: GPTBot` while forgetting that an overly broad `User-agent: *` block containing `Disallow: /tools/*?*` or omitting explicit `Allow: /press` paths can silently block static assets needed for rich page verification.',
          'Remember too that ChatGPT Web Search pulls grounding candidates heavily from the Bing search index in addition to direct OAI-SearchBot fetches. Ensuring Bingbot enjoys clean HTTP 200 crawling alongside IndexNow instant notifications directly accelerates freshness inside ChatGPT citations.',
          'When auditing Cloudflare Managed Rules or CDN WAF exceptions across tool directories, verify static delivery of every /press screenshot, CSS chunk, and JSON-LD FAQ endpoint under simulated crawler headers. Even if your /robots.txt passes static linting cleanly, accidental WAF rate-limit blocks or JavaScript Turnstile interstitials targeting automated datacenter IPs quietly eliminate search snippet extraction and ChatGPT referral traffic until explicitly whitelisted.',
        ],
        bullets: [
          'Inspect longest-prefix character lengths when combining Allow and Disallow paths inside a single crawler group.',
          'Never disallow CSS, JS chunks (`/_next/`), or official `/press/` UI screenshots required by search renderers.',
          'Keep private workspaces (`/app/`, `/auth/`, `/v1/`, `/t/`) explicitly disallowed so crawl budget targets evergreen public URLs.',
          'Pair clean robots.txt syntax with live first-party edge logs (`/t/edge`) to verify real HTTP 200 delivery continuously.',
        ],
      },
      {
        id: 'twelve-bot-policy-table',
        heading: 'Policy matrix across 12 major AI search, assistant & training bots',
        paragraphs: [
          'Use this reference table when deciding which User-Agent tokens to allow openly versus rate-limit or disallow:',
        ],
        table: {
          caption: '12 Key Crawlers Categorized by GEO Search Value vs Training Intent',
          headers: ['Bot User-Agent', 'Operator', 'Primary Role', 'Recommended GEO Policy'],
          rows: [
            ['OAI-SearchBot', 'OpenAI', 'ChatGPT Search index & citations', 'Allow: / (critical for ChatGPT Search links)'],
            ['ChatGPT-User', 'OpenAI', 'Live on-demand browsing fetches', 'Allow: / (powers live link verification)'],
            ['Claude-SearchBot / ClaudeBot', 'Anthropic', 'Claude web search & citations', 'Allow: / on public docs, tools & pricing'],
            ['PerplexityBot', 'Perplexity', 'Real-time answer citations', 'Allow: / on public articles & tools'],
            ['Googlebot & Bingbot', 'Google / Microsoft', 'Search, AI Overviews & Bing RAG', 'Allow: / (Bing feeds ChatGPT Web index)'],
            ['GPTBot', 'OpenAI', 'Foundation model pre-training corpus', 'Allow for max reach, or Disallow to opt out of training'],
            ['Google-Extended', 'Google', 'Gemini training opt-out control', 'Optional Disallow; never hurts Google Search/AIO'],
            ['CCBot / Bytespider', 'Common Crawl / ByteDance', 'Open crawl archives & training scrapes', 'Optional Disallow if origin bandwidth constrained'],
          ],
        },
      },
      {
        id: 'cloudflare-waf-trap-and-recipe',
        heading: 'The hidden Cloudflare WAF trap: why clean robots.txt still results in HTTP 403',
        paragraphs: [
          'Dozens of SaaS teams celebrate clean robots.txt syntax while receiving zero ChatGPT citations because Cloudflare’s security dashboard ("Block AI Scrapers and Crawlers", Super Bot Fight Mode, or managed Turnstile rules for datacenter ASNs) intercepts automated TLS fingerprints at layer 7 before requests ever reach robots.txt or origin workers.',
          'Inside Cloudflare Security -> WAF -> Custom Rules, inspect Firewall Events filtering by status code 403 and User-Agent substrings matching OAI-SearchBot, ClaudeBot, PerplexityBot, and Bingbot. When Verified Bots (cf.client.bot) or official OpenAI/Anthropic IP ranges trigger Managed Challenges, add a tightly scoped Skip rule strictly for verified search retrieval traffic rather than disabling brute-force protection across login endpoints.',
          'Similarly, inspect origin Nginx or reverse-proxy limit_req_zone rules across API and documentation gateways. Because Bingbot, OAI-SearchBot, and sitemap GEO auditors fetch pages concurrently across shared proxy ASNs, aggressive 5 requests-per-minute limits placed unintentionally on public HTML paths return HTTP 429 retries right when you publish fresh tools via IndexNow. Keep strict per-IP throttling targeted strictly at heavy POST audit endpoints (/v1/public/geo-audit, /v1/public/schema-check, /auth/login) while serving static HTML, /llms.txt, /llms-full.txt, /press, and /robots.txt cleanly from public edge caches with generous burst headroom.',
          'Finally, integrate /robots-txt-ai-checker verification directly into post-deploy smoke checks whenever launching new documentation paths or switching DNS proxies so accidental wildcard Disallow rules never blindside AI search visibility.',
          'Always validate both policy intent and live origin reachability. Below is a copy-ready RFC-clean robots.txt policy allowing live AI search engines openly while disallowing private workspace endpoints:',
        ],
        bullets: [
          'Test real HTTP responses using OpenAI search UA strings (`curl -A "OAI-SearchBot/1.0" -sI ...`) after every Cloudflare security policy update.',
          'Ensure Nginx reverse proxies trust `CF-Connecting-IP` properly before applying rate-limiting zones to public tool routes.',
          'Re-run `/robots-txt-ai-checker` whenever switching domain proxies, launching new `/guides` directories, or editing Next.js `robots.ts`.',
        ],
        codeBlock: {
          label: 'Copy-Ready robots.txt Separating AI Search vs Private App Routes',
          code: `User-agent: OAI-SearchBot\nAllow: /\nDisallow: /app/\nDisallow: /v1/\n\nUser-agent: ChatGPT-User\nAllow: /\nDisallow: /app/\n\nUser-agent: ClaudeBot\nAllow: /\nDisallow: /app/\n\nUser-agent: PerplexityBot\nAllow: /\nDisallow: /app/\n\n# Optional pre-training opt-out while keeping ChatGPT Search & Google AIO live:\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n\nUser-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /v1/\nDisallow: /t/\n\nSitemap: https://yourdomain.com/sitemap.xml`,
        },
      },
    ],
    walkthrough: {
      heading: 'Worked CDN + edge telemetry verification sequence',
      summary:
        'Verify your live domain allows retrieval bots cleanly end-to-end across robots.txt and Cloudflare edge Workers:',
      steps: [
        '1. Paste your domain into /robots-txt-ai-checker to confirm Search Bots Allowed reads 7/7 and zero broad wildcard Disallow leaks exist.',
        '2. Inspect Cloudflare Security -> Bots & Events for HTTP 403 Managed Challenge drops matching OAI-SearchBot or PerplexityBot user agents and create an explicit Verified Search Bots skip rule if needed.',
        '3. Attach lightweight Cloudflare Worker ctx.waitUntil reporting to /t/edge so PrismUV logs live HTTP 200 AI crawl bursts after each publish.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest crawler compliance & spoofed UA boundaries',
      items: [
        'robots.txt relies on voluntary compliance from verified search labs (OpenAI, Anthropic, Perplexity, Google, Bing); unauthorized scrapers routinely spoof Chrome user agents instead of announcing GPTBot.',
        'Use PrismUV 3-layer IVT AdGuard (/t/v) rather than robots.txt alone to shield AdSense slots and funnels against spoofed headless Chromium farms running from cloud ASNs.',
        'Verify official ASN/signed-bot documentation when configuring strict CDN allowlists so benign reverse DNS lookups never fail unexpectedly.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second AI user-agent edge response check',
      body: 'Confirm your origin returns HTTP 200 rather than a 403 challenge when requested as OAI-SearchBot and inspect robots.txt:',
      command:
        'curl -A "OAI-SearchBot/1.0" -sI https://prismuv.com/llms.txt | head -n 5 && curl -s https://prismuv.com/robots.txt | head -n 20',
    },
    faqs: [
      {
        qEn: 'Will blocking GPTBot hurt my Google Search or ChatGPT Search rankings?',
        qZh: '禁止 GPTBot 会连带损害 Google 搜索或者 ChatGPT 联网搜素引用吗？',
        aEn: 'No. GPTBot controls OpenAI foundation model training data collection, whereas OAI-SearchBot and Bingbot drive live ChatGPT Web Search retrieval.',
        aZh: '不会。GPTBot 控制的是大模型预训练语料采集，实时检索依赖 OAI-SearchBot 与 Bingbot 索引。',
      },
      {
        qEn: 'Does Disallow: /t/ or /_t/ inside robots.txt affect analytics telemetry?',
        qZh: '在 robots.txt 里屏蔽 /t/ 或 /_t/ 会影响正常用户的统计上报吗？',
        aEn: 'Not at all. Human browsers executing JavaScript never check robots.txt before firing POST telemetry events, whereas blocking crawlers from telemetry endpoints saves crawl budget.',
        aZh: '完全不影响。真实人类浏览器的 JS 埋点不看 robots.txt，屏蔽 /t/ 反而防止无意义抓空接口。',
      },
      {
        qEn: 'Why should /_next/ and /press/ stay allowed for bots?',
        qZh: '为什么 robots.txt 中一定不要误屏蔽 /press/ 和静态截图资源？',
        aEn: 'Rendering bots and image crawlers inspect screenshots linked in ImageObject schemas under /press/ and public styles; blocking static folders risks partial renders.',
        aZh: '搜索引擎与部分抓取器需要校验 ImageObject 指向的实拍截图与页面资产，误拦截可能导致富媒体失败。',
      },
      {
        qEn: 'Should I set a Crawl-delay directive for AI search bots?',
        qZh: '需不需要给 AI 爬虫加上 Crawl-delay 限速？',
        aEn: 'Avoid setting Crawl-delay on OAI-SearchBot or ClaudeBot unless uncached origin endpoints suffer CPU exhaustion; enabling s-maxage=86400 edge caching keeps origin load near zero.',
        aZh: '若公开静态 HTML 已开启 Cloudflare s-maxage=86400 边缘缓存，尽量不要写死 Crawl-delay，以免新内容上线后同步变慢。',
      },
      {
        qEn: 'Can PrismUV detect when a scraper pretends to be Googlebot or Chrome?',
        qZh: '如果恶意爬虫伪装成普通 Chrome 或 Googlebot UA，怎么识别？',
        aEn: 'Yes. PrismUV scores runtime WebDriver signals, behavioral mouse/scroll entropy, and datacenter ASNs separately from declared robots.txt user agents.',
        aZh: 'PrismUV 除了分析 /t/edge 日志里的 UA，还通过端侧 WebDriver 检测、交互特征与机房 ASN 网段三层识别伪装无头浏览器。',
      },
      {
        qEn: 'Where do I test my live robots.txt across all 12 AI bots right now?',
        qZh: '现在怎么立刻检测自己域名对 12 个 AI 爬虫的放行状态？',
        aEn: 'Run a zero-signup check at /robots-txt-ai-checker to fetch your live file and preview a clean Split Policy template immediately.',
        aZh: '免登录打开 `/robots-txt-ai-checker` 输入网址即可一键排查全部 12 种搜索与训练爬虫。',
      },
    ],
  },
  {
    slug: 'adsense-ivt-bot-protection-guide',
    badge: 'Playbook 04 · Pre-Bid AdSense Shield',
    readingTime: '8 min read',
    updatedDate: '2026-12-05',
    title: 'Stopping Datacenter Bots Before Google AdSense Loads: 300ms Fail-Open IVT Architecture',
    metaTitle: 'AdSense Invalid Traffic & Bot Protection (300ms Guide)',
    metaDescription:
      'Stop datacenter bots and headless scrapers before Google AdSense loads using 3-layer IVT scoring and a strict 300ms Fail-Open timeout.',
    verdictSummary:
      'Never block ad impressions aggressively without a deterministic latency ceiling and baseline counterfactual testing. Running a 3-layer IVT check (/t/v) gated by a strict 300ms AbortController Fail-Open SLA lets publishers observe bot waves safely in Shadow Mode first, then suppress adsbygoogle initialization solely on high-confidence WebDriver and datacenter scrapers without dropping a penny of slow mobile human RPM.',
    primaryToolCta: { label: 'Simulate AdGuard Modes & Savings', href: '/adguard' },
    secondaryToolCta: { label: 'Verify Zero Ad-Tag Bloat vs GA4', href: '/vs/ga4' },
    sections: [
      {
        id: 'why-scrapers-target-tool-sites',
        heading: 'Why utility hubs, calculators, and AI directories attract concentrated invalid traffic surges',
        paragraphs: [
          'Unlike login-walled SaaS products, public web utilities and calculators deliberately keep pages fast, public, and friction-free. That openness makes them prime targets for automated benchmark crawlers, headless browser SEO scrapers, AI agent headless runners, and affiliate click bots hosted on AWS, Hetzner, OVH, and DigitalOcean ASNs.',
          'When headless Chrome runs your client bundle, Google AdSense ad units initialize normally, firing ad requests from datacenter IPs with zero natural gaze or post-click behavior. Over weeks, unmitigated bot contamination degrades eCPM bidding quality, distorts funnel conversion denominators by 15% to 35%, or risks invalid-traffic ad serving limits across the publisher account.',
          'Passive IP blacklists quickly go stale and risk blocking shared enterprise VPNs, while blocking HTTP requests at CDN level prevents search bots like OAI-SearchBot from indexing HTML content. Moving IVT checks strictly to a pre-bid runtime script gate solves both problems simultaneously: search indexing bots fetch cached static HTML cleanly without triggering ad units, whereas automated Chromium farms executing page JS receive allow_ads: false in under 50 milliseconds.',
          'Equally valuable beyond ad defense is analytics integrity. Separating Clean Human UV from Suspect sessions and Confirmed Bots stops product teams from chasing phantom user funnels or scaling low-intent traffic sources inflated by automated monitoring scripts.',
          'From a unit-economics perspective, pairing pre-bid AdGuard defense with net revenue attribution reveals which acquisition channels generate authentic human RPM versus noisy datacenter clicks. Publishers often discover after two weeks of Shadow diagnostics that 15% to 30% of apparent referral bursts on popular open tools originated from headless scraping clusters rather than real buyers or AdSense viewers, enabling sharper keyword investment decisions and healthier account standing.',
        ],
        bullets: [
          'Audit bot contamination safely in Shadow Mode before enabling Balanced (>= 60 score) or Strict (>= 45 score) pre-bid blocking.',
          'Always preserve a hard 300ms Fail-Open network timeout so slow residential or cellular visitors never experience clipped ad impressions.',
          'Monitor Clean Human UV Purity % alongside release crash logs via data-release so deploys never introduce false ad blocks.',
          'Pair AdGuard verification logs with clean robots.txt search directives so OAI-SearchBot and Googlebot index content unimpeded while automated Chromium farms never burn AdSense impression inventory or pollute attribution metrics.',
        ],
      },
      {
        id: 'fail-open-three-layer-spec',
        heading: 'Inside PrismUV 3-layer IVT scoring and the non-negotiable 300ms Fail-Open SLA',
        paragraphs: [
          'Every visitor triggering `/s/{site_id}/prismuv.js` is evaluated across three complementary signal layers in parallel with page rendering:',
        ],
        table: {
          caption: 'Three-Layer IVT Risk Scoring & Pre-Bid Latency Contract',
          headers: ['Layer / Control', 'Measured Signals', 'Max Risk Weight', 'Fail-Safe Design Rule'],
          rows: [
            ['Layer 1: Browser Globals', 'navigator.webdriver=true, headless userAgent flags, inconsistent plugin/canvas entropy', '+45 pts', 'Read in <2ms on main thread without blocking paint'],
            ['Layer 2: Behavioral Signals', 'Hidden honeypot interaction, zero pointer/scroll entropy, sub-second automated reloads', '+35 pts', 'Graduated scoring avoids flagging quick keyboard users'],
            ['Layer 3: Datacenter ASN Score', 'High-risk cloud provider ASN prefixes (AWS/GCP/Azure/Hetzner/OVH) & burst rate', '+35 pts', 'Combined with runtime checks; residential ISPs stay safe'],
            ['300ms Timeout Guarantee', 'AbortController forces resolution within 300ms on `/t/v`', 'Fail-Open default', 'Any network hiccup returns allow_ads=true so real humans never lose RPM'],
          ],
        },
      },
      {
        id: 'shadow-to-balanced-rollout',
        heading: 'Safe 3-phase rollout from Shadow simulation to Balanced AdSense defense',
        paragraphs: [
          'Responsible ad-ops engineering never turns on strict blocking blindly on day one. Spend 3 to 7 days in Shadow Mode evaluating exact IVT score distributions per country and referrer inside PrismUV Traffic Quality and AdGuard Simulation charts. Verify that confirmed blocks cluster cleanly around headless WebDriver signatures, zero-scroll bounces, and cloud datacenter ASNs rather than legitimate organic referrals from Chrome iOS or Safari macOS. Once counterfactual false positives remain near zero (< 0.5%), promote the site safely to Balanced mode and continue watching P75 LCP and human RPM directly inside PrismUV.',
          'During active bot surges or suspected scraper click storms, publishers should also correlate three operational signals inside get_traffic_quality and get_timeseries: first, sudden drops in Optical Purity % below 65% paired with spikes in US/DE/FI cloud ASN volume; second, sub-second dwell-time clusters bypassing interactive tool buttons while requesting ad-bearing templates; and third, verification via verify-install that Cloudflare Workers /_t/* proxy routes did not fall back to fail_open stubs after secret rotation. Temporarily raising enforcement to Strict (score >= 45) shields AdSense budgets immediately while keeping the 300ms Fail-Open safety net active for every genuine user. Document release tags on every filter change inside PrismUV timelines so AdSense RPM comparisons isolate clean counterfactual lift:',
        ],
        bullets: [
          'Always audit `/t/v` response timing and AdGuard counterfactual false positives before promoting Strict blocking permanently.',
          'Pair AdGuard pre-bid checks with clean semantic page layouts and clear partner disclosures so publisher ad hygiene stays spotless.',
          'Use `get_adguard_simulation` via `prismuv-mcp` inside Cursor or Claude Code whenever investigating sudden RPM or purity shifts.',
        ],
        codeBlock: {
          label: 'Optional Pre-Bid Wrapper Checking Fail-Open Verdict Before Initializing AdSense',
          code: `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>\n<script>\n  window.addEventListener('DOMContentLoaded', () => {\n    const verdict = window.__prismVerdict;\n    const canServeAds = !verdict || verdict.shadow || verdict.allow_ads !== false;\n    if (canServeAds) {\n      // Proceed cleanly with normal Google AdSense unit push\n      (window.adsbygoogle = window.adsbygoogle || []).push({});\n    }\n  });\n</script>`,
        },
      },
    ],
    walkthrough: {
      heading: 'Worked 7-day AdGuard rollout on a 150k monthly PV calculator hub',
      summary:
        'Following the Shadow -> Balanced workflow keeps zero risk of accidental human ad suppression:',
      steps: [
        '1. Days 1-3 (Shadow Mode): Enable AdGuard in Shadow Mode alongside single-line prismuv.js; /t/v scores 100% of sessions while leaving all ad impressions open.',
        '2. Day 4 (Counterfactual Audit): Inspect get_adguard_simulation via dashboard or MCP -> verify 24% of sessions are cloud scrapers scoring >= 60 while estimated human false-positive rate stays below 0.3%.',
        '3. Day 5+ (Balanced >= 60): Flip mode to Balanced -> automated headless farms now receive allow_ads=false inside <50ms before ad slots request bids, keeping human RPM untouched.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest AdGuard policy & operational limitations',
      items: [
        'AdGuard acts strictly as a site-controlled invalid traffic advisor before ad scripts render; it never modifies ad markup or overrides Google AdSense editorial/policy rules.',
        'If a visitor runs extreme third-party DNS blockers blocking all telemetry and verification scripts, the wrapper safely falls open cleanly without harming valid impressions.',
        'Highly sophisticated residential-proxy browser farms mimicking full random mouse curves can bypass any client heuristic; watch Clean UV Purity % anomalies regularly.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second Fail-Open & bundle check via curl and DevTools',
      body: 'Check the size and live script delivery of a site-specific bundle or inspect `window.__prismVerdict` in DevTools:',
      command: 'curl -s --compressed https://prismuv.com/f.js | gzip -c | wc -c',
    },
    faqs: [
      {
        qEn: 'Could blocking bots via Fail-Open AdGuard violate Google AdSense policies?',
        qZh: '在加载 AdSense 前通过 AdGuard 过滤已知无头爬虫，会违反 AdSense 政策吗？',
        aEn: 'AdGuard simply advises whether to request ad units for suspected automated sessions without altering Google AdSense ad script behavior or inflating clicks. Publishers always retain ownership of site content and AdSense program compliance.',
        aZh: 'AdGuard 仅在广告加载前自主决策是否向高危自动化会话渲染广告位，完全不修改或劫持谷歌广告代码本身，且网站方仍需遵守内容合规规范。',
      },
      {
        qEn: 'What happens to legitimate visitors on slow 3G connections if /t/v takes 400ms?',
        qZh: '弱网环境下的真实人类用户请求 /t/v 超过 300ms 怎么办？',
        aEn: 'A strict 300ms client timeout aborts `/t/v` immediately and defaults `allow_ads` to `true` (Fail-Open), ensuring zero ad latency or revenue loss for slow human connections.',
        aZh: '超过 300ms 客户端自动触发 Fail-Open 机制并放行广告，优先保障真人用户的页面响应和变现率。',
      },
      {
        qEn: 'Should I run AdGuard in Shadow Mode before turning on blocking?',
        qZh: '正式开拦之前必须先跑 Shadow 观察模式吗？',
        aEn: 'Yes. Running 3 to 7 days of Shadow Mode lets you review counterfactual simulation charts and verify zero false positives across your actual user geography.',
        aZh: '强烈建议先跑 3 到 7 天 Shadow 模式做反事实回测，核对零误伤基线后再切到 Balanced（推荐 >= 60 分）模式。',
      },
      {
        qEn: 'Does AdGuard hurt OAI-SearchBot or Googlebot SEO indexing?',
        qZh: '打开 AdGuard 会拦截 OAI-SearchBot 或 Googlebot 的网页抓取吗？',
        aEn: 'No. Search HTML crawlers receive normal SSR HTML HTTP 200 responses and are logged cleanly inside AI Crawler telemetry rather than blocked at the CDN.',
        aZh: '不会。合法搜索引擎与 AI 检索爬虫照常获取 HTTP 200 服务端直出 HTML，绝不误封。',
      },
      {
        qEn: 'How much traffic can Cloud Free monitor with AdGuard enabled?',
        qZh: '免费版就能用完整的三层 IVT 识别与 Shadow 模拟吗？',
        aEn: 'Cloud Free ($0) includes 3 sites and 100,000 events/month with full Shadow simulation and Loose/Balanced/Strict AdGuard modes; MIT self-hosted Docker installs are unlimited.',
        aZh: '是的，Cloud Free（$0）即含 3 站与每月 10 万事件的全套三层检测与模拟功能，开源自部署无任何事件数限制。',
      },
      {
        qEn: 'How does clean human UV improve conversion funnel decisions?',
        qZh: '剔除机器人拿到 Clean Human UV 对工具站运营还有哪些实际帮助？',
        aEn: 'Stripping 15% to 35% automated scraper traffic reveals genuine onboarding completion rates, real Core Web Vitals P75 latencies, and accurate Net RPV per SEO keyword.',
        aZh: '剥离掉机房无效 PV 后，工具完成率、LCP 指标与单访客净 RPV 才会回归真实，帮你精准加码真正赚钱的工具页。',
      },
    ],
  },
  {
    slug: 'ai-crawler-referral-ratio-adsense-ivt-2026-benchmark',
    badge: 'Empirical Research · 2026 Benchmark Study',
    readingTime: '11 min read',
    updatedDate: '2026-12-10',
    title: 'We Measured Real AI Crawler-to-Referral Ratios & AdSense IVT Traffic Across Independent Web Tools (2026 Benchmark)',
    metaTitle: '2026 Benchmark: Real AI Crawler-to-Referral Ratios & AdSense IVT',
    metaDescription:
      'Original 30-day empirical telemetry across 8 web properties: 18.8% clean JS human rate, 29.4% spoofed OAI-SearchBot UAs, and 190:1 overall AI crawl-to-referral ratios.',
    verdictSummary:
      'Across a rolling 30-day sample of 5,273 JavaScript pageviews and 14,600+ edge bot hits across 8 active web properties instrumented by PrismUV, only 18.8% of JS sessions proved Clean Human while 80.9% triggered automated bot or proxy signals (39.4% navigator.webdriver=true; 37.0% datacenter ASNs). At the network edge, verified AI crawls outnumbered clean AI human referrals by 190.4:1 overall (~35.5:1 for OpenAI live retrieval bots), while 29.4% of claimed OAI-SearchBot traffic failed official IP/ASN checks.',
    primaryToolCta: { label: 'Run Free AdSense & IVT Check', href: '/adsense-ivt-checker' },
    secondaryToolCta: { label: 'Explore Live Demo Observatory', href: '/demo' },
    sections: [
      {
        id: 'js-traffic-vs-ivt-breakdown',
        heading: '1. JS Pageview Purity: 18.8% Clean Human vs. 80.9% Automated & Proxy Noise',
        paragraphs: [
          'Most cookieless pageview counters treat every script execution as a human visitor. To test how severe silent scraper noise becomes on utility and content sites open to anonymous traffic, we aggregated 30 days of anonymized production telemetry across 8 active PrismUV properties (5,273 pageview beacons across 9,466 total events).',
          'Only 993 pageviews (18.8%) passed all behavioral, header, and ASN checks as Clean Human traffic. Confirmed Bots accounted for 3,914 pageviews (74.2%), Suspect Proxy traffic added 352 pageviews (6.7%), and declared non-JS crawlers executing scripts accounted for 14 hits (0.3%). Two dominant forensic signals drove the rejections: 2,080 hits (39.4%) exposed `navigator.webdriver=true` headless signatures and 1,950 hits (37.0%) originated directly from commercial datacenter ASNs.',
          'For AdSense publishers and paid-acquisition SaaS teams, rendering ad slots or firing Meta `fbq` / Google Ads `gtag` pixels blindly on unverified JS hits guarantees polluted conversion bidding and elevated invalid-traffic risk. Wrapping ad scripts inside a 300ms Fail-Open pre-bid gate (`guardPixel()`) and exporting ASN/IP `/24` evidence logs before policy warnings escalate eliminates blind spots.',
        ],
        table: {
          caption: '30-Day JavaScript Pageview Classification Across 8 Web Properties',
          headers: ['Optical Bucket / Signal', '30-Day Pageviews', 'Share of JS PVs', 'Operational Action'],
          rows: [
            ['Clean Human (`verdict = clean`)', '993', '18.8%', 'Allow AdSense slots + fire conversion pixels cleanly'],
            ['Confirmed Bot (`verdict = bot`)', '3,914', '74.2%', 'Hold ad slots / gate pixels in Balanced (score >= 30)'],
            ['Suspect Proxy (`verdict = suspect`)', '352', '6.7%', 'Isolate from conversion funnels; gate in Strict mode'],
            ['Headless `navigator.webdriver=true`', '2,080', '39.4%', 'Automatic score 100 (`FLAG_WEBDRIVER`)'],
            ['Datacenter / Cloud ASN (`asn_type`)', '1,950', '37.0%', '+35 baseline penalty unless interactive human proxy'],
          ],
        },
      },
      {
        id: 'verified-vs-spoofed-ai-crawlers',
        heading: '2. Edge AI Crawlers vs. Imposters: 29.4% of Claimed OAI-SearchBot Failed IP Verification',
        paragraphs: [
          'Because most AI crawlers do not wait for analytics JavaScript, edge telemetry (`/t/edge`) via Cloudflare Workers or Next.js Middleware provides the only deterministic ground truth of indexing demand. However, relying on raw HTTP `User-Agent` strings alone dramatically overstates AI search attention.',
          'Cross-checking incoming `ip`, `asn`, and published operator CIDR ranges revealed heavy spoofing: 909 hits claimed `Claude-SearchBot` outside Anthropic networks (`15.9%` spoofed rate), 825 hits faked `OAI-SearchBot` (`29.4%` of all 2,802 claimed `OAI-SearchBot` hits), and 44 hits spoofed `ClaudeBot`.',
        ],
        table: {
          caption: 'Observed 30-Day Verified vs. Spoofed Edge Crawler Distribution',
          headers: ['Crawler Identity', 'Verified Edge Hits', 'Spoofed Hits (`Fake *`)', 'Category & Primary Impact'],
          rows: [
            ['`Claude-SearchBot`', '4,814', '909 (15.9% spoofed)', 'AI Search retrieval indexing'],
            ['`Googlebot`', '3,120', '0 observed in top table', 'Classic Search & AI Overviews'],
            ['`GPTBot`', '2,696', '—', 'OpenAI corpus training crawler'],
            ['`OAI-SearchBot`', '1,977', '825 (29.4% spoofed)', 'ChatGPT Search live grounding'],
            ['`ClaudeBot`', '1,427', '44 (3.0% spoofed)', 'Anthropic indexing crawler'],
            ['`ChatGPT-User` / `PerplexityBot`', '84 / 44', '0 / 0', 'On-demand user fetch & answer citation'],
          ],
        },
      },
      {
        id: 'ai-crawl-to-referral-ratios',
        heading: '3. Measuring the Real AI Crawl-to-Referral Ratio (190:1 Total, 35.5:1 OpenAI Search)',
        paragraphs: [
          'To measure how server-side bot demand translates into actual clicked human visits, we paired verified AI edge fetches (`11,042` total across OpenAI, Anthropic, and Perplexity indexers) with clean human referrals carrying AI referrer hosts (`58` Clean Pageviews across `28` Clean Unique Visitors, 100% originating from `chatgpt.com` in this 30-day cohort).',
          'Dividing verified AI crawls by verified AI referral pageviews yields a **190.4:1** global AI crawl-to-referral ratio (~**394:1** per Clean Human UV). Narrowing specifically to OpenAI retrieval and user-triggered crawlers (`OAI-SearchBot` `1,977` + `ChatGPT-User` `84` = `2,061` fetches) produces a much tighter **35.5:1** retrieval-to-click ratio.',
          'The takeaway echoes empirical GEO findings: single-prompt checks are noisy, while pairing verified edge crawler access + structured SSR clarity + Net RPV attribution shows exactly which pages justify engineering iteration.',
        ],
        table: {
          caption: 'AI Crawl-to-Referral Efficiency Ratios (30-Day Sample)',
          headers: ['Cohort Slice', 'Verified Bot Fetches', 'Clean AI Referrals', 'Crawl-to-Referral Ratio'],
          rows: [
            ['All Verified AI Crawlers (OpenAI + Anthropic + Perplexity)', '11,042', '58 PVs (28 UV)', '190.4 : 1 per PV (394 : 1 per UV)'],
            ['OpenAI Search Retrieval (`OAI-SearchBot` + `ChatGPT-User`)', '2,061', '58 PVs (chatgpt.com)', '35.5 : 1 per PV (73.6 : 1 per UV)'],
            ['All Verified OpenAI Crawlers (incl. `GPTBot`)', '4,757', '58 PVs (chatgpt.com)', '82.0 : 1 per PV'],
          ],
        },
        codeBlock: {
          label: 'Protect Ad Pixels + Export IVT Compliance Evidence Pack in Production',
          code: `// 1. Gate paid conversion pixels cleanly (<300ms Fail-Open):
window.prismuv?.guardPixel(() => {
  window.fbq?.('track', 'Purchase', { value: 19, currency: 'USD' });
  window.gtag?.('event', 'conversion', { send_to: 'AW-XXXXXXXXX/YYYYYY' });
});

// 2. Download anonymized 30-day ASN + Burst /24 + Mediapartners Evidence Pack:
// GET /v1/sites/YOUR_SITE_ID/ivt-evidence?period=30d&format=md`,
        },
      },
    ],
    walkthrough: {
      heading: 'How to reproduce these three measurements on your own stack in 5 minutes',
      summary:
        'Deploy one first-party proxy template (Cloudflare Worker or Vercel) and verify both AdSense crawlers and AI search referrers without raw IP exposure:',
      steps: [
        '1. Serve `/_t/f.js` via first-party Cloudflare Worker (`/integrations/cloudflare-workers`) or Vercel rewrites (`/integrations/vercel`) so ad-blockers never hide clean referrals.',
        '2. Forward `OAI-SearchBot`, `Claude-SearchBot`, and `Mediapartners-Google` edge hits to `/t/edge` so fake crawler spoofs are stripped before analytics rollups.',
        '3. Export your 30-day Compliance Evidence Pack (`/v1/sites/{id}/ivt-evidence?format=md`) and audit `ads.txt` + Cloudflare WAF via `/adsense-ivt-checker`.',
      ],
    },
    honestBoundaries: {
      heading: 'Dataset scope & statistical limitations (read honestly)',
      items: [
        'Sample size covers 8 active English/multilingual utility and SaaS web properties over one rolling 30-day window (`5,273` JS pageviews; `14,679` top edge bot hits)—utility/micro-tool traffic typically attracts proportionally higher scraper volume than gated B2B logins.',
        'Referral volume skews heavily toward `chatgpt.com` (`58` PVs) in this window because Perplexity/Claude desktop referrals occasionally strip `Referer` headers or browse inside in-app views without referrer attribution.',
        'PrismUV evidence packs (`md`/`csv`/`json`) document server-observed anomalies for publisher self-audits and appeal preparation; Google AdSense retains sole final adjudication over account-level policy decisions.',
      ],
    },
    selfVerifyTip: {
      heading: 'Audit your own domain for Cloudflare Mediapartners blocks & IVT gaps right now',
      body: 'Probe `/ads.txt`, `/robots.txt`, and live `Mediapartners-Google` reachability in one POST call or via `/adsense-ivt-checker`:',
      command: 'curl -s -X POST https://prismuv.com/v1/public/adsense-ivt-check -H "content-type: application/json" -d \'{"url":"https://prismuv.com"}\'',
    },
    faqs: [
      {
        qEn: 'Why did 29.4% of OAI-SearchBot requests fail official IP verification?',
        qZh: '为什么近三成（29.4%）自称 OAI-SearchBot 的请求未能通过官方 IP 核验？',
        aEn: 'Commercial scrapers routinely rotate User-Agent strings to `OAI-SearchBot` or `Claude-SearchBot` hoping site WAF rules allowlist them blindly. Verifying client IPs and ASNs against official operator ranges (Azure AS8075 / published OpenAI CIDRs) immediately catches spoofed bots.',
        aZh: '大量商业采集器会故意伪装成 OAI-SearchBot 或 Claude-SearchBot 绕过拦截。通过对照 OpenAI/Anthropic 官方公开 CIDR 与 ASN，就能立刻揪出伪造爬虫（Fake Bot）。',
      },
      {
        qEn: 'How much traffic can window.prismuv.guardPixel() inspect before delaying Meta or Google Ads tags?',
        qZh: '用 guardPixel() 保护 Meta / Google Ads 像素最多会等多久？',
        aEn: 'At most 300ms. If `/t/v` detects high-confidence `navigator.webdriver=true` or datacenter scraper bots within 300ms, the pixel is suppressed cleanly; any network jitter past 300ms fails open immediately so human conversions never drop.',
        aZh: '最长仅 300 毫秒。若 300ms 内判为机房或无头脚本则会拦截，网络抖动超时立即严格放行（Fail-Open），绝不影响真人转化归因。',
      },
      {
        qEn: 'Are all statistics in this benchmark anonymized with zero plaintext IPs?',
        qZh: '报告和取证包里的 /24 网段聚类是否保存了访客真实明文 IP？',
        aEn: 'Yes. PrismUV never stores raw IP addresses: IPs are hashed immediately upon ingest with a daily rotating SHA-256 salt, and evidence packs expose only truncated `/24` hash prefixes (`ip24_hash_prefix`), ASNs, paths, and anonymized aggregates.',
        aZh: '绝无明文 IP。所有访问 IP 在入库瞬间已按日轮转盐值完成单向 SHA-256 哈希，取证包仅输出 ASN 归属、截断的网段哈希前缀和受攻击路径。',
      },
    ],
  },
];

export const ENGINEERING_GUIDES_BY_SLUG: Record<string, EngineeringGuide> = Object.fromEntries(
  ENGINEERING_GUIDES.map((g) => [g.slug, g])
);
