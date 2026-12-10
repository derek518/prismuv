# PrismUV First-Party Vercel `/_t/*` Proxy & Guarded Ad Pixel Starter

1. Merge `vercel.json` rewrites (or Next.js `rewrites()`) so analytics script & beacons stay first-party on your domain.
2. Add `PRISMUV_SITE_ID` and server-only `PRISMUV_EDGE_SECRET` (`pve_...`) in Vercel Project Environment Variables.
3. Add the deferred first-party tag inside `app/layout.tsx`:
   ```html
   <script
     defer
     src="/_t/f.js"
     data-site="YOUR_SITE_ID"
     data-endpoint="/_t"
     data-adguard="balanced"
   ></script>
   ```
4. Gate paid conversion pixels (Meta `fbq` / Google Ads `gtag`) against headless scraper traffic within 300ms Fail-Open:
   ```ts
   window.prismuv?.guardPixel(() => {
     window.gtag?.('event', 'conversion', { send_to: 'AW-XXXXXXXXX/YYYYYY' });
   });
   ```
