# PrismUV — Optical Web Analytics, IVT Shield & AI Search Radar

Self-hosted, multi-tenant web analytics platform designed around optical traffic purity, three-layer invalid-traffic (IVT) scoring, Fail-Open AdGuard protection, AI/Search crawler visibility, Sitemap Batch GEO & AI Citation tracking, Creem/Stripe payment revenue attribution (RPV), release-aware client JS crash capture, and 36 MCP tools.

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

Fastest 1-line drop-in integration:

```html
<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>
```

For maximum AdBlocker resilience behind your site's Cloudflare Worker (`/_t/*` proxy):

```html
<script defer src="/_t/f.js" data-site="YOUR_SITE_ID" data-api="/_t" data-release="v1" data-adguard="shadow"></script>
```

In the Worker project:
1. Set `"vars": { "PRISMUV_UPSTREAM": "https://prismuv.com" }` in `wrangler.jsonc`, and upload the secret with `npx wrangler secret put PRISMUV_EDGE_SECRET` (matching `EDGE_INGEST_SECRET` on the API).
2. Route `/_t/f.js` -> `${PRISMUV_UPSTREAM}/f.js` (plus `/_t/in`, `/_t/v`, `/_t/err`, `/t/edge`) forwarding `X-Prism-Country`, `X-Prism-Region`, `X-Prism-City`, `X-Prism-ASN`, `X-Prism-ASN-Org`, `X-Prism-Client-IP`, and `X-Prism-Edge-Secret`.
3. Verify `https://YOUR_DOMAIN/_t/f.js` returns the live >= 1KB SDK bundle (not a `fail_open` stub).
