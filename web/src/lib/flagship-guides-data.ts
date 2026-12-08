import type { ReactNode } from 'react';

export type FlagshipGuideSlug =
  | 'schema-checker'
  | 'mcp'
  | 'revenue-attribution'
  | 'adguard'
  | 'answer-engine-optimization'
  | 'ai-visibility'
  | 'vs-plausible'
  | 'vs-ga4';

export interface FlagshipTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface FlagshipSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: FlagshipTable;
  codeBlock?: {
    label: string;
    code: string;
  };
}

export interface FlagshipGuideContent {
  screenshotRoute?: string;
  sections: FlagshipSection[];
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
    command?: string;
  };
  nextSteps?: { label: string; href: string }[];
}

export const FLAGSHIP_GUIDES: Record<FlagshipGuideSlug, FlagshipGuideContent> = {
  'schema-checker': {
    screenshotRoute: '/schema-checker',
    sections: [
      {
        id: 'array-wrapping-pitfall',
        heading: 'Why JSON-LD array wrapping breaks answer engine entity extraction',
        paragraphs: [
          'A frequent implementation mistake across React, Next.js, and CMS SEO plugins is bundling multiple Schema.org objects inside a single top-level JSON array inside one <script type="application/ld+json"> tag. While Google Rich Results Test often parses valid JSON arrays on full Chromium renders, lightweight HTTP retrievers used for RAG pipelines, documentation bots, and custom schema extractors frequently index only the first object or skip any script node whose top-level parsed JSON is not a dictionary containing @context and @type.',
          'Splitting each schema entity into its own dedicated <script type="application/ld+json"> element removes ambiguity at zero runtime cost. Every individual block declares a clean top-level "@context": "https://schema.org" alongside its exact entity type: WebApplication or SoftwareApplication, Organization, FAQPage, HowTo, TechArticle, or ImageObject.',
          'Equally common is shipping FAQPage JSON-LD whose question array omits half of the visible HTML accordion answers, or using dynamic client useEffect scripts to append schema after load. Answer engines reading initial non-JS HTML treat missing static blocks as zero structured data.',
        ],
        bullets: [
          'Always render one standalone <script type="application/ld+json"> per entity during SSR or static export so zero client hydration is required.',
          'Keep FAQPage mainEntity items matched 1:1 with visible <details> accordions on the exact same URL.',
          'Bind real UI screenshots via standalone ImageObject blocks carrying explicit caption, width, height, and acquireLicensePage pointing to /press.',
        ],
      },
      {
        id: 'six-entity-reference-matrix',
        heading: 'Six essential Schema.org types for high-citation tool and SaaS pages',
        paragraphs: [
          'Not every Schema.org property moves the needle equally for Google AI Overviews, Bing Copilot, and ChatGPT Web Search. Prioritize verifiable product pricing, machine-readable FAQ pairs, official brand disambiguation, and captioned screenshot proof over redundant keyword stuffing:',
        ],
        table: {
          caption: 'GEO Schema.org Entity Requirements and Required Properties',
          headers: ['Schema Type', 'Where to Mount', 'Required Properties for Citability', 'Common Mistake Flagged by Checker'],
          rows: [
            ['SoftwareApplication / WebApplication', 'Tool & product landing pages', 'name, applicationCategory, operatingSystem, url, offers.price + priceCurrency', 'Missing offers block or wrapping inside a JSON array'],
            ['FAQPage', 'Every tool, pricing & guide URL', 'mainEntity[] of Question items with non-empty acceptedAnswer.text', 'Questions hidden from visible SSR HTML or stale answers'],
            ['Organization', 'Homepage & /press entity page', 'name, url, email or contactPoint, sameAs verified profiles', 'Conflicting brand casing across subdomain and /llms.txt'],
            ['ImageObject', 'Homepage, tools & /press gallery', 'contentUrl, width, height, caption, acquireLicensePage -> /press', 'Using stock hero artwork without caption or license page link'],
            ['HowTo', 'Calculators & audit utilities', 'name, totalTime or step[] Ordered HowToStep names + text', 'Omitting concrete step URLs or clear actionable sequence'],
            ['TechArticle', 'Engineering guides & docs', 'headline, author, dateModified, mainEntityOfPage canonical URL', 'Publishing undated articles with vague marketing headlines'],
          ],
        },
      },
      {
        id: 'json-ld-vs-ssr-sync',
        heading: 'Preventing Schema drift across multi-locale sitemaps and CDN edges',
        paragraphs: [
          'Structured data validation is not a one-time pre-launch chore. Whenever pricing tiers change, a monthly AI quota increases, or a tool ships new localized routes under /es/, /ja/, or /de/, hardcoded JSON-LD strings often drift out of sync with visible page copy. Search engines treat misleading pricing or mismatched FAQs as trust regressions.',
          'Drive both visible page components and standalone JsonLdScripts from the exact same server module so TypeScript enforces parity at build time. Pair valid SSR JSON-LD with public CDN edge caching (Cache-Control: public, max-age=3600, s-maxage=86400) so retrieval bots never hit cold origin timeouts when fetching schema headers.',
          'Pay particular attention to URL canonicalization inside JSON-LD attributes: every SoftwareApplication url, BreadcrumbList item URL, and Organization url must match the exact scheme and apex hostname declared in your HTML canonical link. Avoid emitting localhost, staging subdomains, or http links in production builds by deriving the origin from a single environment-validated helper such as getSiteBaseUrl(). Likewise, validate that any ImageObject node points directly to an accessible HTTP 200 screenshot asset at 1280x720 or larger alongside both caption and acquireLicensePage pointing to your canonical /press fact sheet so multimodal retrievers can ground product visuals cleanly.',
          'Before merging localized routes or pricing updates, add a lightweight build check against your rendered HTML templates to verify zero array-wrapped JSON-LD script tags, 1:1 matching between visible FAQ questions and FAQPage mainEntity items, and non-empty Offer prices. Running automated POST /v1/public/schema-check verification as part of release CI keeps structured metadata synchronized with SSR product copy across every deployment tag.',
        ],
        codeBlock: {
          label: 'Type-Safe Server Component Mapper Eliminating JSON-LD Array Wrapping in Next.js',
          code: `export function JsonLdScripts({ idPrefix, schemas }: { idPrefix: string; schemas: Record<string, unknown>[] }) {\n  return (\n    <>\n      {schemas.map((schema, idx) => (\n        <script\n          key={\`\${idPrefix}-\${idx}\`}\n          type="application/ld+json"\n          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}\n        />\n      ))}\n    </>\n  );\n}`,
        },
      },
    ],
    walkthrough: {
      heading: 'Worked schema audit walkthrough: Diagnosing a 60/100 page to reach 100/100',
      summary:
        'Suppose a utility SaaS page scores 60/100 in POST /v1/public/schema-check with two warnings: top-level JSON array wrapping and missing ImageObject acquireLicensePage.',
      steps: [
        '1. Replace the single <script type="application/ld+json">[{"@type":"SoftwareApplication"}, {"@type":"FAQPage"}]</script> array with two separate script nodes via a pure Server Component mapper, immediately recovering +20 schema health points.',
        '2. Add offers: { "@type": "Offer", "price": "0", "priceCurrency": "USD" } to SoftwareApplication and expand FAQPage.mainEntity from 2 to 6 real troubleshooting Q&As visible in <details> tags (+10 points).',
        '3. Attach an ImageObject referencing a 1280x720 product screenshot with caption and acquireLicensePage: "https://yourdomain.com/press" (+10 points) -> score climbs cleanly to 100/100.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest validation boundaries: What schema checks prove vs. what still earns citations',
      items: [
        'Passing 100/100 schema health guarantees clean syntactic and structural machine readability in initial non-JS HTML, not automatic #1 Google Rich Snippet placement.',
        'JSON-LD never compensates for thin <150-word client-only pages, blocked OAI-SearchBot rules in robots.txt, or conflicting brand claims across third-party sources.',
        'This free validator inspects up to 512 KB of raw SSR HTML over SSRF-protected HTTP requests; JavaScript-injected schemas added after DOMContentLoaded are intentionally flagged as missing from SSR.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second command-line JSON-LD extraction check',
      body: 'Pipe your live URL through python3 in any terminal to verify every <script type="application/ld+json"> block parses as a standalone dict rather than a list:',
      command:
        'curl -s https://prismuv.com/schema-checker | python3 -c "import sys,re,json; [print(i+1, type(json.loads(b)).__name__, json.loads(b).get(\'@type\')) for i,b in enumerate(re.findall(r\'<script[^>]*application/ld\\+json[^>]*>(.*?)</script>\', sys.stdin.read(), re.S))]"',
    },
    nextSteps: [
      { label: 'Run Full-Page GEO Audit', href: '/geo-audit' },
      { label: 'Read ChatGPT Search GEO Playbook', href: '/guides/chatgpt-search-geo-playbook' },
    ],
  },

  mcp: {
    screenshotRoute: '/mcp',
    sections: [
      {
        id: 'why-mcp-beats-dashboards',
        heading: 'Closing the analytics-to-code loop directly inside Claude Code, Cursor, and Codex',
        paragraphs: [
          'Traditional web analytics workflows force developers through a slow manual detour: log into Google Analytics 4 or Plausible, click through date filters, screenshot a chart or export a CSV, paste it into an AI editor, and manually rewrite metadata or funnel code. By the time a fix ships, nobody verifies whether OAI-SearchBot re-crawled the page or whether open JS exceptions dropped on the new release tag.',
          'Connecting prismuv-mcp@2.1.2 (registered officially as io.github.derek518/prismuv on the Official MCP Registry) over standard MCP stdio turns analytics telemetry, GEO audits, Google Search Console quick wins, and Creem/Stripe revenue attribution into direct agent tool calls. Your coding assistant can diagnose why a landing page sits at position 7 in GSC with 42 SSR words, call generate_geo_assets to inspect target JSON-LD and llms.txt output, edit source files locally, deploy, and call run_geo_audit immediately after deployment.',
          'All 36 MCP tools communicate over HTTPS with scoped bearer tokens (read vs write) created inside Settings -> API Tokens, meaning an exploratory audit agent can stay locked strictly to read-only queries while deployment workflows receive scoped write access to add keywords or mark Growth Copilot tasks applied.',
        ],
        bullets: [
          'Zero local daemon or Python runtime required: Node 18+ runs npx -y prismuv-mcp directly inside Claude Code, Cursor, Windsurf, or Codex CLI.',
          'TDQS-compliant tool annotations clearly separate readOnlyHint observation tools from write mutations so desktop clients prompt safely.',
          'Works identically against managed prismuv.com Cloud workspaces and MIT self-hosted Docker instances via PRISMUV_API_URL.',
        ],
      },
      {
        id: 'mcp-vs-ga4-plausible-matrix',
        heading: 'Same-criteria comparison: prismuv-mcp@2.1.2 vs. legacy analytics integrations',
        paragraphs: [
          'Instead of exporting static CSV files or provisioning BigQuery SQL warehouses just to answer SEO and bot questions, compare what an AI coding agent sees natively:',
        ],
        table: {
          caption: 'AI Agent Workflow Comparison Across Analytics Platforms',
          headers: ['Capability Dimension', 'PrismUV (prismuv-mcp@2.1.2)', 'GA4 (Data API / BigQuery)', 'Plausible / Umami (REST Only)'],
          rows: [
            ['Zero-install stdio MCP Server', '36 structured tools via npx -y prismuv-mcp (Official Registry + Glama)', 'Requires third-party wrappers + Google Cloud IAM setup', 'Custom REST wrappers required; no built-in stdio MCP'],
            ['Edge AI Crawler & IVT Visibility', 'Built-in get_ai_crawlers, get_traffic_quality & get_adguard_simulation', 'No edge OAI-SearchBot logging; no AdSense IVT simulator', 'No AI crawler edge breakdown or pre-bid AdGuard'],
            ['Live Technical GEO & Sitemap Audit', 'Built-in run_geo_audit, run_sitemap_geo_audit & generate_geo_assets', 'Not included', 'Not included'],
            ['AI Citation Tracking (AIO + ChatGPT)', 'run_ai_citation_check & get_ai_visibility_report with 24h dedupe cache', 'Not included', 'Not included'],
            ['Net Revenue Attribution (Creem/Stripe)', 'get_revenue_summary net of refunds linked to visitor_id', 'Client ecommerce tags (often blocked & gross only)', 'Manual frontend revenue goals without refund sync'],
          ],
        },
      },
      {
        id: 'agent-automation-recipes',
        heading: 'Three multi-tool MCP recipes engineers run after every deploy',
        paragraphs: [
          'When paired with a clean 1-line SDK install (/s/{site_id}/prismuv.js) tagged with data-release, engineering teams run repeatable verification prompts right inside their IDE:',
          'First, a Post-Release Health Sweep combines get_js_errors, get_site_overview, and run_self_test to verify zero regressions in Core Web Vitals (P75 LCP/INP/CLS) or crash rates on the newly shipped release tag. Second, a GEO Strike-Distance Sprint calls get_gsc_queries, get_geo_audits, and check_keywords to spot URLs ranking positions 4 through 15 whose title, H1, or JSON-LD match score falls below 70/100. Third, an AI Visibility Audit runs get_ai_crawlers alongside get_ai_visibility_report to confirm OAI-SearchBot actually fetched newly published pages before querying Google AI Overviews and ChatGPT Search.',
        ],
      },
    ],
    walkthrough: {
      heading: 'Worked IDE debugging flow: Fixing a low-citation page in 3 MCP tool calls',
      summary:
        'See how Claude Code or Cursor resolves an un-cited pricing or tool URL end-to-end without opening a browser dashboard:',
      steps: [
        '1. Agent runs run_sitemap_geo_audit(site_id, max_pages=25) -> identifies /tools/pdf-redactor scoring 54/100 due to missing FAQPage JSON-LD and 112 SSR words.',
        '2. Agent calls get_ai_crawlers(site_id, period="30d") + run_ai_citation_check(site_id, prompt="best browser pdf redactor without upload") -> confirms OAI-SearchBot visited /llms.txt (24 times) yet zero citations exist on ChatGPT Web.',
        '3. Agent calls generate_geo_assets(site_id, path="/tools/pdf-redactor") for baseline JSON-LD/FAQ specs, expands SSR tables + worked example to 1,500+ words in code, deploys, and calls run_geo_audit + update_growth_task(status="applied") to pin a Before/After measurement baseline.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest MCP security & quota boundaries',
      items: [
        'Keep PRISMUV_TOKEN inside user-scoped MCP configs (such as ~/.gemini/config/mcp_config.json or ~/.claude.json) and never commit tokens into repository files.',
        'Write actions (create_site, add_keywords, check_keywords, update_growth_task) explicitly require a write-scoped prism_live_* token; read-only tokens safely return HTTP 403 on mutations.',
        'Managed Cloud tiers apply monthly DataForSEO / ChatGPT citation allowances (5 AIO checks Free, 150 AIO + 30 ChatGPT Pro, 800 AIO + 150 ChatGPT Enterprise); self-hosted setups scale purely with your own provider keys.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second MCP Registry & stdio smoke check',
      body: 'Confirm Official MCP Registry publication and local package availability from your terminal before adding credentials:',
      command: 'curl -s "https://registry.modelcontextprotocol.io/v0.1/servers?search=prismuv" | head -c 320 && echo "" && npx -y prismuv-mcp --help 2>&1 | head -n 5',
    },
    nextSteps: [
      { label: 'Read Full MCP & REST API Docs', href: '/docs' },
      { label: 'Inspect Schema Readiness Live', href: '/schema-checker' },
    ],
  },

  'revenue-attribution': {
    screenshotRoute: '/revenue-attribution',
    sections: [
      {
        id: 'why-client-purchase-tags-lie',
        heading: 'Why browser-only purchase tags distort RPV by 12% to 28%',
        paragraphs: [
          'Most privacy analytics tools track SaaS revenue by firing a client-side JavaScript goal when a user lands on /checkout/success. In real production traffic across developer tools, SaaS apps, and overseas utilities, that client-only method leaks in two opposite directions simultaneously. First, privacy extensions and Brave shields drop client pixels on 12% to 25% of developer buyers, hiding organic and ChatGPT Search conversions entirely. Second, browser tab restores re-fire thank-you page beacons, while later Stripe or Creem refunds, partial discounts, and payment disputes never flow backward into frontend analytics tables.',
          'PrismUV eliminates frontend guesswork with webhook-verified Revenue Per Visitor (RPV). The 3.9 KB cookieless SDK exposes window.prismuv?.vid?.() on the buyer session without tracking cookies. When creating a Creem or Stripe checkout session, your backend passes prism_vid cleanly inside checkout metadata. Once payment settles (or later refunds via charge.refunded / checkout completion hooks), signed HMAC webhooks post directly to /t/pay/{site_id}/creem or /t/pay/{site_id}/stripe.',
          'Because /t/pay matches verified settlement dollars against the originating landing channel and divides strictly by Clean Human UV (excluding datacenter bots, headless scrapers, and duplicate sessions), every marketing team gets an exact USD yield per visitor for Google SEO vs. ChatGPT vs. Product Hunt.',
        ],
        bullets: [
          'Handles Creem.io (popular among solo indie SaaS founders supporting Alipay & global cards) and Stripe Billing natively out of the box.',
          'Automatically subtracts refunds and chargeback events so net_revenue_usd reflects true cash collected rather than inflated gross bookings.',
          'Computes per-path and per-referrer Net RPV so teams scale the exact tool pages generating high-margin buyers rather than chasing empty vanity traffic.',
        ],
      },
      {
        id: 'net-rpv-benchmark-matrix',
        heading: 'Same-criteria attribution comparison: Signed Webhook RPV vs. Client Goals',
        paragraphs: [
          'Before trusting channel ROI claims across AI Search and organic listings, inspect how each measurement stack reconciles actual ledger revenue:',
        ],
        table: {
          caption: 'Traffic Revenue Attribution Comparison Matrix',
          headers: ['Attribution Dimension', 'PrismUV (/t/pay Webhooks)', 'GA4 Ecommerce Tags', 'Plausible / Client Goals', 'Humblytics / Payment Dashboards'],
          rows: [
            ['Net Revenue After Refunds', 'Automatic deduction via signed Stripe & Creem webhooks', 'Manual server refund Measurement Protocol required', 'Gross client goal only unless custom server API built', 'Stripe-focused; often lacks Creem + IVT separation'],
            ['Ad-Blocker Resilience', 'Server-to-server settlement guarantees 100% paid ledger accuracy', 'Drops 15-30% of developer/tech buyers when gtag is blocked', 'Frontend goals blocked whenever script blocked', 'Depends on client tag delivery'],
            ['AI Search Attribution (ChatGPT / Perplexity)', 'Maps chatgpt.com & perplexity.ai referrals to Clean UV & Net RPV', 'Groups many AI visits under Referral without IVT filtering', 'Basic referrer grouping without bot separation', 'No edge AI crawler or GEO score correlation'],
            ['Denominator Purity (Clean UV)', 'Strips WebDriver & datacenter bots via 3-layer IVT scoring', 'Includes undetected headless Chromium hits in session denominator', 'Minimal bot filtering beyond known UAs', 'Mixed human + bot denominator'],
            ['Creem.io Support', 'First-class native /t/pay/{site_id}/creem endpoint', 'Requires bespoke custom integration', 'Requires bespoke custom integration', 'Limited or Stripe-only focus'],
          ],
        },
      },
      {
        id: 'net-rpv-formula-and-decisions',
        heading: 'Applying Net RPV math to capital allocation and GEO prioritization',
        paragraphs: [
          'Raw conversion rate alone misleads teams when comparing broad informational SEO traffic against high-intent ChatGPT Search buyers. A high-volume keyword might bring 5,000 raw clicks with 42% automated scrapers and 0.4% trial conversion on a monthly plan that churns/refunds at 18%. Meanwhile, a technical ChatGPT referral coming from a cited /vs/plausible or /mcp page might bring only 300 clean human visitors yet convert at 3.5% with near-zero refunds.',
          'Dividing verified post-refund USD revenue by Clean Human UV reveals Net RPV cleanly: even when Google delivers 5x raw pageviews, ChatGPT Search referrals often produce 3x to 6x higher Net RPV per human visitor, justifying deeper investment in /llms-full.txt, /press proof tables, and structured schema.',
        ],
      },
    ],
    walkthrough: {
      heading: 'Worked Net RPV calculation: 2,000 Google SEO UV vs. 400 ChatGPT Search UV',
      summary:
        'Using the interactive calculator above with Indie SaaS parameters ($49 AOV, 2.9% payment fee, refund reconciliation):',
      steps: [
        '1. Google Organic Channel: 2,000 Clean Human UV x 1.2% paid conversion = 24 gross orders ($1,176 gross). Subtract 8.0% refunds (-$94.08) and 2.9% card fees (-$31.38) = $1,050.54 Net Revenue -> $0.53 Net RPV per visitor.',
        '2. ChatGPT & Perplexity AI Channel: 400 Clean Human UV x 3.4% conversion = 13.6 (~14) orders ($686 gross). Subtract 3.0% refunds (-$20.58) and 2.9% processing (-$19.30) = $646.12 Net Revenue -> $1.62 Net RPV per visitor.',
        '3. Decision Insight: Although Google drove 5x visitor volume, each human visitor arriving from AI Search yielded 3.06x higher Net RPV ($1.62 vs $0.53), proving immediate ROI from PrismUV GEO improvements.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest cookieless attribution boundaries',
      items: [
        'Because PrismUV avoids invasive cross-domain third-party cookies, if a visitor browses on Safari iOS on Tuesday and completes Creem or Stripe checkout from a different corporate laptop on Friday with no login link, attribution falls back to direct settlement without stitching across unrelated devices.',
        'Ensure your checkout route reads window.prismuv?.vid?.() gracefully with an optional fallback so checkout never blocks if an extreme strict firewall blocks first-party script execution.',
        'Multi-currency invoices are normalized conservatively to USD using webhook settlement metadata so mixed EUR/GBP/USD carts stay comparable.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second DevTools visitor ID handshake test',
      body: 'Open Chrome DevTools Console on any page running your 1-line PrismUV snippet and confirm a valid cookieless vid token is ready for Creem or Stripe metadata:',
      command: 'console.log({ vid: window.prismuv?.vid?.(), verdict: window.__prismVerdict })',
    },
    nextSteps: [
      { label: 'Explore 36 MCP Analytics Tools', href: '/mcp' },
      { label: 'Compare PrismUV vs Plausible & GA4', href: '/vs/plausible' },
    ],
  },

  adguard: {
    screenshotRoute: '/adguard',
    sections: [
      {
        id: 'why-post-hoc-blockers-fail-adsense',
        heading: 'Why post-hoc analytics filters never save a Google AdSense account from IVT claws',
        paragraphs: [
          'Many publishers assume blocking bots inside analytics reports solves invalid traffic risk. Unfortunately, if a headless Chromium bot farm or datacenter scraper executes your page JavaScript and requests Google AdSense GPT / adsbygoogle slots before your dashboard runs overnight cleanup, Google already logged those suspicious ad requests and automated impressions against your publisher ID.',
          'PrismUV moves invalid traffic evaluation upstream into a sub-50ms pre-bid API call (/t/v) governed by a hard 300ms Fail-Open SLA. Before custom ad slot wrappers initialize AdSense tags, Layer 1 (client globals including navigator.webdriver, headless UA mismatches, and canvas anomalies), Layer 2 (scroll/pointer heuristics and invisible trap interaction), and Layer 3 (known AWS, GCP, DigitalOcean, Hetzner, and rotating proxy ASN intelligence) produce an immediate numeric bot score and allow_ads boolean.',
          'Equally critical is never harming genuine users across slower cellular networks. Because the 300ms AbortController timeout resolves to allow_ads: true on any edge delay, real human RPM stays completely intact while confirmed datacenter scrapers receive allow_ads: false.',
          'For high-volume tool portals relying on Google AdSense display units, pairing `/s/{site_id}/prismuv.js` with optional Cloudflare Workers edge telemetry (`/t/edge`) creates full end-to-end separation: search indexing crawlers such as Googlebot, Bingbot, and OAI-SearchBot receive fast cached HTML pages uninterrupted while automated browser farms are suppressed strictly before ad auction tags execute in Chromium.',
        ],
        bullets: [
          'Deploy Shadow Mode first for 3 to 7 days to inspect exact false-positive rates and run historical counterfactual simulations before blocking a single impression.',
          'Isolate AI search HTML crawlers (OAI-SearchBot, ClaudeBot) from headless Chromium ad-fraud bots so GEO visibility continues uninterrupted.',
          'Track clean human UV vs suspect vs confirmed bot hits continuously inside one 3.9 KB script.',
        ],
      },
      {
        id: 'adguard-thresholds-table',
        heading: 'AdGuard scoring rubric, mode thresholds, and latency budget breakdown',
        paragraphs: [
          'Every pre-bid decision combines deterministic client signals with edge network reputation, keeping tuning transparent rather than opaque black-box magic:',
          'Before promoting from Shadow Mode to Balanced or Strict pre-bid enforcement, publishers should examine two operational dimensions: first, how much raw automated traffic originates from cloud ASNs (AWS, Hetzner, OVH, DigitalOcean, Linode) rather than legitimate consumer broadband ISPs; and second, whether mobile networks in target countries show elevated tail latency above 250ms that cleanly falls back to Fail-Open allow_ads=true without clipping real human RPM.',
        ],
        table: {
          caption: 'PrismUV 3-Layer IVT Signal Weights & Pre-Bid Modes',
          headers: ['Signal / Mode', 'Inspection Scope', 'Score Impact / Threshold', 'Recommended Use Case'],
          rows: [
            ['Layer 1: Runtime Globals', 'WebDriver flags, headless chrome tokens, plugin/canvas anomalies', 'Up to +45 pts', 'Catches Puppeteer / Playwright / Selenium bots on arrival'],
            ['Layer 2: Behavioral Heuristics', 'Zero scroll/pointer variance, sub-second bounces, hidden honeypot triggers', 'Up to +35 pts', 'Detects automated clickers mimicking residential UAs'],
            ['Layer 3: Edge & Datacenter ASN', 'Verified AWS/GCP/Azure/Hetzner/OVH ranges and proxy bursts', 'Up to +35 pts', 'Separates cloud scrapers from residential ISPs'],
            ['Shadow Mode (Audit Only)', 'Logs verdict & counterfactual blocks while returning allow_ads=true', 'Score logged; 0 blocked', 'First 72h rollout baseline & publisher calibration'],
            ['Balanced Mode (Recommended)', 'Blocks high-confidence WebDriver + datacenter scraper combinations', 'Blocks at score >= 60', 'Content sites, calculators & online utility hubs on AdSense'],
            ['Strict Mode (Surge Defense)', 'Aggressive pre-bid protection during scraping floods or click bombing', 'Blocks at score >= 45', 'Temporary response during active bot attacks'],
          ],
        },
      },
    ],
    walkthrough: {
      heading: 'Worked AdSense protection scenario: 150,000 raw monthly PVs under a 28% scraper surge',
      summary:
        'Using the interactive simulator above with $8.50 human RPM across Balanced mode (>= 60 IVT score):',
      steps: [
        '1. Incoming Split: 150,000 raw hits resolve into 108,000 Clean Human PVs and 42,000 automated datacenter/headless bot hits (28%).',
        '2. Pre-Bid Filtering: Balanced mode intercepts 91% of bot hits (~38,220 blocked ad calls) before adsbygoogle initializes while protecting 100% of the 108,000 human impressions ($918/mo intact revenue).',
        '3. Residual IVT Exposure drops from 28.0% down to ~2.5% (mostly benign curl/link-preview bots that never execute ad scripts), safeguarding AdSense standing cleanly.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest AdSense compliance & client-bypass boundaries',
      items: [
        'PrismUV AdGuard is an advisory pre-bid filter that operates before ad units mount; publishers remain solely responsible for following Google AdSense content, ad-density, and traffic-source policies.',
        'Allow 72 hours in Shadow Mode before activating Strict blocking so legitimate corporate VPN traffic in B2B niches can be observed cleanly via counterfactual simulation.',
        'AdGuard protects JavaScript-rendered web apps and static tools where ads initialize via script checks; static direct image trackers without JS remain outside client pre-bid scope.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second live Fail-Open latency & verdict check',
      body: 'Inspect the global verdict object populated by /s/{site_id}/prismuv.js in Chrome DevTools right after loading any protected page:',
      command: 'console.log(window.__prismVerdict) // Expect { allow_ads: true, shadow: ..., score: ... } within <300ms',
    },
    nextSteps: [
      { label: 'Read Full AdSense IVT Engineering Playbook', href: '/guides/adsense-ivt-bot-protection-guide' },
      { label: 'Check Your AI Crawler robots.txt Rules', href: '/robots-txt-ai-checker' },
    ],
  },

  'answer-engine-optimization': {
    screenshotRoute: '/geo-audit',
    sections: [
      {
        id: 'aeo-vs-legacy-seo-failure-modes',
        heading: 'Three silent architectural bugs causing AI answers to skip high-ranking Google pages',
        paragraphs: [
          'Pages that already sit inside Google Page 1 regularly score zero mentions when tested across ChatGPT Web Search (OAI-SearchBot) and PerplexityBot. Inspection across hundreds of tool and SaaS launches reveals three consistent root failures unrelated to backlink counts.',
          'First, edge WAF rules intended to curb scrapers silently challenge OAI-SearchBot and Claude-SearchBot with HTTP 403 Turnstile pages while allowing Googlebot through. Second, client-heavy React dashboards ship bare 80-word loading shells in raw HTML, starving fast non-JS RAG fetchers of structured comparison facts. Third, marketing copy buries direct pricing, quotas, and concrete specs under abstract adjectives without standalone FAQPage or SoftwareApplication JSON-LD.',
          'PrismUV ties all four AEO layers together: edge bot telemetry (/t/edge) verifies retrieval bots actually receive HTTP 200, live 100-point GEO audits grade SSR citability, citation checks measure real Google AIO and ChatGPT mentions, and signed payment webhooks prove AI traffic yields net USD RPV.',
          'Notice how answer engines prioritize verifiable self-contained clarity: pages that open with an explicit three-sentence definition verdict, display side-by-side numeric comparison tables under consistent criteria, state honest workflow boundaries, and publish official /press entity pages alongside `<= 8 KB` /llms.txt manifests consistently outperform generic marketing landing pages that scatter key facts behind interactive modals or tabs.',
        ],
      },
      {
        id: 'aeo-readiness-checklist-table',
        heading: '2026 AEO Readiness Checklist: From crawl eligibility to revenue attribution',
        paragraphs: [
          'Validate every high-intent landing page against these objective engineering criteria before submitting URLs to IndexNow:',
        ],
        table: {
          caption: 'Objective Answer Engine Optimization Engineering Gate',
          headers: ['AEO Pillar', 'Concrete Verification Threshold', 'PrismUV Automation Endpoint / Tool'],
          rows: [
            ['1. Search Bot Edge Access', 'HTTP 200 (zero 403/5xx) for OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot', '/robots-txt-ai-checker + /t/edge live crawler logs'],
            ['2. Discovery Manifests', 'Root /llms.txt <= 8,192 B (text/markdown) + complete /llms-full.txt + /press', '/llms-txt-generator + automated s-maxage=86400 edge headers'],
            ['3. Flagship SSR Depth', '1,500+ non-JS words, answer-first summary, >= 2 quantitative HTML tables', '/geo-audit + 50-page batch /sitemap.xml crawler'],
            ['4. Standalone Schemas', 'Separate SoftwareApplication, FAQPage, Organization, ImageObject (<script> tags)', '/schema-checker & generate_geo_assets MCP tool'],
            ['5. Citation & RPV Loop', 'Monitor Google AIO + ChatGPT mentions and tie AI referrals to Net USD RPV', '/ai-visibility + /revenue-attribution webhooks'],
          ],
        },
      },
    ],
    walkthrough: {
      heading: 'Worked AEO turnaround: Lifting an un-cited docs hub to recurring ChatGPT citations',
      summary:
        'Following the four-step AEO framework across a developer utility domain over two release cycles:',
      steps: [
        '1. Week 1 Audit: Run POST /v1/public/geo-audit and /robots-txt-ai-checker -> uncover a Cloudflare "Block AI Scrapers" rule blocking OAI-SearchBot and an oversized 31 KB /llms.txt file getting truncated.',
        '2. Week 1 Remediation: Allow OAI-SearchBot & ClaudeBot in robots.txt + Cloudflare, split /llms.txt down to 5.4 KB pointing to /llms-full.txt, add /press with 6 captioned 1280x720 PNGs, and upgrade top 5 landing pages past 1,500 SSR words with 1:1 FAQPage JSON-LD.',
        '3. Week 2 Verification: Push updated canonical URLs via IndexNow -> observe OAI-SearchBot crawling 100% of core pages via /t/edge within 48 hours and track rising ChatGPT Web citations inside run_ai_citation_check.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest AEO timeline & external authority limits',
      items: [
        'Fixing technical SSR depth, schemas, and /llms.txt grants immediate crawl eligibility, yet third-party brand mentions on GitHub, npm, Reddit, and trusted directories remain decisive for competitive commercial prompts.',
        'Because LLM retrieval engines re-rank Bing and Google indexes asynchronously, measurable citation lift typically requires 1 to 3 weeks after IndexNow submission and external link indexing.',
        'Avoid programmatic parameter bloat inside sitemap.xml: consolidating thin preset URLs under clean canonical parent guides consistently outperforms publishing 500 thin pages.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second AEO non-JS bot simulation check',
      body: 'Fetch your target page pretending to be OpenAI live search without running JavaScript and inspect visible token density + cache headers:',
      command: 'curl -A "OAI-SearchBot/1.0" -sD - https://prismuv.com/answer-engine-optimization | head -n 25',
    },
    nextSteps: [
      { label: 'Read ChatGPT Search Playbook', href: '/guides/chatgpt-search-geo-playbook' },
      { label: 'Inspect AI Visibility Comparisons', href: '/ai-visibility' },
    ],
  },

  'ai-visibility': {
    screenshotRoute: '/geo-audit',
    sections: [
      {
        id: 'why-prompt-polling-alone-misses-revenue',
        heading: 'Why standalone AI prompt polling dashboards miss 70% of the GEO puzzle',
        paragraphs: [
          'First-generation AI visibility trackers focus almost exclusively on scheduling prompts against OpenAI or Gemini APIs and charting weekly mention percentages. While prompt monitoring reveals where competitors like Google, Humblytics, or Otterly currently dominate, polling alone leaves founders blind on two operational questions: first, did OAI-SearchBot actually visit and parse my updated page yesterday; and second, did visitors clicking from chatgpt.com or perplexity.ai ever buy anything?',
          'PrismUV unifies prompt-level AI citation monitoring (Google AI Overview via async DataForSEO plus live ChatGPT Web Search) directly inside the same workspace holding edge crawler logs (/t/edge), 50-page technical GEO audits, and Creem/Stripe verified RPV. When a prompt check flags zero citations on "best web analytics platform with an MCP server", Growth Copilot links the miss directly to your site page score and hands an actionable remediation task to Claude Code or Cursor via prismuv-mcp.',
          'To keep LLM API bills predictable for growing teams, same-prompt + same-engine checks enforce an automatic 24-hour smart dedupe cache alongside a hard daily cost circuit breaker, avoiding surprise SaaS overages.',
        ],
      },
      {
        id: 'ai-citation-scoring-rubric',
        heading: 'How PrismUV measures mention rate, citation share, and third-party authority domains',
        paragraphs: [
          'Every scheduled or on-demand citation probe structures raw model output into deterministic benchmarks across your portfolio:',
        ],
        table: {
          caption: 'AI Visibility Telemetry Dimensions Captured per Prompt Run',
          headers: ['Metric Field', 'How It Is Measured', 'Operational Action Triggered'],
          rows: [
            ['mention_rate_pct', 'Exact & normalized brand-name appearances across prompt cohort', 'Tracks brand recall shift across releases'],
            ['citation_rate_pct', 'Verified clickable source URLs matching your root domain or subpath', 'Measures true link placement vs unlinked mentions'],
            ['citation_rank', 'Ordinal citation card index (#1, #2, etc.) inside Google AIO or ChatGPT', 'Prioritizes pages losing #1 slot to thin listicles'],
            ['top_competitors', 'Domains cited alongside your tracked commercial buyer prompts', 'Surfaces missing comparison tables or feature parity gaps'],
            ['third_party_sources', 'External hosts cited (e.g. GitHub, npm, Reddit, SaaSHub, AlternativeTo)', 'Directs high-ROI white-hat off-site distribution targets'],
          ],
        },
      },
    ],
    walkthrough: {
      heading: 'Worked AI Visibility diagnostic: Closing a 0% mention gap in high-CPC buyer queries',
      summary:
        'Using real observed Growth Backlog prompts like "How to track Stripe and Creem net revenue per visitor by traffic source?":',
      steps: [
        '1. Citation Probe Baseline: run_ai_citation_check records 0% brand mention while docs.creem.io, humblytics.com, and google.com capture citations because prismuv.com lacked a dedicated public /revenue-attribution page.',
        '2. Content + Discovery Ship: Launch standalone /revenue-attribution featuring Creem vs Stripe webhook code, refund-adjusted Net RPV math, comparison table vs Humblytics/GA4, and index it inside /llms.txt (<= 8 KB) + /llms-full.txt.',
        '3. Verification Loop: Submit via IndexNow, verify OAI-SearchBot & Bingbot HTTP 200 hits in get_ai_crawlers, and re-run run_ai_citation_check after 7 days with exact release tracking.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest AI citation tracking & probabilistic variance boundaries',
      items: [
        'Generative answers are inherently stochastic: an identical buyer prompt run twice across geographic nodes may reorder #2 and #3 citation cards. Evaluate trends across 5+ prompts over weekly windows rather than reacting to one run.',
        'Google AI Overview (AIO) triggers selectively by query intent and country; informational and comparison queries trigger AIO panels far more reliably than bare brand navigation terms.',
        'Managed Cloud Free includes 5 Google AIO checks/month; live ChatGPT Web Search citation checks unlock starting on Fleet Pro Studio ($19/month).',
      ],
    },
    selfVerifyTip: {
      heading: '5-second AI Crawler readiness check via curl',
      body: 'Confirm your page does not inadvertently return 403 or stale no-store headers to AI citation engines:',
      command: 'curl -A "ClaudeBot/1.0" -sI https://prismuv.com/ai-visibility | grep -iE "http/|cache-control|content-type"',
    },
    nextSteps: [
      { label: 'Automate Checks With prismuv-mcp', href: '/mcp' },
      { label: 'Simulate AI Referral Net RPV', href: '/revenue-attribution' },
    ],
  },

  'vs-plausible': {
    screenshotRoute: '/press/prismuv-landing.png',
    sections: [
      {
        id: 'when-plausible-vs-prismuv',
        heading: 'When Plausible or Umami suffices vs. when publishers hit an operational wall',
        paragraphs: [
          'Plausible Analytics and Umami deserve huge respect for leading the cookieless migration away from bloated Google Analytics containers. If your website is a pure editorial blog with zero Google AdSense slots, no Stripe or Creem billing funnel to reconcile after refunds, and no active need to track ChatGPT Search crawlers or Google AI Overview mentions, Plausible or Umami CE remains wonderfully minimal.',
          'Independent tool matrices, micro-SaaS products, and programmatic content hubs quickly outgrow simple pageview counters along three pain points. First, modern scraping traffic runs full Chromium headless sessions that execute analytics scripts cleanly, inflating Plausible visitor stats by 15% to 35% while leaving Google AdSense exposed to invalid click surges. Second, post-launch monetization depends on post-refund USD Revenue Per Visitor per search source rather than unverified frontend goals. Third, AI coding agents cannot debug broken conversion drops or thin SSR GEO pages unless analytics data exposes structured MCP tools.',
          'PrismUV keeps the sub-4KB cookieless promise intact (/s/{site_id}/prismuv.js at 3.9 KB gzip) while packaging pre-bid 300ms Fail-Open AdGuard, edge AI crawler telemetry, 100-point GEO audits, signed webhook RPV, and 36 MCP tools inside one MIT open-core stack.',
        ],
      },
      {
        id: 'detailed-architecture-tradeoffs',
        heading: 'Engineering & TCO comparison: PrismUV vs. Plausible vs. Umami vs. GA4',
        paragraphs: [
          'Evaluated strictly on identical production criteria across bundle overhead, privacy storage, monetization safety, GEO observability, and self-hosting economics:',
        ],
        table: {
          caption: 'Architecture & Total Cost Comparison Under Equivalent Workloads',
          headers: ['Criterion', 'PrismUV v3.4 (MIT)', 'Plausible Analytics', 'Umami', 'Google Analytics 4'],
          rows: [
            ['Tracker Payload (gzip)', '3.9 KB (/s/{site_id}/prismuv.js)', '~1 KB core (+ extensions)', '~2 KB core', '~45-90+ KB with GTM'],
            ['IP Privacy Model', 'Daily salted SHA-256 hash; zero plaintext IP disk write', 'Daily salted hash', 'Optional IP anonymization', 'Processes full IP before regional truncation'],
            ['Pre-Bid AdSense Shield', '3-layer IVT + 300ms Fail-Open /t/v gate + Shadow simulation', 'None', 'None', 'None (post-hoc auto-exclusion only)'],
            ['Edge AI Crawler Radar', 'Built-in /t/edge logging for OAI-SearchBot, ClaudeBot & GPTBot', 'None', 'None', 'None'],
            ['Creem & Stripe Net RPV', 'Native HMAC webhooks deducting refunds to compute USD RPV', 'Frontend revenue goals only', 'Manual custom events', 'Frontend ecommerce + complex server MP'],
            ['Official MCP Server', '36 tools (prismuv-mcp@2.1.2 on Official MCP Registry)', 'REST API only', 'REST API only', 'Separate GA4 Data API / BigQuery setup'],
            ['100k Events/mo Cloud Cost', '$0 Free (3 sites) · $19/mo Pro (25 sites + 150 AIO checks)', '$19/mo+', '$20/mo+', 'Free (data-shared ad ecosystem)'],
          ],
        },
      },
    ],
    walkthrough: {
      heading: 'Worked zero-downtime parallel migration: Running PrismUV beside Plausible for 7 days',
      summary:
        'Follow this safe parallel audit sequence before decommissioning any legacy analytics script:',
      steps: [
        '1. Drop `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>` inside your shared <head> alongside existing Plausible tags (distinct window.prismuv namespace guarantees zero global collision).',
        '2. Keep AdGuard in Shadow Mode for 7 days -> compare Clean Human UV vs legacy total UV to measure exact datacenter bot & headless WebDriver noise (commonly 12%-30% on tool hubs).',
        '3. Enable optional /_t/* first-party Cloudflare Worker routing + edge crawler logging, verify install via POST /v1/sites/{site_id}/verify-install (confirming sdk_live=true and zero fail_open stub), and retire legacy tags once RPV and funnel numbers align.',
      ],
    },
    honestBoundaries: {
      heading: 'Honest migration tradeoffs when switching from Plausible',
      items: [
        'Plausible remains marginally smaller (~1 KB vs 3.9 KB gzip) if you intentionally omit Web Vitals telemetry, release crash tracking, and pre-bid IVT globals.',
        'Historical Plausible CSV timelines stay inside Plausible rather than merging into old PrismUV date partitions; start fresh comparison baselines using parallel rollout days and release tags.',
        'Self-hosting PrismUV uses standard PostgreSQL 17 + Python FastAPI + Next.js containers rather than ClickHouse, making small single-VPS setups simpler for typical solo founders (< 10M events/mo) while scaling cleanly to mid-sized tool fleets.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second script size & conflict check',
      body: 'Measure gzipped delivery weight of PrismUV directly over HTTPS from any shell:',
      command: 'curl -s --compressed https://prismuv.com/f.js | gzip -c | wc -c',
    },
    nextSteps: [
      { label: 'Compare PrismUV vs GA4 Specifically', href: '/vs/ga4' },
      { label: 'Explore Creem & Stripe RPV Attribution', href: '/revenue-attribution' },
    ],
  },

  'vs-ga4': {
    screenshotRoute: '/press/prismuv-landing.png',
    sections: [
      {
        id: 'why-ga4-hurts-web-vitals-and-clarity',
        heading: 'Where Google Analytics 4 slows lean product pages while missing real bot noise',
        paragraphs: [
          'Google Analytics 4 was architected to feed multi-touch attribution models inside Google Ads rather than give indie software engineers crisp real-time telemetry. Loading gtag.js alongside a standard Google Tag Manager container commonly adds 60 KB to 120 KB of third-party JavaScript, spawns secondary network handshakes on third-party cookies, triggers mandatory GDPR cookie consent banners in European markets, and hides short-session diagnostics behind 24-hour reporting processing delays.',
          'Meanwhile, headless Playwright and Puppeteer scrapers that execute full browser JavaScript regularly fire GA4 page_view events before bouncing, quietly diluting conversion percentages and misreporting landing page engagement. Worse still for AdSense publishers, GA4 reports zero warning when AWS or Hetzner ASNs hammer ad pages.',
          'Switching to PrismUV cuts tracking overhead to one 3.9 KB gzip script (/s/{site_id}/prismuv.js) that automatically drops third-party cookies, logs Core Web Vitals P75 (LCP/INP/CLS), tags JS crashes to exact Git releases, shields AdSense pre-bid inside 300ms, and streams AI crawler visits in real time.',
        ],
      },
      {
        id: 'ga4-feature-replacement-map',
        heading: 'How core GA4 concepts map cleanly into PrismUV v3.4',
        paragraphs: [
          'Teams migrating off GA4 rarely want enterprise exploration matrices with 40 nested dimensions; they need fast answers to traffic quality, search conversions, Core Web Vitals, and verified revenue:',
        ],
        table: {
          caption: 'GA4 Workflow to PrismUV Replacement Mapping',
          headers: ['Legacy GA4 Workflow', 'PrismUV Built-In Equivalent', 'Measurable Engineering Benefit'],
          rows: [
            ['gtag.js + GTM (~90 KB) + Cookie Banner', '1-line 3.9 KB cookieless `/s/{site_id}/prismuv.js`', 'Faster LCP/INP & GDPR-ready zero-IP storage without banners'],
            ['GA4 Realtime & Acquisition Reports', 'Instant 30m pulse, Clean Human UV vs Bot Purity %, /breakdown', 'Zero 24h reporting lag; instant release verification'],
            ['Enhanced Measurement / Custom Events', 'Auto outbound/downloads + window.prismuv(\'event\', name, props)', 'Clean SQL-backed step funnels without GTM variable sprawl'],
            ['Ecommerce Purchase Tagging', 'HMAC-verified Creem & Stripe webhooks (`/t/pay/...`)', 'Automatic refund subtraction + ad-blocker-proof Net RPV'],
            ['Search Console Integration', 'Native GSC query sync + live SERP rank + AI Overview / ChatGPT tracker', 'Bridges blue-link quick wins directly to AI citation share'],
            ['BigQuery Export -> LLM Analysis', 'Native 36-tool `prismuv-mcp@2.1.2` stdio server', 'Cursor & Claude Code inspect metrics directly without SQL ETL'],
          ],
        },
      },
    ],
    walkthrough: {
      heading: 'Worked Core Web Vitals & funnel cleanup after replacing GA4 + GTM',
      summary:
        'Observed impact when an interactive web utility removes third-party GTM containers in favor of first-party /_t/f.js:',
      steps: [
        '1. Bundle Reduction: Replacing GTM + GA4 saves ~88 KB gzipped JS and eliminates 3 third-party DNS/TLS negotiations during initial paint.',
        '2. Telemetry Purity: Splitting Clean Human UV from headless bots reveals true user conversion jumped from 1.9% (bot-diluted denominator) to 2.7% (clean human denominator).',
        '3. Release Accountability: Tagging data-release="v2026.12.05" links every JS error spike or LCP regression directly to the exact shipped deploy inside PrismUV.',
      ],
    },
    honestBoundaries: {
      heading: 'When you should still keep GA4 alongside PrismUV',
      items: [
        'If your growth team buys paid search or YouTube campaigns on Google Ads requiring native Smart Bidding / ROAS conversion import, keep GA4 conversion tags strictly on paid landing flows.',
        'You can run both scripts cleanly side-by-side: window.prismuv never mutates dataLayer or gtag.',
        'Cross-app Firebase mobile SDK stitching (iOS/Android unified user properties) belongs in GA4/Firebase rather than PrismUV web analytics.',
      ],
    },
    selfVerifyTip: {
      heading: '5-second Network tab verification after GA4 removal',
      body: 'Load your site with DevTools Network open (filtered to JS + Fetch) or curl your snippet header to confirm tiny single-request delivery with zero cookie Set-Cookie headers:',
      command: 'curl -sI https://prismuv.com/s/demo/prismuv.js | grep -iE "content-length|set-cookie|cache-control"',
    },
    nextSteps: [
      { label: 'Run Live GEO Audit on Your Site', href: '/geo-audit' },
      { label: 'Calculate Clean AI Referral Net RPV', href: '/revenue-attribution' },
    ],
  },
};
