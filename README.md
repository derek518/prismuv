# PrismUV — Optical Web Analytics, IVT Shield & AI Search GEO Radar

Privacy-first, self-hosted & cloud web analytics built around optical traffic separation: isolating **Clean Humans**, **AI Search Crawlers** (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`), **Suspect Traffic**, and **Confirmed Bots** inside one **3.9 KB gzip** script (`/s/{site_id}/prismuv.js`).

## Live Public Product & Free Micro-Tools (No Login Required)

- **Homepage & Live Telemetry Demo**: https://prismuv.com/
- **Free Live GEO Audit & Embeddable Score Badge**: https://prismuv.com/geo-audit
- **Free Full-Site `llms.txt` & `llms-full.txt` Generator**: https://prismuv.com/llms-txt-generator
- **12-Bot AI Crawler `robots.txt` Checker & Builder**: https://prismuv.com/robots-txt-ai-checker
- **AI Visibility Tracker (Google AI Overview & ChatGPT)**: https://prismuv.com/ai-visibility
- **Fail-Open AdSense IVT Shield & Bot Calculator**: https://prismuv.com/adguard
- **Same-Criteria Comparisons**: [vs Plausible & Umami](https://prismuv.com/vs/plausible) · [vs Google Analytics 4 (GA4)](https://prismuv.com/vs/ga4)
- **Integration Docs, REST API & 36 MCP Tools**: https://prismuv.com/docs

## Core Architecture

- **1-Line Zero-Config SDK (`/s/{site_id}/prismuv.js`)**: 3.9 KB gzip (~8.2 KB raw), cookieless by default, SPA transitions, P75 Core Web Vitals (`LCP`/`INP`/`CLS`), and release-tagged JS error capture (`data-release`).
- **3-Layer Invalid Traffic (IVT) & 300ms Fail-Open AdGuard**: Scores runtime globals (`webdriver`), human interaction heuristics, and datacenter ASNs. Pre-bid AdSense verification (`/t/v`) completes or fails open cleanly within 300ms.
- **GEO & AI Search Visibility Suite**: Live 100-point GEO audit, 50-page `/sitemap.xml` batch scanner, Google AI Overview (`DataForSEO async`) + ChatGPT Web citation tracking (24h smart dedupe cache), Google Search Console query sync, and one-click IndexNow pushing (`POST /v1/sites/{site_id}/indexnow/submit`).
- **Verified Revenue & RPV Attribution**: Signed Creem (with China Alipay payout support) and Stripe server webhooks deduct refunds cleanly to calculate net USD Revenue Per Visitor (RPV) per referral source and AI engine.
- **Zero Plaintext IP Storage & Per-Site Edge Isolation**: IPs are immediately hashed with a daily rotating salt (`ip_hash` + `/24` digest). Each site issues an isolated `pve_*` `PRISMUV_EDGE_SECRET` for first-party `/t/edge` crawler forwarding.

## Quick Start (Self-Hosted Docker Compose)

1. Copy `.env.example` to `.env` and fill strong secrets:
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL 17, FastAPI (`prismuv-api`), Next.js 15 (`web`), and Nginx (`gateway`):
   ```bash
   docker compose up -d --build
   ```
3. Open `http://127.0.0.1:18200` (or point Cloudflare Zero Trust Tunnel `CLOUDFLARED_TUNNEL_TOKEN` to `http://gateway:80`).

## 1-Line Integration & `prismuv-mcp` Setup

Paste inside `<head>` or root layout:
```html
<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>
```

Attach the **36-tool MCP Server** (`mcp/index.mjs` — details in [mcp/README.md](mcp/README.md)):
```json
{
  "mcpServers": {
    "prismuv": {
      "command": "node",
      "args": ["/ABS/PATH/TO/prismuv/mcp/index.mjs"],
      "env": {
        "PRISMUV_API_URL": "https://prismuv.com",
        "PRISMUV_TOKEN": "prism_live_YOUR_TOKEN"
      }
    }
  }
}
```
