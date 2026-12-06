# PrismUV (`prismuv.com`) · 100x Google SEO Growth Plan & Experiment Tracker

> **Created**: `2026-12-06`  
> **Domain**: `https://prismuv.com` (`site_id = prismuv`)  
> **Scope**: Independent growth architecture, falsifiable hypotheses (`H1–H5`), technical SEO backlog, and weekly verification ledger strictly for **PrismUV**.

---

## 1. Verified Baseline (`2026-12-06`)

| Metric | Baseline Value (Before This Initiative) | Source |
|---|---|---|
| 30d Clean Human UV / PV | `23` UV / `91` PV | PrismUV Production DB |
| 30d Google Organic Clean UV | `1` UV (`~4.3%`) | PrismUV Attribution Telemetry |
| Google Search Console (`sc-domain:prismuv.com`) | `0` rows / `0` impressions / `0` clicks (Sync OK) | GSC Sync Log |
| Google `site:prismuv.com` Direct Indexed Pages | `0` (only 3rd-party MCP directory mirrors) | Live SERP Probe |
| Sitemap Scale (`sitemap.xml`) | `27` URLs (`22` HTML + `5` `.md`/`.txt`) | `web/src/app/sitemap.ts` |
| Sitemap GEO Audit Score | `97/100` avg (`6` `title_suboptimal`, `3` `meta_suboptimal`, `0` thin SSR, `0` schema errors) | `sitemap_geo_runs` |
| Public HTML Edge Cache (`CF-Cache-Status`) | `DYNAMIC` across all probed pages (`913–1,205 ms` TTFB) | Live `curl -sI` |
| Edge Crawler Middleware (`web/src/middleware.ts`) | Matched only `7` routes (blind to `16` SEO/tool/guide/vs routes); missing `Claude-SearchBot` / `Claude-User` | Source Audit |
| Tracked `site_keywords` Hygiene | `6` high-intent keywords mis-mapped to `/geo-audit` or `/docs` | Production DB |
| Clean Product Funnel Conversion | `public_geo_audit_run`: `0` clean (`5` bot); `copy_1line_js`: `0` clean (`5` bot); `signup_completed`: `0` | Funnel Events |
| Backlink & External Entity Standing | GitHub MIT, `npm prismuv-mcp@2.1.2`, Official MCP Registry, Glama verified; `4` directory submissions queued (`punkpeye/awesome-mcp-servers`, AlternativeTo, SaaSHub, `mcp.so`) | Off-Site Launch Log |

### Core Bottleneck Diagnosis
PrismUV does not suffer from a content-quality deficit on existing pages (SSR depth already averages `1,500–2,400` words and schema accuracy is high). The `1` Google Organic UV bottleneck is caused by **four compounding constraints**:
1. **Indexing & Authority Cold-Start**: Too few referring domains to break sandbox trust and enter initial Google evaluation queues.
2. **HTML Delivery Latency (`CF-Cache-Status: DYNAMIC`, `~1.1s` TTFB)**: Cloudflare defaults to bypassing HTML caching unless an explicit Edge Cache Rule matches anonymous public GET requests.
3. **Narrow Search Surface & Mis-Mapped Intents**: Only `22` HTML pages total—zero pages targeting high-volume free webmaster micro-tools (`utm builder` `12,100/mo`, `open graph preview`), zero AI-bot encyclopedia pages (`/bots/*`), limited competitor coverage (`/vs/umami`, `/vs/fathom`, `/vs/posthog`, `/vs/cloudflare-web-analytics`), and zero framework integration pages (`/integrations/*`). Meanwhile, `6` tracked target keywords pointed at the wrong landing page.
4. **Crawler Observability Blind Spot & Weak Tool Conversion**: `middleware.ts` missed `16` public SEO routes, and `/geo-audit` had a UI tab bug hiding the embed badge panel alongside weak SDK installation CTAs.

---

## 2. North-Star Objective & Growth Trajectory

- **Primary Goal**: Grow Google Organic Clean UV **100x** from `1–2/mo` baseline to **`100–200/mo` within 90 days**, then scale validated content clusters toward **`1,000–5,000/mo` over 6–9 months** while turning organic free-tool visitors into active 1-line JS / workspace signups.

| Milestone Horizon | Target Indexation | Target Non-Brand GSC Impressions / mo | Target Google Organic UV / mo | Primary Bottleneck Addressed |
|---|---|---|---|---|
| **Day 0 → Day 14 (Foundation)** | `>= 50%` of `47` sitemap URLs indexed | `500–1,500` | `5–15` | Clean metadata (`0` warnings), Edge cache `< 150ms`, IndexNow, first backlinks |
| **Day 15 → Day 45 (Validation)** | `>= 75%` indexed (`>= 35/47`) | `5,000–15,000` | `40–80` | H3 validation slice (`20` new pages), GEO Badge embeds, Dev.to / Show HN |
| **Day 46 → Day 90 (100x Goal)** | `>= 85%` indexed + winning cluster scaled | `25,000–60,000` | **`100–200` (100x)** | Scaling winning H3 clusters + original AI crawler/IVT benchmark study |

