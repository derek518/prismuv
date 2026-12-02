# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Primary users: independent web-tool makers, SaaS founders, SEO/GEO growth engineers, and overseas site fleet operators running multiple Next.js, Cloudflare Workers, static, or content websites under AdSense or subscription monetization.
- Secondary consumers: AI coding assistants and autonomous site-building agents (Claude Code, Cursor, Codex CLI, Windsurf, Antigravity) connecting via MCP, `/llms.txt`, REST API, and Agent Skills to query real human traffic purity, funnel drop-offs, AI crawler visibility, and release JS crashes.

## Product Purpose

PrismUV turns noisy, bot-polluted web requests into verifiable, real-time human intelligence across an entire multi-site portfolio while shielding AdSense accounts and automating AI-assisted SEO/GEO optimization.

## Positioning

Unlike traditional web analytics (GA4, Plausible, Umami) that count automated browsers and scrapers alongside real visitors, PrismUV treats traffic authenticity as a first-class optical spectrum (`Verified Human`, `AI & Search Crawler`, `Suspect`, `Confirmed Bot`), guards ad scripts Fail-Open in under 300ms, tracks non-JS AI crawler fetches at the edge, ties client JS exceptions to release tags, and exposes the entire observatory to both humans and AI agents out of the box.

## Operating Context

- Self-hosted multi-tenant architecture running on PostgreSQL 17, FastAPI, Next.js 15, and Nginx Gateway on ARM64 Linux (`oracle1`), optionally exposed over Cloudflare Zero Trust Tunnel.
- First-party `/_t/*` Cloudflare Worker proxy bypasses AdBlockers and enriches requests with edge ASN, country, and daily-salted IP hashes (zero plaintext IP storage).
- Native integration loop with `autosite-cloud-hub` to turn verified clean UV, tool runs, and release errors into actionable optimization signals.
- Autonomous execution note: following PrismUV V1 review, the user instructed a complete Impeccable-based redesign, dynamic traffic visualization, full operational feature parity, and complete AI/developer integration docs while away overnight.

## Capabilities and Constraints

- Confirmed capabilities: `<4KB gzip` dual-compatible SDK (`window.prism` / `window.pvuv`), 3-layer IVT scoring engine, Fail-Open AdGuard (`off | shadow | loose | balanced | strict`) with counterfactual simulator, live 30-minute streaming telemetry, geo pulse distribution, custom conversion funnels & revenue goals, session journey timeline drawer, release-linked client JS exception grouping + Core Web Vitals P75, GEO AI crawler & AI citation conversion radar, scoped API tokens (`prism_live_...`), webhook alerts, CSV export, Google OAuth 2.0 + admin workspace auth, 16-tool MCP server, `/llms.txt` & markdown API/AI docs, 1-click self-diagnostic & live install verifier.
- Strict truth constraint: Landing showcase uses clearly labeled live-structured sample telemetry when viewed unauthenticated; authenticated dashboards reflect real PostgreSQL telemetry (with explicit toggleable verification data via CLI `seed-showcase` / `clear-showcase` on `lokadrop`). Never fabricate customer logos or third-party testimonials.

## Brand Commitments

- Name: **PrismUV** (`prismuv.com` / `prismuv.app`)
- Bilingual support (`EN / 中文`) across commercial landing, docs portal, and operational observatory.
- Visual world commitment: **Deep Marine Optical Laboratory** — vibrant spectral precision, tactile depth, and kinetic telemetry motion replacing plain monochromatic grey UI.

## Evidence on Hand

- SDK bundle verified at `8012 B raw / 3816 B gzip`.
- Live production Cloudflare Worker first-party proxy deployed on `https://lokadrop.com/_t/*`.
- Connected PostgreSQL telemetry bridge on `autosite-cloud-hub`.
