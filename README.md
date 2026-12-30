# PrismUV

Self-hosted and cloud web analytics built around optical traffic separation. PrismUV splits every incoming request into Clean Humans, Verified AI Search Crawlers, Suspect Proxies, and Confirmed Bots inside a ~4.3 KB gzip cookieless script (`/s/{site_id}/prismuv.js`).

[![npm prismuv-mcp](https://img.shields.io/npm/v/prismuv-mcp?label=prismuv-mcp&color=10b981)](https://www.npmjs.com/package/prismuv-mcp)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-prismuv.com%2Fdemo-10b981)](https://prismuv.com/demo)
[![GEO Score](https://prismuv.com/v1/public/geo-badge.svg?url=https%3A%2F%2Fprismuv.com%2F)](https://prismuv.com/geo-audit)
[![PrismUV MCP on Glama](https://glama.ai/mcp/servers/derek518/prismuv/badges/score.svg)](https://glama.ai/mcp/servers/derek518/prismuv)

![PrismUV Darkroom Console Overview](web/public/press/prismuv-landing.png)

Live links: [Zero-login demo](https://prismuv.com/demo), [Free shareable GEO audit](https://prismuv.com/geo-audit), [AdSense IVT checker](https://prismuv.com/adsense-ivt-checker), and [2026 empirical benchmark](https://prismuv.com/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark).

## Why numeric ASN blocklists miss proxy traffic

In production traffic across our web properties, numeric ASN blocklists kept classifying hosting and proxy sub-organizations as residential visitors. Sub-organizations announce IP space inside shared consumer ISP and transit ASNs:

- `Chiron Software` and `IPNetZone` inside `AS22773` (Cox)
- `truview LLC` inside `AS6079` (RCN)
- `Web2Objects` and `EGIHosting` inside `AS3257` (GTT)

In `backend/src/prismuv_api/scoring.py`, `classify_asn_type(asn, asn_org)` evaluates 52 hosting and proxy organization patterns before 19 pure datacenter ASNs. Shared ISP and transit ASNs stay out of `_DATACENTER_ASNS`, so residential users on those networks remain `residential`.

The scoring engine applies two rules:

1. A `datacenter` classification adds `FLAG_DATACENTER_ASN` (`+35`), routing non-interactive proxy traffic to `suspect` (`>=30`) and headerless non-interactive stacks (`+35 +20 +15 = 70`) or headless clients (`100`) to `bot`.
2. Interactive human sessions behind consumer VPNs or Cloudflare WARP receive a fail-open exemption when `had_interaction` is true and no other anomaly flag fired, lowering the score from `35` to `25` (`clean`).

Querying live production events on 2026-12-30 with the expanded organization matcher caught 39 of 294 (13.3%) previously clean unique visitors over the last 14 days (including `cloudflare`, `hostroyale`, `truview`, `chiron software`, `ipnetzone`, `web2objects`, `egihosting`, `hostpapa`, `google switzerland`, `atlas networks`, `cisco systems`, and `g-core`), and 75 of 1,079 (7.0%) over the rolling 30-day window excluding `cloudflare`.

Across an earlier rolling 30-day sample of 5,273 JS pageviews and 14,679 edge bot hits across 8 independent web properties:

- Only 18.8% (993 / 5,273) of JS executions were clean humans.
- 29.4% of claimed `OAI-SearchBot` hits (825 / 2,802) and 15.9% of claimed `Claude-SearchBot` hits failed operator CIDR and ASN checks.
- Overall AI crawl-to-referral ratio was 190.4 to 1 (35.5 to 1 for OpenAI retrieval fetches to `chatgpt.com` referrals).

```mermaid
flowchart LR
    R[Incoming Traffic] --> P{PrismUV Optical Engine}
    P -->|Clean signals| H[Clean Human UV and RPV]
    P -->|Verified CIDR and ASN| AI[AI Search Radar]
    P -->|Proxy or unverified| S[Suspect Buffer]
    P -->|WebDriver or spoof UA| B[Confirmed Bot Blocked Before Pixels]
```

## Quick start (Docker Compose, MIT)

```bash
cp .env.example .env
docker compose up -d --build
```

Open `http://127.0.0.1:18200`. Compose starts PostgreSQL 17, FastAPI (`prismuv-api`), Next.js 15 (`web`), and Nginx (`gateway`). Pass `CLOUDFLARED_TUNNEL_TOKEN` with `--profile tunnel` for Cloudflare Zero Trust routing.

## Shareable GEO audit permalinks

Run a zero-signup single-URL audit at [prismuv.com/geo-audit](https://prismuv.com/geo-audit). Each audit persists a sanitized read-only snapshot for 30 days at `/geo-audit/r/<token>` with dynamic OpenGraph cards, robots rules, `/llms.txt` checks, JSON-LD inspection, SSR word counts, and a starter `llms.txt` draft. No `site_id`, `user_id`, IP address, or private telemetry enters the snapshot.

![PrismUV Live GEO Audit Workbench](web/public/press/prismuv-geo-audit.png)

## Plugins, proxies, and free tools

| Asset | Purpose | Link |
|---|---|---|
| Live 5-tab demo | Inspect human/bot separation, AI radar, revenue, and AdGuard with zero signup | https://prismuv.com/demo |
| Shareable GEO audit | 100-point AI readiness audit with 30-day `/geo-audit/r/<token>` permalink | https://prismuv.com/geo-audit |
| AdSense IVT checker | Checks `/ads.txt`, `ca-pub` match, `/robots.txt`, and `Mediapartners-Google` blocks | https://prismuv.com/adsense-ivt-checker |
| WordPress plugin | Fixes shared-IP blocks and exempts verified `Mediapartners-Google` | [`prismuv-analytics-adguard.zip`](https://prismuv.com/downloads/prismuv-analytics-adguard.zip) ([Guide](https://prismuv.com/integrations/wordpress)) |
| Chrome extension | Manifest V3 check for active tab SSR words, JSON-LD, `/llms.txt`, and `robots.txt` | [`prismuv-chrome-geo-checker.zip`](https://prismuv.com/downloads/prismuv-chrome-geo-checker.zip) ([Guide](https://prismuv.com/integrations/chrome-extension)) |
| Cloudflare Worker proxy | First-party `/_t/*` proxy and non-JS AI crawler logging via `ctx.waitUntil()` | [`prismuv-cf-worker-proxy.zip`](https://prismuv.com/downloads/prismuv-cf-worker-proxy.zip) ([Guide](https://prismuv.com/integrations/cloudflare-workers)) |
| Vercel proxy starter | First-party `vercel.json` rewrites, Edge Middleware beacon, and pixel guard | [`prismuv-vercel-proxy.zip`](https://prismuv.com/downloads/prismuv-vercel-proxy.zip) ([Guide](https://prismuv.com/integrations/vercel)) |
| Empirical benchmark | Full anonymized methodology, tables, and verification queries | https://prismuv.com/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark |

## Core capabilities

- ~4.3 KB gzip browser SDK (`/s/{site_id}/prismuv.js`) with cookieless tracking, SPA routes, P75 Core Web Vitals (`LCP`, `INP`, `CLS`), and release-tagged JS error logs (`data-release`).
- 300 ms fail-open AdGuard (`/t/v`) and `window.prismuv.guardPixel(fn)` for AdSense, `gtag`, and `fbq`, preserving CIDR-verified `Mediapartners-Google` and `AdsBot-Google`.
- 21 crawler verification rules (`verify_crawler_identity`) checking operator CIDRs, ASNs, and org substrings while failing open when edge metadata is absent.
- 30-day IVT evidence exports (`GET /v1/sites/{site_id}/ivt-evidence?format=md|csv|json`) with datacenter ASNs, anonymized `/24` burst clusters, and hourly peaks.
- Verified Creem and Stripe webhooks that subtract refunds to compute net USD revenue per visitor.
- Daily rotating SHA-256 IP and `/24` hashes with zero plaintext IP storage.

## 1-line install

```html
<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js" data-adguard="balanced"></script>
```

Gate conversion pixels with 300 ms fail-open protection:

```html
<script>
  window.prismuv = window.prismuv || function () { (window.prismuv.q = window.prismuv.q || []).push(arguments); };
  window.prismuv('guardPixel', function () {
    if (typeof window.gtag === 'function') window.gtag('event', 'conversion', { send_to: 'AW-XXXXXXXXX/YYYYYY' });
    if (typeof window.fbq === 'function') window.fbq('track', 'Purchase', { value: 19, currency: 'USD' });
  });
</script>
```

## MCP server (`prismuv-mcp@2.1.2`)

36 analytics, GEO audit, and Growth Copilot tools published on npm, the official MCP Registry, and Glama ([setup guide](https://prismuv.com/mcp)):

```json
{
  "mcpServers": {
    "prismuv": {
      "command": "npx",
      "args": ["-y", "prismuv-mcp"],
      "env": {
        "PRISMUV_API_URL": "https://prismuv.com",
        "PRISMUV_TOKEN": "prism_live_YOUR_TOKEN"
      }
    }
  }
}
```

## Repository map

- `backend/` FastAPI API, optical scoring, crawler verification, GEO auditor, and PostgreSQL 17 repository
- `web/` Next.js 15 console, public demo, shareable `/geo-audit/r/[id]` reports, and benchmark guides
- `sdk/` Browser SDK (`f.js` / `prismuv.js`) and `guardPixel()`
- `integrations/` WordPress plugin, Cloudflare Worker proxy, and Vercel proxy
- `extensions/` Manifest V3 Chrome extension
- `mcp/` Published `prismuv-mcp` package and Registry metadata
- `gateway/`, `db/`, `skill/` Nginx proxy, PostgreSQL 17 schema, and agent skill documentation

## License

MIT License. See [LICENSE](LICENSE).
