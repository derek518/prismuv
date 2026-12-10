# PrismUV Wave 2 Organic Launch & Distribution Kit

> Strictly zero-footprint copy (verified Dec 2026 production benchmark across 8 independent web properties instrumented on PrismUV — zero third-party/sibling domains named).

---

## 1. Show HN Draft (`news.ycombinator.com/submit`)

**Title (77 chars):**
`Show HN: PrismUV – <4.5KB MIT analytics filtering 81% bot/IVT & fake AI bots`

**Top Comment / Launch Body:**
> Hi HN! We built PrismUV ([https://prismuv.com](https://prismuv.com)) after noticing something frustrating across independent browser tools and content sites we monitored: classic JS pageview counters were reporting traffic that failed basic reality checks, while raw `User-Agent` logs were hiding how many AI "crawlers" came from non-operator networks.
>
> Over the last 30 days across 8 live web properties (`5,273` JS pageviews and `14,679` top edge bot hits), here is what showed up:
> - **Only 18.8% (993 / 5,273) of JS pageviews were clean humans.** `74.2%` confirmed bots + `6.7%` suspect proxies (`39.4%` had `navigator.webdriver=true`, `37.0%` came straight from datacenter ASNs).
> - **29.4% of claimed `OAI-SearchBot` traffic failed official IP/ASN checks.** `825` spoofed `Fake OAI-SearchBot` hits vs `1,977` verified OpenAI fetches, alongside `909` `Fake Claude-SearchBot` hits.
> - **190:1 global AI crawl-to-referral ratio (`35.5:1` for OpenAI retrieval bots).** `11,042` verified AI fetches produced `58` clean `chatgpt.com` referral pageviews.
>
> What PrismUV does technically:
> 1. **~4.3 KB gzip script** (`/s/{site_id}/prismuv.js`): cookieless SHA-256 daily IP hashing (zero plaintext IPs saved), collision-safe `window.prismuv`, Web Vitals, `data-release` JS crash tracking.
> 2. **300ms Fail-Open pre-bid gate (`/t/v` + `window.prismuv.guardPixel()`)**: suppresses AdSense or Meta/Google Ads conversion pixels cleanly when automated headless bots hit, while always failing open at `300ms` (and explicitly exempting verified `Mediapartners-Google` CIDRs/AS15169).
> 3. **AdSense IVT Compliance Evidence Pack**: 1-click `.md`/`.csv`/`.json` self-audit export of non-human ASNs, burst `/24` hash prefixes, and `Mediapartners-Google` logs.
> 4. **MIT Self-Hosted (`docker compose up -d --build`)** on FastAPI + PostgreSQL 17 + Next.js 15, plus 36 MCP tools (`npx -y prismuv-mcp`) and downloadable Cloudflare Worker / Vercel `/_t/*` proxy templates + WordPress plugin.
>
> Full benchmark breakdown: https://prismuv.com/guides/ai-crawler-referral-ratio-adsense-ivt-2026-benchmark
> No-login interactive demo: https://prismuv.com/demo
> Repo: https://github.com/derek518/prismuv
>
> Would love feedback on our 3-layer heuristic weights, IP CIDR rules, and any self-hosting rough edges!

---

## 2. `r/Adsense` & `r/adops` Post Draft

**Title:**
`We audited why WordPress AICP hides AdSense behind Cloudflare + 30 days of datacenter bot & Mediapartners-Google data`

**Body:**
> If you run AdSense behind Cloudflare proxy, two silent revenue killers show up constantly:
> 1. Legacy PHP click blockers reading `REMOTE_ADDR` ban Cloudflare proxy IPs and hide ads from real humans (or crash sites with 503s when free `ip-api` hits 150 req/min).
> 2. Aggressive Cloudflare WAF challenges silently return HTTP 403 `"Just a moment..."` to `Mediapartners-Google`, lowering contextual RPM.
>
> Across our 30-day sample (`5,273` JS pageviews), only `18.8%` proved clean human sessions (`37%` datacenter ASNs, `39.4%` `navigator.webdriver=true`).
>
> Two free tools + code fixes we open-sourced this week:
> - **Free 3-second AdSense & Mediapartners Checker (no login):** https://prismuv.com/adsense-ivt-checker (checks `/ads.txt` + TAG ID `f08c47fec0942fa0`, `ca-pub` match, and tests a live `Mediapartners-Google` fetch for hidden Cloudflare challenges).
> - **Cloudflare-safe WordPress Plugin (`prismuv-analytics-adguard.zip`):** resolves `CF-Connecting-IP` only when `CF-Ray` is present, never uses blocking external PHP API calls, and server-side exempts verified Google `Mediapartners-Google` ASNs (`300ms` Fail-Open).
> - Inside the free dashboard you can also export a **Markdown / CSV AdSense IVT Evidence Pack** (ASN breakdown, `/24` hash bursts, hourly spikes) for self-audits and policy appeals.

---

## 3. `r/selfhosted` & `Dev.to` / `Hashnode` Engineering Article Outline

**Title:**
`How we built a 4.3 KB, 300ms fail-open bot filter and spoofed AI crawler detector (FastAPI + Postgres 17 + MIT)`

**Key Sections to Publish:**
1. *Why Plausible/Umami count headless scrapers and Cloudflare Workers hide origin traffic.*
2. *Our 30-day telemetry findings (`18.8%` human JS, `29.4%` spoofed `OAI-SearchBot`, `190:1` crawl-to-referral).*
3. *Why PHP IP-blockers fail behind CDNs + implementing collision-safe `window.prismuv.guardPixel()` inside 4.3 KB gzip.*
4. *Zero plaintext IP architecture: daily rotating `ip24_hash` partitioning + official operator ASN/CIDR validation (`/t/edge`).*
5. *One-command Docker Compose deployment + First-party Cloudflare Worker & Vercel `/_t/*` starter kits + 36-tool MCP (`npx -y prismuv-mcp`).*

---

## 4. `r/SaaS` Conversion Angle (`guardPixel()` + Creem/Stripe RPV)

**Title:**
`Stop firing Meta/Google Ads conversion pixels on headless scrapers — 30-day data showing 81% non-human JS hits`

**Body:**
> Most early SaaS analytics dashboards blend human buyers with headless bots, inflating landing page conversion denominators and triggering spurious ad pixels.
> We added `window.prismuv.guardPixel()` (MIT, 4.3 KB gzip) — it waits at most `300ms` for our pre-bid Verdict (`/t/v`), blocks high-confidence WebDriver/datacenter bots before `fbq`/`gtag` fires, and ties surviving clean sessions directly to Stripe or Creem webhook Net RPV (after refunds). Try the live 5-tab sandbox without logging in: https://prismuv.com/demo
