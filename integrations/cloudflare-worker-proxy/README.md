# PrismUV First-Party Cloudflare Worker Template (`/_t/*` + AI Edge Crawlers)

1. Put your `Site ID` in `wrangler.toml` (`PRISMUV_SITE_ID`) and store your per-site secret:
   ```bash
   npx wrangler secret put PRISMUV_EDGE_SECRET
   ```
2. Load the first-party SDK tag inside your HTML `<head>`:
   ```html
   <script
     defer
     src="/_t/f.js"
     data-site="YOUR_SITE_ID"
     data-endpoint="/_t"
     data-adguard="balanced"
   ></script>
   ```
3. Optional ad-pixel gating for Meta / Google Ads conversion tags (`guardPixel`):
   ```html
   <script>
     window.prismuv = window.prismuv || function () { (window.prismuv.q = window.prismuv.q || []).push(arguments); };
     window.prismuv('guardPixel', function () {
       if (typeof window.fbq === 'function') window.fbq('track', 'Purchase', { value: 19, currency: 'USD' });
     });
   </script>
   ```
4. If your app uses a PWA Service Worker (`public/sw.js`), bypass `/_t/*` immediately:
   ```js
   if (url.pathname.startsWith('/_t/')) return;
   ```
