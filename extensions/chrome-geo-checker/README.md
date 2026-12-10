# PrismUV Live GEO & AI Bot Checker (Chrome Manifest V3)

1-click Chrome extension to inspect any webpage's DOM SEO/GEO signals (`words`, `JSON-LD`, `og:image`), `/llms.txt` status, and AI crawler `robots.txt` rules via PrismUV (`https://prismuv.com/v1/public/geo-audit`).

## Install Locally (`chrome://extensions`)
1. Download and unzip `prismuv-chrome-geo-checker.zip`.
2. Open `chrome://extensions` in Google Chrome or Arc/Edge and enable **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

## Privacy & Permissions
- `activeTab` + `scripting`: Inspects only the current tab you click on — zero background browsing history collection.
- `https://prismuv.com/*`: Submits only the explicit active URL when clicked to run the public GEO Audit and open full Sitemap / AdSense diagnostics.
