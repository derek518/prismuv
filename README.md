# PrismUV — Optical Web Analytics, Fail-Open IVT Shield & AI Search GEO Radar

[![npm prismuv-mcp](https://img.shields.io/npm/v/prismuv-mcp?label=prismuv-mcp&color=10b981)](https://www.npmjs.com/package/prismuv-mcp)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Live Observatory Demo](https://img.shields.io/badge/Live%20Demo-prismuv.com%2Fdemo-10b981)](https://prismuv.com/demo)
[![GEO Score](https://prismuv.com/v1/public/geo-badge.svg?url=https%3A%2F%2Fprismuv.com%2F)](https://prismuv.com/geo-audit)
[![PrismUV MCP server on Glama](https://glama.ai/mcp/servers/derek518/prismuv/badges/score.svg)](https://glama.ai/mcp/servers/derek518/prismuv)

Privacy-first, self-hosted & cloud web analytics engineered around **optical traffic separation**: splitting every incoming request stream into **Clean Humans**, **Verified AI Search Crawlers**, **Suspect Proxies**, and **Confirmed Bots / Spoofed Crawlers** inside a **~4.3 KB gzip** cookieless script (`/s/{site_id}/prismuv.js`).

![PrismUV Darkroom Console Overview](web/public/press/prismuv-landing.png)

> **[Explore Zero-Login 5-Tab Demo Observatory →](https://prismuv.com/demo)** · **[Free 3-Sec AdSense IVT & Mediapartners Checker →](https://prismuv.com/adsense-ivt-checker)** · **[2026 Empirical AI & IVT Benchmark →](https://prismuv.com/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark)**

---

## Why Optical Separation Matters (Our 2026 Empirical Benchmark)

Across a rolling 30-day sample of **5,273 JS pageviews** and **14,679 top edge bot hits** across 8 independent web properties:
- **Only 18.8% (993 / 5,273)** of JS executions were **Clean Humans** (`74.2%` bots + `6.7%` suspect proxies; `39.4%` exposed `navigator.webdriver=true`; `37.0%` came from datacenter ASNs).
- **29.4% of claimed `OAI-SearchBot` hits** (`825 / 2,802`) and **15.9% of claimed `Claude-SearchBot` hits** failed official operator CIDR/ASN verification.
- **190.4 : 1 overall AI crawl-to-referral ratio** (`35.5 : 1` for OpenAI retrieval fetches `OAI-SearchBot` + `ChatGPT-User` to `chatgpt.com` referrals).

```mermaid
flowchart LR
    R[Incoming Site Traffic] --> PRISM{PrismUV Optical Engine}
    PRISM -->|Clean Human Signals| H[Verified Clean UV · Creem/Stripe Net RPV · Conversion Pixels]
    PRISM -->|Verified CIDR/ASN Edge Hit| AI[AI Search Radar · OAI-SearchBot · ClaudeBot · Mediapartners-Google]
    PRISM -->|Cloud Proxy / Unverified| S[Suspect Buffer · Isolated from Funnels & Ads in Balanced/Strict]
    PRISM -->|WebDriver / Datacenter ASN / Spoof UA| B[Confirmed Bot / Fake Bot · Blocked Before AdSense / fbq / gtag via 300ms Fail-Open]
```

---

## Official Plugins, First-Party Proxies & Free Tools

| Surface / Asset | What It Solves | Direct Link / Download |
|---|---|---|
| **Live 5-Tab Observatory Demo** | Explore Human/Bot split, Copilot Fixes, GSC/AI Radar, Revenue & AdGuard Simulator with zero signup | https://prismuv.com/demo |
| **Free AdSense IVT & `ads.txt` Checker** | Checks `/ads.txt` TAG ID, `ca-pub` match, `/robots.txt`, and live `Mediapartners-Google` Cloudflare blocks | https://prismuv.com/adsense-ivt-checker |
| **Official WordPress Plugin** | Fixes Cloudflare shared-IP AdSense bans & `ip-api` 503 crashes; exempts verified `Mediapartners-Google` | [`prismuv-analytics-adguard.zip`](https://prismuv.com/downloads/prismuv-analytics-adguard.zip) ([Guide](https://prismuv.com/integrations/wordpress)) |
| **Chrome GEO & AI Bot Extension** | 1-click Manifest V3 audit of active tab DOM SSR words, JSON-LD, `/llms.txt` & `robots.txt` | [`prismuv-chrome-geo-checker.zip`](https://prismuv.com/downloads/prismuv-chrome-geo-checker.zip) ([Guide](https://prismuv.com/integrations/chrome-extension)) |
| **Cloudflare Worker `/_t/*` Proxy** | Stops 15–30% ad-blocker drops & streams non-JS AI crawlers via `ctx.waitUntil()` | [`prismuv-cf-worker-proxy.zip`](https://prismuv.com/downloads/prismuv-cf-worker-proxy.zip) ([Guide](https://prismuv.com/integrations/cloudflare-workers)) |
| **Vercel `/_t/*` Proxy & `guardPixel()`** | First-party `vercel.json` rewrites + Edge Middleware bot beacon + Meta/Google Ads pixel gate | [`prismuv-vercel-proxy.zip`](https://prismuv.com/downloads/prismuv-vercel-proxy.zip) ([Guide](https://prismuv.com/integrations/vercel)) |
| **Live GEO Audit & Badges** | 100-point AI citation readiness check + public `/live/{slug}` Verified Certificate (`3×` free quota) | https://prismuv.com/geo-audit |
| **2026 Empirical Benchmark** | Full anonymized dataset methodology, tables & verification queries | https://prismuv.com/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark |

![PrismUV Live GEO Audit & Comparison Workbench](web/public/press/prismuv-geo-audit.png)

---

## Core Engineering Capabilities

- **~4.3 KB Gzip Single-Line Script (`/s/{site_id}/prismuv.js`)**: Cookieless by default, SPA navigation tracking, P75 Core Web Vitals (`LCP` / `INP` / `CLS`), and commit-tagged JS error monitoring (`data-release`).
- **300ms Fail-Open Pre-Bid AdGuard + `window.prismuv.guardPixel()`**: Separates automated headless scrapers (`webdriver`, honeypots, datacenter ASNs) before AdSense loads (`/t/v`) **or** wraps paid conversion pixels (`fbq` / `gtag`) via `window.prismuv.guardPixel(fn)`. Explicitly allows CIDR-verified `Mediapartners-Google` and `AdsBot-Google`.
- **AdSense IVT Compliance & Evidence Pack**: Export 30-day non-human ASNs, anonymized `/24` hash burst clusters, hourly anomaly peaks, targeted URLs, and `Mediapartners-Google` preservation logs via `GET /v1/sites/{site_id}/ivt-evidence?format=md|csv|json`.
- **Verified AI Crawler IP Check & GEO Radar**: Edge telemetry (`/t/edge`) catches imposter bots (`Fake OAI-SearchBot`, `Fake Claude-SearchBot`) alongside live 100-pt GEO checks, Sitemap batch audits, Google Search Console syncing, Google AIO / ChatGPT citation tracking, and 1-click IndexNow.
- **Verified Creem & Stripe Net RPV**: Signed server webhooks subtract refunds cleanly to track real USD Revenue Per Visitor across Google Search & `chatgpt.com` referrals.
- **Zero Plaintext IPs**: Daily rotating SHA-256 `ip_hash` and `/24` hashes; per-site `pve_*` secrets isolate every workspace.

---

## 1-Line Install & `guardPixel()` Gate

Paste inside `<head>` (or load via first-party `/_t/f.js`):
```html
<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js" data-adguard="balanced"></script>
```

Gate paid ad pixels cleanly with strict 300ms Fail-Open protection:
```html
<script>
  window.prismuv = window.prismuv || function () { (window.prismuv.q = window.prismuv.q || []).push(arguments); };
  window.prismuv('guardPixel', function () {
    if (typeof window.gtag === 'function') window.gtag('event', 'conversion', { send_to: 'AW-XXXXXXXXX/YYYYYY' });
    if (typeof window.fbq === 'function') window.fbq('track', 'Purchase', { value: 19, currency: 'USD' });
  });
</script>
```

---

## AI Coding Agents & Official MCP Server (`io.github.derek518/prismuv`)

Published on **npm (`prismuv-mcp@2.1.2`)**, **Official MCP Registry**, and **Glama** with **36 analytics, GEO audit & Growth Copilot tools** ([full setup & live Inspector](https://prismuv.com/mcp)):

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

---

## Quick Start (Self-Hosted Docker Compose · MIT)

1. Copy `.env.example` to `.env` and fill strong secrets:
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL 17, FastAPI (`prismuv-api`), Next.js 15 (`web`), and Nginx (`gateway`) in one command:
   ```bash
   docker compose up -d --build
   ```
3. Open `http://127.0.0.1:18200` (or route via Cloudflare Zero Trust Tunnel `CLOUDFLARED_TUNNEL_TOKEN`).

---

## Repository Map

- `backend/` — FastAPI observability API, IVT scoring & evidence exporter, GEO/sitemap auditor, AI citation workers, Growth Copilot & PostgreSQL 17 repository
- `web/` — Next.js 15 darkroom console, public tools (`/demo`, `/adsense-ivt-checker`, `/geo-audit`), benchmark guides & comparison pages
- `sdk/` — ~4.3 KB gzip browser SDK (`prismuv.js`) & `guardPixel()` fail-open ad-pixel gate
- `integrations/` — Official WordPress plugin (`prismuv-analytics-adguard`), Cloudflare Worker `/_t` starter & Vercel `/_t` proxy starter
- `extensions/` — Manifest V3 Chrome Live GEO & AI Bot Checker extension
- `mcp/` — Published [`prismuv-mcp`](https://www.npmjs.com/package/prismuv-mcp) npm package & Registry metadata (`server.json`)
- `gateway/`, `db/`, `skill/` — Nginx reverse proxy, PostgreSQL 17 partitioned schema & agent skill docs

## License

MIT License — see [LICENSE](LICENSE).
