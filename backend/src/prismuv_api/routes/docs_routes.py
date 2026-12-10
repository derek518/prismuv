from __future__ import annotations

from typing import Any
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, PlainTextResponse

from prismuv_api.config import Settings
from prismuv_api.scoring import classify_crawler, hash_ip_daily


def _mcp_server_card(base_url: str) -> dict[str, Any]:
    return {
        "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        "name": "io.github.derek518/prismuv",
        "title": "PrismUV",
        "version": "2.1.2",
        "description": (
            "Cookieless optical analytics, 3-layer IVT shield, Fail-Open AdGuard, "
            "AI crawler GEO radar, verified Creem/Stripe RPV, and 36 MCP tools."
        ),
        "websiteUrl": base_url,
        "documentationUrl": f"{base_url}/docs",
        "openApiUrl": f"{base_url}/openapi.json",
        "skillUrl": f"{base_url}/docs/prismuv-skill.md",
        "pricingUrl": f"{base_url}/pricing.md",
        "repository": {
            "url": "https://github.com/derek518/prismuv",
            "source": "github",
        },
        "packages": [
            {
                "registryType": "npm",
                "identifier": "prismuv-mcp",
                "version": "2.1.2",
                "transport": {"type": "stdio"},
                "runtimeHint": "npx",
                "packageArguments": ["-y", "prismuv-mcp"],
                "environmentVariables": [
                    {"name": "PRISMUV_API_URL", "isRequired": True, "default": base_url},
                    {"name": "PRISMUV_TOKEN", "isRequired": True, "isSecret": True},
                ],
            }
        ],
        "toolsCount": 36,
        "authentication": {
            "required": True,
            "schemes": ["bearer"],
        },
    }


