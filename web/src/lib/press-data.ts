export interface PrismUvScreenshotItem {
  id: string;
  src: string;
  route: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
}

export const PRISMUV_SCREENSHOTS: PrismUvScreenshotItem[] = [
  {
    id: 'landing',
    src: '/press/prismuv-landing.png',
    route: '/',
    width: 1280,
    height: 720,
    alt: 'PrismUV optical web analytics landing observatory separating clean human traffic, AdGuard invalid traffic, and AI crawlers',
    caption:
      'PrismUV home observatory showing 1-line (<4KB) installation, pure human traffic filtering, Fail-Open AdGuard, and AI crawler radar.',
  },
  {
    id: 'geo-audit',
    src: '/press/prismuv-geo-audit.png',
    route: '/geo-audit',
    width: 1280,
    height: 720,
    alt: 'PrismUV free live GEO audit tool scoring Access, Schema, Citability, and AI Signal on https://prismuv.com',
    caption:
      'Live no-signup GEO Audit tool grading Access (robots.txt + /llms.txt), Schema JSON-LD, SSR Citability word/table density, and live signal checks.',
  },
  {
    id: 'llms-txt-generator',
    src: '/press/prismuv-llms-generator.png',
    route: '/llms-txt-generator',
    width: 1280,
    height: 720,
    alt: 'PrismUV free llms.txt generator scanning domain sitemaps to export llms.txt and llms-full.txt',
    caption:
      'Sitemap-driven /llms.txt and /llms-full.txt Markdown generator extracting SSR titles, meta summaries, and H1 hierarchy without JS.',
  },
  {
    id: 'robots-txt-ai-checker',
    src: '/press/prismuv-robots-checker.png',
    route: '/robots-txt-ai-checker',
    width: 1280,
    height: 720,
    alt: 'PrismUV AI crawler robots.txt checker auditing OAI-SearchBot, GPTBot, ClaudeBot, and PerplexityBot rules',
    caption:
      'AI Crawler robots.txt validator auditing 12 AI search vs. training bots with one-click Allow AI Search + Block Training presets.',
  },
  {
    id: 'schema-checker',
    src: '/press/prismuv-schema-checker.png',
    route: '/schema-checker',
    width: 1280,
    height: 720,
    alt: 'PrismUV live JSON-LD schema checker detecting array wrapping, missing @context, and ImageObject attributes',
    caption:
      'Standalone JSON-LD Schema Checker & GEO Markup Generator inspecting live URLs and raw HTML for FAQPage, SoftwareApplication, and ImageObject readiness.',
  },
  {
    id: 'mcp-explorer',
    src: '/press/prismuv-mcp.png',
    route: '/mcp',
    width: 1280,
    height: 720,
    alt: 'PrismUV 36-tool MCP analytics explorer with one-click setup configs for Claude Code, Cursor, Windsurf, and Codex',
    caption:
      'Interactive 36-tool prismuv-mcp explorer generating zero-install npx configs for Claude Code, Cursor, Windsurf, and OpenAI Codex CLI.',
  },
  {
    id: 'revenue-attribution',
    src: '/press/prismuv-revenue-attribution.png',
    route: '/revenue-attribution',
    width: 1280,
    height: 720,
    alt: 'PrismUV Creem and Stripe net RPV attribution calculator comparing Google SEO vs ChatGPT AI Search revenue per visitor',
    caption:
      'Creem and Stripe Net Revenue Per Visitor (RPV) Attribution Calculator comparing refund-adjusted USD yield across AI Search and organic channels.',
  },
];

export interface PressFactRow {
  label: string;
  value: string;
}

