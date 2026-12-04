# PrismUV External Distribution, Indexation & Monetization Launch Kit

Ready-to-execute off-site authority and cloud billing checklist to grow third-party AI citations (ChatGPT, Google AI Overviews, Perplexity) and convert paid Pro ($19/mo) / Enterprise ($79/mo) workspaces.

---

## 1. Search & AI Indexation (Minutes)

1. **Google Search Console (`sc-domain:prismuv.com`)**
   - Status: Verified & synced in PrismUV (`Search & GEO`).
   - Submit sitemap inside Google Search Console -> **Sitemaps**: `https://prismuv.com/sitemap.xml`.
2. **Bing Webmaster Tools (Feeds ChatGPT Search Citations)**
   - Sign in to https://www.bing.com/webmasters -> click **Import from Google Search Console** -> select `prismuv.com`.
   - Confirm `https://prismuv.com/sitemap.xml` is listed; PrismUV automatically hosts `/indexnow-key.txt` and pushes updated URLs via `POST /v1/sites/prismuv/indexnow/submit`.

---

## 2. Publish `prismuv-mcp` & Submit to AI Tool Directories

The package in `mcp/` is configured for public npm release (`prismuv-mcp@2.1.0`, MIT).

```bash
cd mcp
npm publish --access public
```

### Submit To MCP Registries
- **Smithery**: https://smithery.ai/new -> repo `derek518/prismuv`, subpath `mcp`
- **Glama MCP Directory**: https://glama.ai/mcp/servers
- **mcp.so**: https://mcp.so/submit
- **GitHub Awesome Lists** (PRs): `punkpeye/awesome-mcp-servers` and `appcypher/awesome-mcp-servers`
- **GitHub Repo Topics**: add `mcp-server`, `web-analytics`, `generative-engine-optimization`, `llms-txt`, `plausible-alternative`, `ga4-alternative`, `self-hosted`, `adsense-ivt`

**Suggested Registry Blurp:**
> PrismUV MCP (`prismuv-mcp`) gives Claude Code, Cursor, Windsurf, and OpenAI Codex 36 live tools for privacy-first human web analytics, 3-layer bot filtering, Fail-Open AdGuard simulation, OAI-SearchBot/ClaudeBot edge crawler logs, Sitemap GEO audits, Google AI Overview & ChatGPT citation checks, and Creem/Stripe verified RPV.

---

## 3. SaaS Comparison Directories & Developer Launches

### AlternativeTo & SaaSHub
Submit `https://prismuv.com` and link as an alternative to:
- Plausible Analytics (`https://prismuv.com/vs/plausible`)
- Google Analytics (`https://prismuv.com/vs/ga4`)
- Umami (`https://prismuv.com/vs/plausible`)
- Otterly AI / Peec AI (`https://prismuv.com/ai-visibility`)

### Product Hunt / Show HN / Reddit Copy

**Product Hunt / Show HN Headline:**
> **Show HN: PrismUV – Open privacy analytics + Fail-Open AdSense bot shield + GEO audit & 36 MCP tools (<4KB JS)**

**Short Pitch (140 words):**
> We built PrismUV because lightweight tools like Plausible/Umami track pageviews well, but still miss three things modern tool sites & indie SaaS deal with daily: (1) headless datacenter bots skewing conversion rates and AdSense standing, (2) blind spots around OAI-SearchBot/ClaudeBot crawls and Google AI Overview / ChatGPT citations, and (3) payment-verified net RPV after Stripe/Creem refunds.
>
> Everything installs with 1 script line (`/s/{site_id}/prismuv.js`, 3.9 KB gzip), hashes visitor IPs daily, enforces a strict 300ms Fail-Open pre-bid check before AdSense renders, and opens 36 MCP tools for coding agents.
>
> Try the no-login free utilities directly:
> - Live GEO & `llms.txt` Checker: https://prismuv.com/geo-audit
> - Full-site `llms.txt` Generator: https://prismuv.com/llms-txt-generator
> - 12-Bot AI `robots.txt` Checker: https://prismuv.com/robots-txt-ai-checker

**Target Subreddits (lead with free utilities / engineering benchmarks, no spam):**
- `r/selfhosted` (focus on Docker Compose + PostgreSQL 17 + zero per-event fees)
- `r/SEO` & `r/TechSEO` (focus on free `/llms-txt-generator` + 12-bot `/robots-txt-ai-checker`)
- `r/SaaS` & `r/indiehackers` (focus on ChatGPT referral RPV + Creem/Stripe refund deduction)

---

## 4. Activating Live Cloud Payments (Creem / Stripe on `oracle1`)

Cloud tier quotas & checkout API routes (`POST /v1/billing/checkout`, `POST /t/pay/{site_id}/creem|stripe`) are live; append whichever provider credentials you want enabled into `oracle1:~/prismuv/.env` and run `docker compose up -d api`:

```env
# Option A: Creem (supports global cards + China Alipay payouts)
CREEM_API_KEY=creem_live_...
CREEM_WEBHOOK_SECRET=whsec_...
CREEM_PRODUCT_PRO=prod_...
CREEM_PRODUCT_ENTERPRISE=prod_...
CREEM_TEST_MODE=false

# Option B: Stripe
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PRO=price_...
STRIPE_PRICE_ENTERPRISE=price_...
```

---

## 5. Planned Original Research Post (Week 2 Authority Anchor)

Once 1–2 weeks of cross-site telemetry accumulate across active sites (`prismuv`, `lokadrop`, `aisignal`, `valocalc`), publish an original benchmark article on `/blog` (or `/research/ai-crawler-latency`) citing real aggregated datacenter bot ratios and `OAI-SearchBot` / `ClaudeBot` time-to-first-crawl after sitemap pings — high-signal first-party datasets attract backlinks and LLM citations organically.
