# PrismUV — Optical Web Analytics, IVT Shield & AI Search Radar

Self-hosted, multi-tenant web analytics platform designed around optical traffic purity, three-layer invalid-traffic (IVT) scoring, Fail-Open AdGuard protection, AI/Search crawler visibility (GEO Radar), release-aware client JS crash capture, and MCP readiness.

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` and fill strong secrets:
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL 17, FastAPI (`prismuv_api`), Next.js 15 (`web`), and Nginx (`gateway`):
   ```bash
   docker compose up -d --build
   ```
3. Open `http://127.0.0.1:18200` (or SSH forward from a remote server: `ssh -L 18200:127.0.0.1:18200 oracle1`).

## Google OAuth 2.0 Setup

Register the exact redirect URI in Google Cloud Console -> APIs & Services -> Credentials:

```text
https://prismuv.com/auth/google/callback
```

Set in `.env`:
- `GOOGLE_CLIENT_ID=...`
- `GOOGLE_CLIENT_SECRET=...`
- `GOOGLE_REDIRECT_URI=https://prismuv.com/auth/google/callback`
- `PUBLIC_BASE_URL=https://prismuv.com`
- `COOKIE_SECURE=true` (when served over HTTPS)

If `GOOGLE_CLIENT_ID` is empty, `/login` automatically provides the configured Admin Workspace fallback (`ADMIN_EMAIL` / `ADMIN_PASSWORD`).

## Cloudflare Tunnel Setup (`oracle1`)

Add a Cloudflare Zero Trust Tunnel token as `CLOUDFLARED_TUNNEL_TOKEN` in `.env` pointing `https://prismuv.com` (and optionally `https://prismuv.app`) to `http://gateway:80`, then start with:

```bash
docker compose --profile tunnel up -d
```

## First-Party Tracking Snippet

```html
<script>(function(q){window.__eq=q;addEventListener('error',function(e){if(!e.target||e.target===window)q.push(['e',e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack])});addEventListener('unhandledrejection',function(e){q.push(['r',e.reason])})})([]);window.pvuv=window.pvuv||function(){(window.pvuv.q=window.pvuv.q||[]).push(arguments)}</script>
<script defer src="https://prismuv.com/f.js" data-site="YOUR_SITE_ID" data-api="https://prismuv.com/t" data-release="v1" data-adguard="shadow"></script>
```

For maximum AdBlocker resilience, proxy `/_t/*` on your site's Cloudflare Worker directly to your PrismUV gateway (`/f.js`, `/t/in`, `/t/v`, `/t/err`, `/t/edge`) with `X-Prism-Country`, `X-Prism-ASN`, `X-Prism-Client-IP`, and `X-Prism-Edge-Secret`.