export const PRISMUV_PRESS_FACTS = {
  seoTitle: 'PrismUV Press Kit, Architecture Facts & Official Screenshots | PrismUV',
  seoDescription:
    'Verified specs, open-source MIT licensing, 36-tool MCP registry metadata, privacy architecture, and 1280x720 screenshots for PrismUV.',
  heading: 'PrismUV Official Press Kit & Facts',
  subtitle:
    'Everything verified against live https://prismuv.com, GitHub MIT source, and npm MCP v2.1.2 — including 6 no-signup GEO tools and 4 technical playbooks.',
  quickFactsHeading: 'Quick facts',
  facts: [
    { label: 'Official Name', value: 'PrismUV' },
    { label: 'Canonical Website', value: 'https://prismuv.com' },
    {
      label: 'License & Open Source',
      value: 'MIT License — https://github.com/derek518/prismuv (verified Docker + PostgreSQL 17 self-hostable stack)',
    },
    {
      label: 'npm MCP Package & Registry',
      value: 'prismuv-mcp@2.1.2 (36 analytics/GEO/revenue tools) · Official MCP Registry: io.github.derek518/prismuv',
    },
    {
      label: 'SDK Bundle Size',
      value: '3.9 KB gzip (~8.2 KB raw) single-line drop-in script (/s/{site_id}/prismuv.js) with zero config tags required',
    },
    {
      label: 'Four Core Pillars',
      value:
        '1) Pure Human Web Analytics (Plausible/GA4 alternative); 2) 3-Layer IVT + 300ms Fail-Open AdGuard for Google AdSense; 3) Edge AI Crawler GEO Radar & AI Citation Tracking (Google AIO + ChatGPT Web); 4) Creem & Stripe Verified Net Revenue Per Visitor (RPV)',
    },
    {
      label: 'Pricing Tiers',
      value:
        'Self-Hosted Core: $0 unlimited events; Cloud Free: $0 (3 sites, 100k events/mo, 5 AIO checks/mo); Fleet Pro Studio: $19/mo (25 sites, 150 AIO + 30 ChatGPT Web checks/mo); AutoSite Network: $79/mo (200 sites, 800 AIO + 150 ChatGPT Web checks/mo)',
    },
    {
      label: 'Privacy Architecture',
      value:
        'Cookieless by default; raw IPs are transformed immediately into daily rotating SHA-256 digests (ip_hash & /24) with zero plaintext IP disk persistence.',
    },
    { label: 'Press & Support Contact', value: 'hello@prismuv.com' },
  ] as PressFactRow[],
  oneLiner:
    'PrismUV is a MIT open-core privacy web analytics platform, 300ms Fail-Open AdSense IVT shield, and AI Crawler GEO observatory powered by a single 3.9 KB gzip script and 36 MCP tools.',
  fullSummary:
    'PrismUV (prismuv.com) combines Plausible-grade cookieless analytics with three capabilities missing from legacy trackers: pre-bid 3-layer invalid-traffic scoring (300ms Fail-Open AdGuard protecting Google AdSense), first-party edge AI crawler telemetry plus live Google AI Overview & ChatGPT Search citation tracking, and Creem/Stripe webhook-verified net USD Revenue Per Visitor (RPV). Self-host free under MIT or run Managed Cloud free ($0) and Pro ($19/mo) with native Claude Code/Cursor/Codex integration via prismuv-mcp@2.1.2.',
  verifyHeading: '5-second technical verification via curl',
  verifyBody:
    'Run `curl -sI https://prismuv.com/llms.txt` to inspect live Markdown discovery headers, or `curl -sI https://prismuv.com/f.js` and `curl -s https://registry.modelcontextprotocol.io/v0.1/servers?search=prismuv` to verify the lightweight tracking SDK and official MCP Registry listing.',
};

export function buildImageObjectSchema(
  shot: PrismUvScreenshotItem,
  baseUrl: string
): Record<string, unknown> {
  const fullSrc = `${baseUrl}${shot.src}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    contentUrl: fullSrc,
    url: fullSrc,
    width: shot.width,
    height: shot.height,
    name: shot.alt,
    caption: shot.caption,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    acquireLicensePage: `${baseUrl}/press`,
    creditText: 'PrismUV',
    copyrightNotice: '© PrismUV',
    creator: { '@type': 'Organization', name: 'PrismUV', url: `${baseUrl}/` },
    inLanguage: 'en',
  };
}