def create_docs_router(settings: Settings, repo: Any = None) -> APIRouter:
    router = APIRouter(tags=["docs"])

    def _base() -> str:
        return settings.public_base_url.rstrip("/")

    def _get_and_head(path: str, **kwargs: Any):
        def decorator(fn):
            router.get(path, **kwargs)(fn)
            router.head(path, include_in_schema=False, **kwargs)(fn)
            return fn

        return decorator

    def _log_self_crawler(request: Request, path: str) -> None:
        if repo is None:
            return
        try:
            ua = request.headers.get("user-agent") or ""
            match = classify_crawler(ua)
            if not match or match.category == "generic_bot":
                return
            raw_ip = (
                request.headers.get("cf-connecting-ip")
                or (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
                or (request.client.host if request.client else None)
            )
            _, ip24_hash = hash_ip_daily(raw_ip, settings.ip_salt_secret)
            country = (request.headers.get("cf-ipcountry") or "").strip()[:8] or None
            repo.record_edge_crawl(
                site_id="prismuv",
                path=path,
                status_code=200,
                crawler_name=match.name[:64],
                crawler_category=match.category[:32],
                user_agent=ua[:300],
                country=country,
                asn=None,
                ip24_hash=ip24_hash,
            )
        except Exception:
            pass

    @_get_and_head("/llms.txt", response_class=PlainTextResponse)
    def llms_txt(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/llms.txt")
        b = _base()
        content = f"""# PrismUV

> Optical web analytics, 3-layer invalid-traffic (IVT) shield, Fail-Open AdGuard, AI edge crawler telemetry (GEO Radar), Creem/Stripe verified RPV, and release-linked JS crash sentry.

## When to use this
- Reach for PrismUV when connecting cookieless human web analytics (<4KB SDK), 3-layer IVT AdSense defense, AI edge crawler telemetry, 100-pt GEO citability audits, Creem/Stripe RPV attribution, or 36 MCP analytics/GEO automation tools (`npx -y prismuv-mcp`).
- Not a fit: native Google Ads ROAS conversion bidding, mouse heatmaps/session screen replays, or unauthenticated writes to private site analytics endpoints.

## Quick answers
- Install MCP in Claude Code, Cursor, or Codex CLI: run `npx -y prismuv-mcp` with `PRISMUV_API_URL={b}` and `PRISMUV_TOKEN=prism_live_...` ([Setup Guide]({b}/mcp)).
- Pricing policy: Self-Hosted Core `$0` (MIT), Cloud Free `$0` (3 sites), Fleet Pro Studio `$19/mo` (25 sites), AutoSite Network `$79/mo` (200 sites) — single-owner workspaces with scoped API/MCP tokens and zero per-seat fees ([pricing.md]({b}/pricing.md)).
- No-signup free tools: run instant checks at `{b}/geo-audit`, `{b}/llms-txt-generator`, `{b}/robots-txt-ai-checker`, and `{b}/schema-checker`.

## Key facts
- Official Brand & Canonical Domain: PrismUV ({b}/) — MIT open-source self-hostable Docker + PostgreSQL 17 stack (`https://github.com/derek518/prismuv`).
- Single-Line SDK Size & Namespace: ~4.3 KB gzip (~9.4 KB raw) cookieless script (`/s/YOUR_SITE_ID/prismuv.js`) exporting collision-safe `window.prismuv` (leaves any existing `window.pvuv` script untouched) with Clean Human UV, Core Web Vitals, JS crashes (`data-release`), Fail-Open AdGuard (`/t/v`, 300ms), and `window.prismuv.guardPixel()` ad-pixel gating.
- Official AI Crawler IP Verification: Edge beacon (`/t/edge`) and ingest scoring classify `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`, `ProfoundBot`, and cross-check official operator IP ranges / ASNs to catch imposter scrapers (`Fake <Bot>`).
- Pricing & Monthly AI Quotas: Self-Hosted Core ($0 unlimited events); Managed Cloud Free ($0, 3 sites, 100k events/mo, 5 Google AIO checks/mo); Fleet Pro Studio ($19/mo, 25 sites, 150 AIO + 30 ChatGPT Web checks/mo); AutoSite Network ($79/mo, 200 sites, 800 AIO + 150 ChatGPT checks/mo).
- AI Agent & MCP Integration: `prismuv-mcp@2.1.2` (`io.github.derek518/prismuv` on Official MCP Registry) exposes 36 analytics, GEO audit, and Growth Copilot tools for Claude Code, Cursor, Windsurf, and Codex CLI.
- Privacy & Contact: Zero plaintext IP storage (daily rotating SHA-256 `ip_hash` and `/24`); Press & Support: `hello@prismuv.com`.

## Free GEO & Analytics Tools (No Signup Required)
- [Interactive Zero-Login Observatory Demo]({b}/demo)
- [Free AdSense IVT, ads.txt & Mediapartners-Google Checker]({b}/adsense-ivt-checker)
- [Live GEO Audit & llms.txt Checker]({b}/geo-audit)
- [Full-Site llms.txt & llms-full.txt Generator]({b}/llms-txt-generator)
- [AI Crawler robots.txt Checker (12 Bots)]({b}/robots-txt-ai-checker)
- [JSON-LD Schema Checker & GEO Markup Generator]({b}/schema-checker)
- [Free UTM Builder & Campaign URL Parser]({b}/utm-builder)
- [Open Graph Preview & Social Meta Checker]({b}/og-preview)
- [36-Tool MCP Analytics Explorer & Config Builder]({b}/mcp)
- [Creem & Stripe Net RPV Attribution Calculator]({b}/revenue-attribution)

## Product Pillars, Comparisons & Engineering Playbooks
- [AI Crawler & Search Bot Directory (/bots)]({b}/bots)
- [Next.js, Cloudflare Workers, Vercel, WordPress & Chrome Guides (/integrations)]({b}/integrations)
- [WordPress Official AdSense IVT & Analytics Plugin]({b}/integrations/wordpress)
- [Chrome Live GEO & AI Bot Checker Extension]({b}/integrations/chrome-extension)
- [Vercel First-Party /_t Proxy & guardPixel() Starter]({b}/integrations/vercel)
- [Engineering Playbook Hub (/guides)]({b}/guides)
- [2026 Benchmark: Real AI Crawler Ratios & AdSense IVT]({b}/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark)
- [ChatGPT Search & Perplexity GEO Playbook]({b}/guides/chatgpt-search-geo-playbook)
- [llms.txt vs llms-full.txt Specification Guide]({b}/guides/llms-txt-specification-guide)
- [robots.txt & Cloudflare WAF AI Crawler Guide]({b}/guides/ai-crawler-robots-txt-cloudflare-guide)
- [AdSense IVT & 300ms Fail-Open Architecture Guide]({b}/guides/adsense-ivt-bot-protection-guide)
- [AI Visibility Tracker (Google AI Overview & ChatGPT)]({b}/ai-visibility)
- [Answer Engine Optimization Tool & AI Citation Tracker]({b}/answer-engine-optimization)
- [Fail-Open AdSense IVT Shield & Bot Detection]({b}/adguard)
- [Plausible, Umami & GA4 Same-Criteria Benchmark]({b}/vs/plausible)
- [DataFast, Rybbit, ClickCease & Ahrefs Web Analytics Alternatives]({b}/vs/datafast)
- [Peec AI, Otterly.AI & Profound AI Visibility Alternatives]({b}/vs/peec-ai)
- [PVUV.ai Alternative Comparison]({b}/vs/pvuv-ai)
- [Profound Alternative Comparison]({b}/vs/profound)
- [Google Analytics 4 (GA4) Alternative Comparison]({b}/vs/ga4)
- [Interactive User & Developer Docs (MCP Analytics)]({b}/docs)
- [Live Verified Public Telemetry Sample (LokaDrop)]({b}/live/lokadrop)

## Machine-Readable Endpoints & Official Press Assets
- [Official Press Kit, Facts & 1280x720 Screenshots]({b}/press)
- [Official 1280x720 Product Screenshot]({b}/press/prismuv-landing.png)
- [Full Fact-Dense AI Catalog (llms-full.txt)]({b}/llms-full.txt)
- [Machine-Readable Pricing & Quotas (pricing.md)]({b}/pricing.md)
- [MCP Server Card JSON]({b}/.well-known/mcp/server-card.json)
- [OpenAPI JSON Schema]({b}/openapi.json)
- [REST API & SDK Reference (Markdown)]({b}/docs/api.md)
- [AI Coding Tools & MCP Integration Guide (Markdown)]({b}/docs/ai-integration.md)
- [PrismUV Official Agent Skill (SKILL.md)]({b}/docs/prismuv-skill.md)

## Fastest 1-Line Drop-In Integration (`<head>`)
```html
<script defer src="{b}/s/YOUR_SITE_ID/prismuv.js"></script>
```
Run `curl -sI {b}/llms.txt` or `curl -s {b}/s/demo/prismuv.js | wc -c` to verify bundle footprint directly. For custom Cloudflare `/_t/*` first-party proxies, configure `PRISMUV_UPSTREAM` and your site `PRISMUV_EDGE_SECRET`.
"""
        return PlainTextResponse(
            content,
            media_type="text/markdown; charset=utf-8",
            headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"},
        )

    @_get_and_head("/llms-full.txt", response_class=PlainTextResponse)
    def llms_full_txt(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/llms-full.txt")
        b = _base()
        content = f"""# PrismUV — Complete Product, Architecture, Pricing & GEO Specification (llms-full.txt)

> Version: PrismUV v3.5.0 · Verified Date: 2026-12-07 · Official URL: {b}/
> Summary: Privacy-first optical web analytics, 3-layer invalid-traffic (IVT) shield, Fail-Open AdGuard for Google AdSense protection, AI crawler edge telemetry, Google AI Overview & ChatGPT Web citation tracking, Creem/Stripe verified RPV revenue attribution, and 36 MCP tools in one <4KB script.

## 1. Public Navigation, Free Tools, Playbooks & Verified URLs
- Homepage & Live Interactive Optics Demo: {b}/
- Free Live GEO Audit Tool & llms.txt Checker: {b}/geo-audit
- Free Full-Site llms.txt & llms-full.txt Generator: {b}/llms-txt-generator
- AI Crawler robots.txt Checker & Rule Generator: {b}/robots-txt-ai-checker
- JSON-LD Schema Checker & Standalone GEO Markup Generator: {b}/schema-checker
- Free UTM Builder & URL Cleaner: {b}/utm-builder
- Free Open Graph Preview & Meta Tag Checker: {b}/og-preview
- AI Crawler & Search Bot Directory (10 Bots): {b}/bots
  - OAI-SearchBot: {b}/bots/oai-searchbot
  - GPTBot: {b}/bots/gptbot
  - ChatGPT-User: {b}/bots/chatgpt-user
  - ClaudeBot: {b}/bots/claudebot
  - Claude-SearchBot: {b}/bots/claude-searchbot
  - Claude-User: {b}/bots/claude-user
  - PerplexityBot: {b}/bots/perplexitybot
  - Google-Extended: {b}/bots/google-extended
  - Applebot-Extended: {b}/bots/applebot-extended
  - Bytespider: {b}/bots/bytespider
- Framework & Edge Integrations (/integrations): {b}/integrations
  - Next.js App Router & Edge Middleware Guide: {b}/integrations/nextjs
  - Cloudflare Workers First-Party /_t Proxy Guide: {b}/integrations/cloudflare-workers
- 36-Tool MCP Analytics Explorer & IDE Setup Generator (Claude Code / Cursor / Codex): {b}/mcp
- Creem & Stripe Net RPV Attribution Calculator & Webhook Guide: {b}/revenue-attribution
- Engineering Playbook Hub (/guides): {b}/guides
  - How to Rank in ChatGPT Search & Perplexity (2026 Technical GEO Playbook): {b}/guides/chatgpt-search-geo-playbook
  - llms.txt vs llms-full.txt Specification, Size Budgets & Stack Recipes: {b}/guides/llms-txt-specification-guide
  - Allowing OAI-SearchBot & ClaudeBot in robots.txt + Cloudflare WAF: {b}/guides/ai-crawler-robots-txt-cloudflare-guide
  - Stopping Datacenter Bots Before Google AdSense Loads (300ms Fail-Open IVT): {b}/guides/adsense-ivt-bot-protection-guide
- AI Search Visibility & Google AIO / ChatGPT Citation Tracker: {b}/ai-visibility
- Answer Engine Optimization Tool & AI Citation Tracker: {b}/answer-engine-optimization
- Fail-Open AdSense IVT Shield & Website Bot Detection: {b}/adguard
- Plausible, Umami & GA4 Technical Benchmark: {b}/vs/plausible
- Google Analytics 4 (GA4) Alternative Comparison: {b}/vs/ga4
- Umami Analytics Comparison: {b}/vs/umami
- Fathom Analytics Comparison: {b}/vs/fathom
- PostHog Lean Web Analytics Comparison: {b}/vs/posthog
- Cloudflare Web Analytics Comparison: {b}/vs/cloudflare-web-analytics
- PVUV.ai Alternative Comparison: {b}/vs/pvuv-ai
- Profound Alternative Comparison: {b}/vs/profound
- Interactive Integration Docs & 36 MCP Tool Spec: {b}/docs
- Live Verified Public Observatory Board (LokaDrop Sample): {b}/live/lokadrop
- Concise AI Endpoint Directory: {b}/llms.txt
- Machine-Readable Pricing Specification: {b}/pricing.md
- Official MCP Server Card: {b}/.well-known/mcp/server-card.json
- Official Press Kit & Verified Screenshots: {b}/press
- REST API Markdown Specification: {b}/docs/api.md
- AI Agent & MCP Onboarding Guide: {b}/docs/ai-integration.md
- Official Agent Skill (SKILL.md): {b}/docs/prismuv-skill.md
- OpenAPI Schema: {b}/openapi.json
- Privacy Policy: {b}/privacy
- Terms of Service: {b}/terms

## 1b. Official UI Screenshots (1280x720)
- {b}/press/prismuv-landing.png
- {b}/press/prismuv-geo-audit.png
- {b}/press/prismuv-llms-generator.png
- {b}/press/prismuv-robots-checker.png
- {b}/press/prismuv-schema-checker.png
- {b}/press/prismuv-mcp.png
- {b}/press/prismuv-revenue-attribution.png

## 2. Verifiable Technical Specs & Measurement Boundaries
- Single-Line SDK Bundle (`/s/{{site_id}}/prismuv.js`): 3.9 KB gzip (~8.2 KB raw), cookieless by default, SPA router listeners, Core Web Vitals (LCP/INP/CLS), and release-tagged JS error capture (`data-release`).
- 3-Layer Invalid Traffic (IVT) & Bot Separation: Separates Clean Human UV, Verified AI/Search Crawlers (`OAI-SearchBot`, `GPTBot`, `ChatGPT-User`, `ClaudeBot`, `PerplexityBot`, `Googlebot`), Suspect Traffic, and Confirmed Bots using client globals (`webdriver`, canvas anomalies), interaction heuristics, and datacenter ASN scoring.
- Fail-Open AdGuard SLA: `/t/v` executes within a 300ms strict timeout before AdSense units initialize. Modes: `shadow` (observe without blocking), `loose`, `balanced`, `strict`, plus historical counterfactual simulation. Timeouts fail open so legitimate human ad impressions are never dropped. Advisory boundary: publishers remain responsible for third-party ad network policy compliance.
- Zero Plaintext IP Storage & Per-Site Edge Isolation: Raw IPs are hashed immediately into daily rotating salted SHA-256 `ip_hash` and `/24` digests before PostgreSQL 17 storage. Server-side edge AI crawler forwarding (`/t/edge`) authenticates against each site's isolated `pve_*` `PRISMUV_EDGE_SECRET` (visible and rotatable in **Site -> Install & Export -> Site Credentials**, with backward compatibility for self-hosted `EDGE_INGEST_SECRET`), verifies official operator IP ranges / ASNs (`OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`, `Googlebot`, plus `ProfoundBot` classification) to isolate spoofed `Fake <Bot>` scrapers cleanly, and pairs with the collision-safe `window.prismuv` SDK.
- GEO & AI Search Visibility Suite:
  - Public unauthenticated single-URL GEO & `llms.txt` readiness checker (`POST {b}/v1/public/geo-audit`, rate-limited, SSRF-protected; evaluates robots.txt, `/llms.txt` <= 8 KB Markdown budget, `/llms-full.txt`, `/press`, standalone JSON-LD vs array wrapping, SSR depth, edge `Cache-Control`, and returns starter `llms_txt_draft`).
  - Public unauthenticated JSON-LD schema & array-wrapping validator (`POST {b}/v1/public/schema-check`, inspects `@context`, `FAQPage`, `SoftwareApplication.offers`, and `ImageObject.acquireLicensePage`, powers `{b}/schema-checker`).
  - Public `/llms.txt` & `/llms-full.txt` generator (`POST {b}/v1/public/llms-txt-generate`) and 12-bot AI crawler `robots.txt` checker (`POST {b}/v1/public/robots-check`).
  - Live HTML + `robots.txt` + Schema + SSR Word Count 100-point audit (`POST /v1/sites/{{site_id}}/geo/audit`).
  - Batch `/sitemap.xml` GEO audit covering up to 50 pages per run (`POST /v1/sites/{{site_id}}/geo/audit-sitemap`).
  - Google AI Overview (`DataForSEO load_async_ai_overview`) and ChatGPT Web Search (`gpt-4o-mini` web search) prompt monitoring with 24h same-prompt+same-engine dedupe caching (bypassable via `force_refresh: true`).
  - Growth Copilot (`POST /v1/sites/{{site_id}}/copilot/generate`) + deployable `llms.txt`, `llms-full.txt`, `FAQPage` JSON-LD, and `SoftwareApplication` JSON-LD asset generator.
- Verified Payment Revenue & RPV Attribution: Creem and Stripe HMAC-signed webhook receivers (`/t/pay/{{site_id}}/creem|stripe`) match visitor attribution (`window.prismuv?.vid?.()` -> `metadata.prism_vid`), automatically deduct refunds, and calculate net USD Revenue Per Visitor (RPV) per referral source and AI engine.

## 3. Pricing & Monthly AI Citation Quotas (Zero Per-Event Fees Self-Hosted)
- Self-Hosted Core ($0): Unlimited sites and events on your own PostgreSQL 17 + Docker infrastructure.
- Cloud Free ($0): 3 sites, 100,000 events/month, 20 tracked keywords/site, 5 Google AI Overview checks/month, 30-day retention, 2 webhooks. (ChatGPT Web Search locked on Free tier.)
- Fleet Pro Studio ($19/month via Creem/Alipay or Stripe): 25 sites, 2,000,000 events/month, 200 keywords/site, 150 Google AI Overview + 30 ChatGPT Web checks/month, 90-day retention, 20 webhooks.
- AutoSite Network ($79/month): 200 sites, 20,000,000 events/month, 2,000 keywords/site, 800 Google AI Overview + 150 ChatGPT Web checks/month, 365-day retention, 100 webhooks, AutoSite Hub sync.

## 4. Same-Criteria Comparison vs. Plausible, Umami & GA4 ({b}/vs/plausible)
- When Plausible or Umami suffices: If you only need simple privacy-first pageviews without ad monetization defense, AI crawler edge telemetry, SERP/AI citation monitoring, or payment-webhook RPV.
- When PrismUV fits better: Content sites running Google AdSense, indie SaaS/AI web apps monetizing via Creem or Stripe, or SEO/GEO teams tracking `OAI-SearchBot`/`ClaudeBot` indexing, Google AI Overview citations, and release-linked JS errors in one stack.
- Honest Tradeoff vs. GA4: GA4 integrates natively with Google Ads ROAS bidding; PrismUV focuses on clean human funnels, IVT AdGuard protection, payment-verified RPV, GEO citability, and AI agent automation via MCP.

## 5. Complete MCP Tool Inventory (36 Tools via `prismuv-mcp`)
`list_sites`, `create_site`, `get_fleet_overview`, `get_fleet_geo`, `get_site_overview`, `get_realtime`, `get_geo_map`, `get_timeseries`, `get_pages_funnel`, `get_breakdown`, `list_funnels`, `get_funnel_report`, `get_traffic_quality`, `get_ai_crawlers`, `get_js_errors`, `get_adguard_simulation`, `get_session_timeline`, `run_self_test`, `run_geo_audit`, `get_geo_audits`, `run_sitemap_geo_audit`, `run_ai_citation_check`, `get_ai_visibility_report`, `list_keywords`, `add_keywords`, `check_keywords`, `pull_ranked_keywords`, `enrich_keywords_serp`, `get_gsc_queries`, `generate_growth_plan`, `list_growth_tasks`, `update_growth_task`, `generate_geo_assets`, `get_revenue_summary`, `get_keyword_history`, `get_geo_trend`.
"""
        return PlainTextResponse(
            content,
            media_type="text/markdown; charset=utf-8",
            headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"},
        )

    @_get_and_head("/docs/api.md", response_class=PlainTextResponse)
    def docs_api_md(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/docs/api.md")
        b = _base()
        content = f"""# PrismUV REST API & SDK Reference

Base URL: `{b}`

## Authentication
Pass a scoped token from **Settings -> API Tokens**:
```bash
curl -H "Authorization: Bearer prism_live_..." "{b}/v1/fleet/overview?period=7d"
```

## Public Unauthenticated & Ingest Endpoints
- `POST {b}/v1/public/geo-audit` — Rate-limited (10 req / 10m per IP), SSRF-protected single-URL live GEO audit + `llms.txt` budget, `llms-full.txt`, `/press`, standalone JSON-LD, edge cache, and starter generator (powers `{b}/geo-audit`).
- `GET {b}/v1/public/geo-badge.svg?url=...` — Live verifiable SVG readiness badge for websites and GitHub READMEs.
- `POST {b}/v1/public/llms-txt-generate` — Crawl any public domain `/sitemap.xml` (up to 20 pages) to generate standard `llms.txt` and `llms-full.txt` files.
- `POST {b}/v1/public/robots-check` — Evaluate `/robots.txt` rules across 12 AI Search and AI Training crawlers (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`, `CCBot`, `Bytespider`).
- `POST {b}/v1/public/schema-check` — Inspect JSON-LD `<script type="application/ld+json">` blocks for top-level JSON array wrapping, missing `@context`, `FAQPage` counts, `SoftwareApplication.offers`, and `ImageObject.acquireLicensePage` (powers `{b}/schema-checker`).
- `POST {b}/v1/public/og-check` — Fetch any public URL and inspect `og:title`, `og:description`, `og:image`, canonical URL, and `twitter:card` metadata with diagnostic scoring (powers `{b}/og-preview`).
- `GET {b}/s/{{site_id}}/prismuv.js` — Canonical zero-config 1-line site-specific JS bundle (auto-configures `site_id`, `/t` endpoint, AdGuard mode, and AdSense client). Legacy `/p/{{site_id}}.js` and `/prismuv.js?site={{site_id}}` remain supported.
- `GET {b}/prismuv.js` (alias `/f.js`) — Generic SDK bundle (<4KB gzip) configured via `?site=YOUR_SITE_ID` or `data-*` attributes.
- `POST {b}/t/in` — Collect `pageview`, `page_leave`, `file_download`, `outbound_click`, or custom events (`window.prismuv('event', name, props)`). Client visitor ID available via `window.prismuv?.vid?.()` for Creem/Stripe checkout `metadata.prism_vid` revenue attribution.
- `POST {b}/t/v` — Sub-50ms Fail-Open AdGuard check returning `{{ verdict, score, allow_ads, mode, shadow }}`.
- `POST {b}/t/err` — Deduplicated frontend JS exception ingest tagged by `release`.
- `POST {b}/t/edge` — Edge AI/Search crawler ingestion (`X-Prism-Edge-Secret` verified against per-site `edge_secret` from **Install & Export -> Site Credentials**, or self-hosted `EDGE_INGEST_SECRET`).
- `POST {b}/t/pay/{{site_id}}/creem|stripe` — Signed payment webhook receiver deducting refunds and computing USD Revenue Per Visitor (RPV).

## Authenticated Analytics Endpoints (`/v1/*`)
- `GET /v1/fleet/overview?period=24h|7d|30d|90d`
- `GET /v1/fleet/geo?period=7d`
- `GET /v1/sites` | `POST /v1/sites` | `POST /v1/sites/{{site_id}}/edge-secret/rotate` (generate/rotate per-site `PRISMUV_EDGE_SECRET`)
- `GET /v1/sites/{{site_id}}/realtime` — Active 30m pulse, minute buckets & live stream
- `GET /v1/sites/{{site_id}}/overview?period=7d`
- `GET /v1/sites/{{site_id}}/geo?period=7d`
- `GET /v1/sites/{{site_id}}/timeseries?period=7d&interval=hour|day`
- `GET /v1/sites/{{site_id}}/pages?period=7d`
- `GET /v1/sites/{{site_id}}/breakdown?period=7d&dim=channel|source|country|device|browser|os|utm_source|utm_medium|utm_campaign|entry_page|exit_page|ai_ref|goal|outbound|downloads`
- `GET /v1/sites/{{site_id}}/funnels` | `POST /v1/sites/{{site_id}}/funnels` | `GET /v1/sites/{{site_id}}/funnels/{{funnel_id}}/report?period=7d`
- `GET /v1/sites/{{site_id}}/goals` | `POST /v1/sites/{{site_id}}/goals`
- `GET /v1/sites/{{site_id}}/quality?period=7d`
- `GET /v1/sites/{{site_id}}/sessions/{{session_id}}`
- `GET /v1/sites/{{site_id}}/adguard/simulate?period=7d`
- `GET /v1/sites/{{site_id}}/crawlers?period=7d`
- `GET /v1/sites/{{site_id}}/geo/audits` | `POST /v1/sites/{{site_id}}/geo/audit` | `GET /v1/sites/{{site_id}}/geo/trend?days=90` | `POST /v1/sites/{{site_id}}/geo/audit-sitemap` — GEO citability score, trend & site-wide sitemap batch audit
- `GET /v1/sites/{{site_id}}/ai-visibility/summary?days=30` | `POST /v1/sites/{{site_id}}/ai-visibility/prompts` | `POST /v1/sites/{{site_id}}/ai-visibility/auto-seed` | `POST /v1/sites/{{site_id}}/ai-visibility/check` — Google AI Overview (`DataForSEO load_async_ai_overview`) & ChatGPT Web Search citation tracker (24h smart dedupe cache, optional `force_refresh: true`, tiered monthly AI quotas)
- `GET /v1/sites/{{site_id}}/keywords?period=30d` | `POST /v1/sites/{{site_id}}/keywords` | `GET /v1/sites/{{site_id}}/keywords/{{keyword_id}}/history?days=30` | `POST /v1/sites/{{site_id}}/keywords/check` | `POST /v1/sites/{{site_id}}/keywords/discover`
- `POST /v1/sites/{{site_id}}/keywords/pull-ranked` | `POST /v1/sites/{{site_id}}/keywords/enrich` — DataForSEO volume/CPC & Serper live Google rank
- `POST /v1/sites/{{site_id}}/indexnow/submit` — Push updated sitemap or explicit site URLs to Bing/Yandex IndexNow using per-site origin + `/indexnow-key.txt`
- `GET /v1/sites/{{site_id}}/revenue/summary?period=30d` | `GET/PUT/DELETE /v1/sites/{{site_id}}/revenue/connectors` — Creem/Stripe verified RPV revenue attribution
- `GET /v1/sites/{{site_id}}/errors?period=7d`
- `GET /v1/sites/{{site_id}}/export.csv?period=7d&kind=pages|sources|crawlers|errors`
- `POST /v1/sites/{{site_id}}/self-test` — 6-point pipeline verification
- `POST /v1/sites/{{site_id}}/verify-install` — Live HTML tag & SDK bundle validator (detects Worker `fail_open` stubs)
- `GET /v1/sites/{{site_id}}/copilot/tasks` | `POST /v1/sites/{{site_id}}/copilot/generate` | `PATCH /v1/sites/{{site_id}}/copilot/tasks/{{task_id}}` — Growth Copilot optimization backlog & Before/After impact tracking
- `POST /v1/sites/{{site_id}}/copilot/generate-assets` — Generate deployable `llms.txt`, `llms-full.txt`, `FAQPage` JSON-LD, and `SoftwareApplication` JSON-LD
- `GET /v1/billing/status` | `POST /v1/billing/checkout` | `POST /v1/billing/portal` (Creem & Stripe)
- `GET / POST / PATCH / DELETE /v1/webhooks`
"""
        return PlainTextResponse(content, media_type="text/markdown; charset=utf-8", headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"})

    @_get_and_head("/docs/ai-integration.md", response_class=PlainTextResponse)
    def docs_ai_md(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/docs/ai-integration.md")
        b = _base()
        content = f"""# PrismUV AI Tools & Agent Integration Guide

## 1. Install the PrismUV Agent Skill
Save [{b}/docs/prismuv-skill.md]({b}/docs/prismuv-skill.md) into `.agents/skills/prismuv-analytics/SKILL.md` (Codex / Antigravity) or `.claude/skills/prismuv-analytics/SKILL.md` (Claude Code).

```bash
mkdir -p .agents/skills/prismuv-analytics
curl -fsSL {b}/docs/prismuv-skill.md -o .agents/skills/prismuv-analytics/SKILL.md
```

## 2. Connect PrismUV MCP Server (`prismuv-mcp`)
Works natively with Claude Code, Cursor, Windsurf, and OpenAI Codex CLI:

```json
{{
  "mcpServers": {{
    "prismuv": {{
      "command": "npx",
      "args": ["-y", "prismuv-mcp"],
      "env": {{
        "PRISMUV_API_URL": "{b}",
        "PRISMUV_TOKEN": "prism_live_YOUR_TOKEN"
      }}
    }}
  }}
}}
```

## 3. Available MCP Tools (36 Tools)
- `list_sites`, `create_site`, `get_fleet_overview`, `get_fleet_geo`, `get_site_overview`, `get_realtime`, `get_geo_map`, `get_timeseries`, `get_pages_funnel`, `get_breakdown`, `list_funnels`, `get_funnel_report`, `get_traffic_quality`, `get_ai_crawlers`, `get_js_errors`, `get_adguard_simulation`, `get_session_timeline`, `run_self_test`, `run_geo_audit`, `get_geo_audits`, `run_sitemap_geo_audit`, `run_ai_citation_check`, `get_ai_visibility_report`, `list_keywords`, `add_keywords`, `check_keywords`, `pull_ranked_keywords`, `enrich_keywords_serp`, `get_gsc_queries`, `generate_growth_plan`, `list_growth_tasks`, `update_growth_task`, `generate_geo_assets`, `get_revenue_summary`, `get_keyword_history`, `get_geo_trend`.

## 4. One-Shot AI Coding Prompt
Paste this prompt into Cursor / Claude Code / Codex:
> "Read {b}/docs/prismuv-skill.md and add `<script defer src=\"{b}/s/YOUR_SITE_ID/prismuv.js\"></script>` to our root layout, emit `window.prismuv?.('event', 'tool_run_success')` on core actions, keep AdGuard Fail-Open, and verify build."
"""
        return PlainTextResponse(content, media_type="text/markdown; charset=utf-8", headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"})

    @_get_and_head("/docs/prismuv-skill.md", response_class=PlainTextResponse)
    def docs_skill_md(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/docs/prismuv-skill.md")
        skill_file = settings.prismuv_skill_path
        headers = {"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"}
        if skill_file.exists():
            return PlainTextResponse(skill_file.read_text(encoding="utf-8"), media_type="text/markdown; charset=utf-8", headers=headers)
        return PlainTextResponse("# PrismUV Skill\nInstall SDK snippet in <head>.", media_type="text/markdown; charset=utf-8", headers=headers)

    @_get_and_head("/indexnow-key.txt", response_class=PlainTextResponse)
    def indexnow_key_txt() -> PlainTextResponse:
        key = settings.indexnow_key.strip()
        if not key:
            raise HTTPException(status_code=404, detail="IndexNow key not configured")
        return PlainTextResponse(key, media_type="text/plain; charset=utf-8", headers={"Cache-Control": "public, max-age=86400"})

    @_get_and_head("/.well-known/mcp.json")
    def mcp_well_known(request: Request) -> JSONResponse:
        _log_self_crawler(request, "/.well-known/mcp.json")
        return JSONResponse(
            _mcp_server_card(_base()),
            headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"},
        )

    @_get_and_head("/.well-known/mcp/server-card.json")
    def mcp_server_card(request: Request) -> JSONResponse:
        _log_self_crawler(request, "/.well-known/mcp/server-card.json")
        return JSONResponse(
            _mcp_server_card(_base()),
            headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"},
        )

    @_get_and_head("/pricing.md", response_class=PlainTextResponse)
    def pricing_md(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/pricing.md")
        b = _base()
        content = f"""# PrismUV Pricing & AI Quota Tiers

> Machine-readable pricing reference for {b}/. Checked: 2026-12-09.
> Single-owner workspaces include up to tier site quotas, shared event pools, and scoped API/MCP tokens with zero per-seat charges.

## Plans

- **Self-Hosted Core — $0**: MIT open-source Docker + PostgreSQL 17 deployment (`https://github.com/derek518/prismuv`). Unlimited sites, unlimited events, full raw data ownership, scoped REST/MCP tokens.
- **Managed Cloud Free — $0/month**: 3 sites, 100,000 events/month, 20 tracked keywords/site, 5 Google AI Overview checks/month, 30-day retention, 2 webhooks. (ChatGPT Web Search locked on Free.)
- **Fleet Pro Studio — $19/month**: 25 sites, 2,000,000 events/month, 200 tracked keywords/site, 150 Google AI Overview + 30 ChatGPT Web Search checks/month, 90-day retention, 20 webhooks.
- **AutoSite Network — $79/month**: 200 sites, 20,000,000 events/month, 2,000 tracked keywords/site, 800 Google AI Overview + 150 ChatGPT Web Search checks/month, 365-day retention, 100 webhooks, AutoSite Hub sync.

## Free Public Tools (No Login Required)
- [Live GEO Audit & llms.txt Checker]({b}/geo-audit)
- [Full-Site llms.txt Generator]({b}/llms-txt-generator)
- [AI Crawler robots.txt Checker]({b}/robots-txt-ai-checker)
- [JSON-LD Schema Checker]({b}/schema-checker)
- [36-Tool MCP Explorer & Config Builder]({b}/mcp)
- [Creem & Stripe Net RPV Calculator]({b}/revenue-attribution)

## Billing & Checkout
- Supports Creem (including Alipay) and Stripe signed webhooks with automatic refund netting.
- Machine specs: [{b}/llms.txt]({b}/llms.txt) | [{b}/.well-known/mcp/server-card.json]({b}/.well-known/mcp/server-card.json) | [{b}/openapi.json]({b}/openapi.json)
"""
        return PlainTextResponse(
            content,
            media_type="text/markdown; charset=utf-8",
            headers={"Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"},
        )

    return router
