# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Primary users: independent web-tool makers, SaaS founders, SEO/GEO growth engineers, and multi-site operators monetizing web utilities via AdSense or subscriptions.
- Secondary consumers: AI coding assistants (Claude Code, Cursor, Codex CLI, Antigravity) connecting via `/llms.txt`, `/docs/prismuv-skill.md`, `/p/{site_id}.js`, and the 18-tool MCP server (`prismuv-mcp`).

## Capabilities & Evidence on Hand

- **Single-File 1-Line Integration (`/p/{site_id}.js`)**: Pre-configured per-site bundle combining SDK (<4KB gzip, built from `sdk/dist/f.js` at `8245 B raw / 3904 B gzip`), `window.__prismSite` bootstrap, SPA routing, Core Web Vitals (LCP/INP/CLS), JS error capture, and Fail-Open AdGuard (`<300ms` timeout).
- **3-Layer IVT & AdGuard Shield**: Separates traffic into Clean Human, AI & Search Crawlers, Suspect Proxies, and Confirmed Bots, with a counterfactual policy simulator (`off | shadow | loose | balanced | strict`).
- **GEO AI Radar & Discovery**: Tracks `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, and `PerplexityBot` via `/t/edge`, links `chatgpt.com`/`perplexity.ai`/`claude.ai` human visits to conversion goals, and exposes dynamic `robots.txt`, `sitemap.xml`, `opengraph-image`, and verified SSR JSON-LD schemas (`SoftwareApplication`, `FAQPage`, `TechArticle`).
- **Live & Operational Observatory**: Real-time 30m equalizer, global world pulse map, 18+ breakdown dimensions, multi-step funnels & USD revenue goals, release JS error sentry, CSV export, Discord/Slack/Feishu/HTTP webhooks, and 1-click self-test & live HTML tag scanner.