---

## 3. Five Falsifiable Hypotheses (`H1–H5`)

Every SEO change is treated as an experiment with explicit leading indicators, Pass criteria, and Kill/Pivot triggers.

### `H1`: Edge HTML Caching + Title/Meta Hygiene + Full Crawler Observability Unlock Crawl Velocity
- **Hypothesis**: Shortening all `6` long `<title>` strings (`+10` char template buffer) and `3` long `<meta description>` tags to `0` GEO metadata warnings, expanding `middleware.ts` to track all public HTML routes (including `Claude-SearchBot` & `Claude-User`), and enabling Cloudflare Edge HTML Caching (`CF-Cache-Status: HIT`, TTFB `< 150ms`) increases verified Googlebot & AI search bot crawl coverage across inner routes and gets `>= 50%` of sitemap URLs indexed within 30 days.
- **Leading KPIs**: Sitemap GEO metadata warnings (`0`), public HTML TTFB (`< 150ms`), unique crawled URLs in `edge_crawler_events`, GSC indexed page count.
- **Pass Threshold**: `0` title/meta warnings on 50-page sitemap audit + `CF-Cache-Status: HIT` verified + `>= 24` URLs indexed by Day 30.
- **Kill / Pivot Trigger**: If `< 20%` of submitted pages index by Day 30 despite `< 150ms` TTFB and `0` soft-404s, inspect GSC "Crawled - currently not indexed" and prune/consolidate any lagging URLs before expanding page count.

### `H2`: Off-Site Entity & Open-Source Backlink Velocity Breaks Sandbox Cold-Start
- **Hypothesis**: Resolving the `4` pending directory submissions (`punkpeye/awesome-mcp-servers`, AlternativeTo, SaaSHub, `mcp.so`), shipping on OpenAlternative, publishing canonical engineering case studies (Dev.to/Hashnode) + Show HN, and driving embeddable `/v1/public/geo-badge.svg` footer/README badges produces `>= 10` authoritative referring domains and triggers first non-zero GSC impressions by Day 21.
- **Leading KPIs**: Approved referring domains, branded/unbranded referral clean UV, `copy_geo_badge` event count.
- **Pass Threshold**: `>= 10` referring domains + measurable referral traffic + GSC impressions rising above `500/mo` by Day 30.
- **Kill / Pivot Trigger**: If directory approvals stall past Day 14, prioritize original data studies (anonymized AI crawler latency & IVT benchmarks) and developer micro-tool outreach.

