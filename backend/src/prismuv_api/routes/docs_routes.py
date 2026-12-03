from __future__ import annotations

from typing import Any
from fastapi import APIRouter, Request
from fastapi.responses import PlainTextResponse

from prismuv_api.config import Settings
from prismuv_api.scoring import classify_crawler, hash_ip_daily


def create_docs_router(settings: Settings, repo: Any = None) -> APIRouter:
    router = APIRouter(tags=["docs"])

    def _base() -> str:
        return settings.public_base_url.rstrip("/")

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

    @router.get("/llms.txt", response_class=PlainTextResponse)
    def llms_txt(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/llms.txt")
        b = _base()
        content = f"""# PrismUV

> Optical web analytics, 3-layer invalid-traffic (IVT) shield, Fail-Open AdGuard, AI edge crawler telemetry (GEO Radar), conversion funnels, and release-linked client JS crash sentry.

## Documentation & Machine-Readable Endpoints
- [Interactive User & Developer Docs]({b}/docs)
- [OpenAPI JSON Schema]({b}/openapi.json)
- [REST API & SDK Reference (Markdown)]({b}/docs/api.md)
- [AI Coding Tools & MCP Integration Guide (Markdown)]({b}/docs/ai-integration.md)
- [PrismUV Official Agent Skill (SKILL.md)]({b}/docs/prismuv-skill.md)

## Fastest 1-Line Drop-In Integration (`<head>`)
```html
<script defer src="{b}/s/YOUR_SITE_ID/prismuv.js"></script>
```
Zero manual `data-site`, `data-api`, or inline stub required: `/s/{{site_id}}/prismuv.js` (or legacy `/p/{{site_id}}.js`, or `/prismuv.js?site={{site_id}}`) pre-injects your live AdGuard & site config alongside the <4KB tracking + JS error + Web Vitals SDK.

## Optional First-Party Cloudflare Proxy (`/_t/*`) or Explicit Attributes
If running behind a custom `/_t/*` Worker proxy, pass `<script defer src="/_t/f.js" data-site="YOUR_SITE_ID" data-api="/_t"></script>`, set `"vars": {{ "PRISMUV_UPSTREAM": "{b}" }}` in `wrangler.jsonc`, and sync `PRISMUV_EDGE_SECRET` (`npx wrangler secret put PRISMUV_EDGE_SECRET`). Without `PRISMUV_UPSTREAM`, `/_t/f.js` serves a `fail_open` stub and drops telemetry.

## Authentication
All `/v1/*` endpoints accept `Authorization: Bearer prism_live_...` tokens created in Settings -> API Tokens or authenticated session cookies.
"""
        return PlainTextResponse(content, media_type="text/plain; charset=utf-8")

    @router.get("/docs/api.md", response_class=PlainTextResponse)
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

## Public Ingest Endpoints
- `GET {b}/s/{{site_id}}/prismuv.js` — Canonical zero-config 1-line site-specific JS bundle (auto-configures `site_id`, `/t` endpoint, AdGuard mode, and AdSense client). Legacy `/p/{{site_id}}.js` and `/prismuv.js?site={{site_id}}` remain supported.
- `GET {b}/prismuv.js` (alias `/f.js`) — Generic SDK bundle (<4KB gzip) configured via `?site=YOUR_SITE_ID` or `data-*` attributes.
- `POST {b}/t/in` — Collect `pageview`, `page_leave`, `file_download`, `outbound_click`, or custom events (`window.pvuv('event', name, props)`). Client visitor ID available via `window.pvuv?.vid?.()` for Creem/Stripe checkout `metadata.prism_vid` revenue attribution.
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
- `GET /v1/sites/{{site_id}}/gsc/start` | `GET /v1/sites/{{site_id}}/gsc/queries` | `POST /v1/sites/{{site_id}}/gsc/sync` — Google Search Console incoming queries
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
        return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")

    @router.get("/docs/ai-integration.md", response_class=PlainTextResponse)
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
      "command": "node",
      "args": ["/ABS/PATH/TO/prismuv/mcp/index.mjs"],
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
> "Read {b}/docs/prismuv-skill.md and add `<script defer src=\"{b}/s/YOUR_SITE_ID/prismuv.js\"></script>` to our root layout, emit `window.pvuv?.('event', 'tool_run_success')` on core actions, keep AdGuard Fail-Open, and verify build."
"""
        return PlainTextResponse(content, media_type="text/markdown; charset=utf-8")

    @router.get("/docs/prismuv-skill.md", response_class=PlainTextResponse)
    def docs_skill_md(request: Request) -> PlainTextResponse:
        _log_self_crawler(request, "/docs/prismuv-skill.md")
        skill_file = settings.prismuv_skill_path
        if skill_file.exists():
            return PlainTextResponse(skill_file.read_text(encoding="utf-8"), media_type="text/markdown; charset=utf-8")
        return PlainTextResponse("# PrismUV Skill\nInstall SDK snippet in <head>.", media_type="text/markdown; charset=utf-8")

    return router
