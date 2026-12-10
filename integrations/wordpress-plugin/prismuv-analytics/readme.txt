=== PrismUV Analytics ===
Contributors: prismuv
Tags: analytics, web analytics, privacy, invalid traffic, ai crawlers
Requires at least: 5.8
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Cookieless privacy web analytics (<5KB), Cloudflare-safe Fail-Open invalid traffic protection, and non-blocking AI search crawler reporting.

== Description ==

**PrismUV Analytics** connects your WordPress site to [PrismUV](https://prismuv.com), providing lightweight cookieless analytics, pre-bid invalid traffic (IVT) protection, and AI crawler telemetry without slowing down page loads or hiding ads behind Cloudflare:

1. **Zero Cloudflare Proxy Self-Bans**: Unlike legacy PHP click blockers that rely on `REMOTE_ADDR`, PrismUV resolves visitor IPs behind Cloudflare (`CF-Connecting-IP` validated with `CF-Ray`) or trusted reverse proxies and scores clients server-side. Real visitors never lose ads behind a CDN proxy.
2. **No Synchronous External IP-API 503s**: Script execution runs asynchronously via PrismUV's `<5KB` deferred script (`wp_enqueue_script`) and 300ms Fail-Open `/t/v` endpoint—your PHP workers never stall waiting on rate-limited third-party IP lookups.
3. **Mediapartners-Google Explicitly Protected**: Advertising contextual crawlers (`Mediapartners-Google`, `AdsBot-Google`) are automatically verified and allowed server-side by PrismUV without polluting full-page HTML caches.
4. **AI Search Crawler Edge Reporting (Opt-In)**: Optionally forward non-blocking (`fastcgi_finish_request` + `timeout: 1.0s`) shutdown hits from `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, and `PerplexityBot` straight to your PrismUV AI Visibility dashboard.

== External services ==

This plugin connects to external PrismUV APIs (https://prismuv.com, or your configured self-hosted HTTPS proxy origin) in order to deliver cookieless analytics, pre-bid invalid traffic verdict checks, and optional server-side AI crawler telemetry:

* **Frontend Analytics & Fail-Open IVT Guard (`https://prismuv.com/s/{site_id}/prismuv.js`, `/t`, `/t/v`)**:
  * **When**: Loaded asynchronously on public frontend pages whenever a valid PrismUV Site ID is saved (skipped for logged-in administrators when the skip-admins option is active).
  * **Data transmitted**: Requested page path, referrer URL, coarse viewport/screen metrics, anonymous cookieless pageview beacon, and real-time IVT verdict signal (`allow_ads`, failing open within 300ms). No cookies are written and no personal WordPress user profiles or email addresses are transmitted.
* **Optional AI Crawler Shutdown Telemetry (`https://prismuv.com/t/edge`)**:
  * **When**: Executed strictly after the response finishes (`shutdown` hook) only if you explicitly enable *AI Crawler Edge Reporting* and provide an Edge Secret, and only when the incoming User-Agent matches known search/AI bots (`OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`, `Googlebot`, `Bingbot`).
  * **Data transmitted**: Site ID, request path, HTTP status code, crawler User-Agent string, and proxy-verified client IP for server-side ASN authenticity checks.

Service terms and privacy practices are published at:
* [PrismUV Terms of Service](https://prismuv.com/terms)
* [PrismUV Privacy Policy](https://prismuv.com/privacy)

== Installation ==

1. Upload the `prismuv-analytics` folder to `/wp-content/plugins/` (or upload the ZIP inside **Plugins → Add New → Upload Plugin**).
2. Activate the plugin through the **Plugins** menu in WordPress.
3. Open **Settings → PrismUV**, enter your free **Site ID** (from [prismuv.com](https://prismuv.com/login?mode=signup&next=/app/sites/new)), choose `Balanced` IVT policy, and click **Save Changes**.

== Frequently Asked Questions ==

= Will this slow down my Core Web Vitals or block legitimate ad crawlers? =
No. The script is ~4.3 KB gzipped (`defer`), and the pre-bid guard fails open within 300ms so legitimate human impressions always render. Server-side scoring explicitly allows verified `Mediapartners-Google` and `AdsBot-Google` requests.

= Can I verify my ads.txt and Mediapartners-Google access for free? =
Yes—run our live check anytime at https://prismuv.com/adsense-ivt-checker .

== Screenshots ==

1. WordPress Admin Settings → PrismUV configuration screen and Environment Self-Check.
2. PrismUV Observatory showing verified Human UV, Datacenter Bot isolation, and AI Search Crawler tracking.

== Changelog ==

= 1.0.0 =
* Initial release with `wp_enqueue_script` asset loading, Cloudflare proxy-safe IP resolution, 300ms Fail-Open IVT Guard tag attributes, Mediapartners-Google allowlist, and opt-in non-blocking AI crawler shutdown reporter.