### `H3`: High-Intent Content & Micro-Tool Minimum Validation Slice (`20` New Pages Across `4` Clusters)
- **Hypothesis**: Expanding from `22` to `42` HTML pages (`47` total sitemap URLs) across four search-intent clusters—without creating thin programmatic boilerplate—captures non-brand search demand where PrismUV already holds product truth:
  - **Cluster A (`/bots` + 10 `/bots/[slug]`)**: AI Crawler Encyclopedia (`OAI-SearchBot`, `GPTBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, `Bytespider`).
  - **Cluster B (`/utm-builder` + `/og-preview`)**: Free high-volume webmaster tools (`12,100/mo` UTM demand + Open Graph checker backed by live `/v1/public/og-check`).
  - **Cluster C (`/vs/umami`, `/vs/fathom`, `/vs/posthog`, `/vs/cloudflare-web-analytics`)**: Commercial comparison intent pages with honest tradeoffs.
  - **Cluster D (`/integrations` + `/integrations/nextjs`, `/integrations/cloudflare-workers`)**: Framework setup guides with copy-paste CSP & edge telemetry code.
- **Leading KPIs**: Index rate per cluster at Day 30, non-brand GSC impressions & average position per cluster.
- **Pass Threshold**: `>= 70%` (`14/20`) of validation slice pages indexed within 30 days AND `>= 2` clusters generating recurring GSC impressions.
- **Kill / Pivot Trigger**: Pause scaling any cluster that sits `< 40%` indexed or `0` impressions at Day 45; enrich/merge weak pages before generating additional slugs (e.g., more `/integrations/[slug]` frameworks).

### `H4`: Free-Tool Utility → 1-Line JS / Signup Self-Conversion
- **Hypothesis**: Fixing UI clarity on `/geo-audit` (separating Embed Badge & `llms.txt` panels, adding 1-click SDK copy CTA in audit results) and embedding contextual "Monitor continuously with 1 line of JS" CTAs inside `/utm-builder`, `/og-preview`, and `/bots/*` lifts clean tool runs and drives `>= 3%` tool-to-signup or `copy_1line_js` conversion.
- **Leading KPIs**: Clean `public_geo_audit_run`, `public_og_check_run`, `copy_utm_url`, `copy_geo_badge`, `copy_1line_js`, `signup_completed`.
- **Pass Threshold**: `>= 10` clean free-tool runs/week and `>= 3%` conversion into `copy_1line_js` or `signup_completed` by Day 45.
- **Kill / Pivot Trigger**: If clean tool usage grows without downstream SDK copies/signups, A/B simplify CTA friction (pre-filled instant demo token or direct interactive snippet preview).

### `H5`: Answer-Engine (GEO) & AI Referral Feedback Loop
- **Hypothesis**: Exposing clean `/llms.txt` (`<= 8,192 B`), comprehensive `/llms-full.txt`, standalone JSON-LD schemas, `/bots/*` factual tables, and `Claude-SearchBot` / `OAI-SearchBot` edge logging establishes repeatable AI search indexing before classic blue-link rankings peak, driving measurable AI referral sessions (`ChatGPT` / `Perplexity` / `Claude`).
- **Leading KPIs**: `edge_crawler_events` by `ai_search` bot family (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`), `ai_visibility` citation rate on target prompts, AI referral clean UV.
- **Pass Threshold**: Weekly active crawls across all `4` search-AI crawler families on new cluster URLs and `>= 10` AI referral clean UVs/mo by Day 60.

---

## 4. Weekly 6-Metric Verification Cadence

Run every Monday via PrismUV Observatory + MCP (`get_site_overview`, `get_ai_crawlers`, `get_gsc_queries`, `get_pages_funnel`, `get_geo_audits`):

1. **Google Index Coverage**: Total indexed pages (`site:prismuv.com` + GSC index report) vs. `47` sitemap URLs.
2. **GSC Non-Brand Impressions & Clicks**: Top 20 queries, CTR, average position by cluster (`/bots`, `/utm-builder`, `/og-preview`, `/vs/*`, `/integrations/*`, `/geo-audit`).
3. **Edge Bot Crawl Depth**: Distinct URLs crawled by `Googlebot`, `Bingbot`, `OAI-SearchBot`, `ClaudeBot`, `Claude-SearchBot`, `PerplexityBot`.
4. **Performance & Health**: Homepage & tool TTFB (`< 150ms` after CF Cache Rule), P75 LCP/INP/CLS, `sitemap_geo_runs` score (`>= 98/100`), `0` 5xx/JS errors.
5. **External Authority**: Referring domains count, approved directories, `copy_geo_badge` embeds, live external badge referrals.
6. **Clean Conversion Funnel**: Clean tool runs (`public_geo_audit_run` + `public_og_check_run` + `copy_utm_url`) → `copy_1line_js` → `signup_completed`.

---

## 5. Execution Split (Autonomous Engineering vs. Owner Actions)

### Phase 0 & Phase 1 Validation Slice (Agent Execution Scope)
- [x] Fix `web/src/middleware.ts`: add `claude-searchbot` & `claude-user`; monitor all public Next.js routes via negative lookahead matcher.
- [x] Shorten `6` suboptimal page `<title>` strings (`<= 58` raw chars before ` · PrismUV`) and `3` long `<meta description>` strings (`120–155` chars) to achieve `0` GEO metadata warnings.
- [x] Fix `/geo-audit` tab rendering bug (`Embed Badge` vs `llms.txt`) and add inline `Copy Badge` + `Copy 1-Line JS` conversion actions.
- [x] Add `POST /v1/public/og-check` SSRF-safe Open Graph inspection endpoint + Nginx rate-limit rules + pytest coverage.
- [x] Launch H3 Validation Slice (`20` SSR/SSG pages): `/bots` + `10` `/bots/[slug]`, `/utm-builder`, `/og-preview`, `4` `/vs/[slug]` comparisons, `/integrations` + `2` `/integrations/[slug]` guides.
- [x] Update `sitemap.ts` (`47` URLs), `robots.ts`, `/llms.txt` (`<= 8,192 B`), `/llms-full.txt`, homepage & shell internal links, and remap `6` mis-mapped `site_keywords` rows + seed new cluster keywords in production DB.
- [x] Build, run backend/frontend test suites, deploy to `oracle1`, run 50-page Sitemap GEO Audit, submit new URLs to IndexNow, and run Playwright desktop/mobile smoke verification.

### Owner Manual Collaboration Checklist (`prismuv.com`)
1. **Cloudflare Dashboard — Edge HTML Cache Rule (`H1`, critical for TTFB `1.1s → <150ms`)**: Configure anonymous public HTML caching bypassing `prismuv_session` cookies and dynamic `/app`, `/login`, `/auth`, `/v1/`, `/t/`, `/live/` routes.
2. **Google Search Console (`H1`)**: Resubmit `https://prismuv.com/sitemap.xml` and run URL Inspection "Request Indexing" on priority money/tool pages.
3. **Off-Site Authority & Directory Follow-Up (`H2`)**: Follow up Monday `12-07` on the `4` open submissions (`punkpeye/awesome-mcp-servers`, AlternativeTo, SaaSHub, `mcp.so`), submit `OpenAlternative`, publish canonical engineering post on `Dev.to`/`Hashnode`, and run `Show HN` + value-first Reddit launches.
4. **Live Checkout Revenue Attribution (`H4/H5`)**: Verify Creem / Stripe webhook secret wiring when ready to close end-to-end RPV attribution.
