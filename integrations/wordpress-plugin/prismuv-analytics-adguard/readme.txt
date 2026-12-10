=== PrismUV Analytics, Fail-Open AdGuard & AI Crawler Radar ===
Contributors: derek518, prismuv
Tags: analytics, adsense, invalid traffic, ai crawlers, geo
Requires at least: 5.8
Tested up to: 6.7
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Cookieless privacy analytics (<4KB), Cloudflare-safe Fail-Open AdSense IVT shield, and OAI-SearchBot/ClaudeBot telemetry without 503 PHP crashes.

== Description ==

**PrismUV** gives WordPress content publishers and tool site owners three protections without slowing down WordPress or hiding ads behind Cloudflare:

1. **Zero Cloudflare Proxy Self-Bans**: Unlike legacy PHP click blockers that rely on `REMOTE_ADDR`, PrismUV safely respects `CF-Connecting-IP` and uses a multi-signal client + ASN scoring engine. Real visitors never lose ads behind Cloudflare proxy.
2. **No Synchronous External IP-API 503s**: Detection runs asynchronously via PrismUV's `<4KB` script and 300ms Fail-Open `/t/v` endpoint—your PHP workers never stall waiting on rate-limited third-party IP lookups.
3. **Mediapartners-Google Explicitly Protected**: AdSense contextual crawlers (`Mediapartners-Google`, `AdsBot-Google`) are automatically verified and allowed server-side by PrismUV without polluting full-page caches.
4. **AI Search Crawler Edge Reporting**: Optionally forward non-blocking (`fastcgi_finish_request` + `timeout: 1.0s`) shutdown hits from `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, and `PerplexityBot` straight to your PrismUV AI Visibility dashboard.

== Installation ==

1. Upload the `prismuv-analytics-adguard` folder to `/wp-content/plugins/` (or upload the ZIP inside **Plugins → Add New → Upload Plugin**).
2. Activate the plugin through the **Plugins** menu in WordPress.
3. Open **Settings → PrismUV**, enter your free **Site ID** (from [prismuv.com](https://prismuv.com/login?mode=signup&next=/app/sites/new)), choose `Balanced` AdGuard mode, and click **Save Changes**.

== Frequently Asked Questions ==

= Will this slow down my Core Web Vitals or block Google AdSense? =
No. The script is ~3.9 KB gzipped (`defer`), and AdGuard fails open within 300ms so legitimate human impressions always render.

= Can I verify my ads.txt and Mediapartners-Google access for free? =
Yes—run our live check anytime at https://prismuv.com/adsense-ivt-checker .

== Changelog ==

= 1.0.0 =
* Initial release with Cloudflare proxy-safe IP resolution, 300ms Fail-Open AdGuard tag injection, Mediapartners-Google allowlist, and non-blocking AI crawler shutdown reporter.
