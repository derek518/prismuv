import type { PublicFaqItem } from '@/components/PublicDarkShell';

export interface IntegrationGuideSpec {
  slug: string;
  frameworkName: string;
  badge: string;
  metaTitle: string;
  metaDescription: string;
  h1Title: string;
  executiveSummary: string;
  setupTime: string;
  downloadUrl?: string;
  downloadLabel?: string;
  capabilities: string[];
  steps: {
    title: string;
    detail: string;
    codeLabel: string;
    code: string;
  }[];
  pitfalls: string[];
  verifyCommand: string;
  faqs: PublicFaqItem[];
}

export const INTEGRATION_GUIDES: IntegrationGuideSpec[] = [
  {
    slug: 'nextjs',
    frameworkName: 'Next.js (App Router)',
    badge: 'Stack Guide · Next.js 14 / 15 App Router',
    metaTitle: 'Next.js Privacy Analytics & AI Crawler Middleware',
    metaDescription:
      'Add 3.9 KB cookieless analytics, P75 Web Vitals, release JS error tracking, and non-blocking AI bot /t/edge middleware to Next.js App Router.',
    h1Title: 'Next.js App Router Analytics, AI Crawler Middleware & CSP Integration Guide',
    executiveSummary:
      'Add PrismUV to any Next.js 14 or 15 App Router project using one deferred `<script>` tag inside `app/layout.tsx`, then attach a lightweight `middleware.ts` beacon (`event.waitUntil`) so `OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, and `Googlebot` crawls log cleanly across every SSR/SSG route.',
    setupTime: '3 minutes',
    capabilities: [
      'Auto-tracks App Router soft navigations (`history.pushState`) cleanly without custom hooks',
      'Measures real visitor P75 LCP, INP & CLS plus `data-release` frontend crashes',
      'Captures non-JS AI crawlers (`OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`) via `middleware.ts`',
      'Zero cookie banners — cookieless SHA-256 daily IP hashing + `guardPixel()` ad-pixel gate',
    ],
    steps: [
      {
        title: '1. Drop the 3.9 KB single-line SDK into app/layout.tsx',
        detail:
          'Add the site-scoped bundle inside your root `<head>` (or via `next/script` with `strategy="afterInteractive"`). Using `data-release` tags frontend JS exceptions by commit or semver version.',
        codeLabel: 'src/app/layout.tsx',
        code: `import Script from 'next/script';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"
          strategy="afterInteractive"
          data-release={process.env.NEXT_PUBLIC_RELEASE || 'v1.0.0'}
        />
      </body>
    </html>
  );
}`,
      },
      {
        title: '2. Track AI & Search crawlers with non-blocking middleware.ts',
        detail:
          'Because OAI-SearchBot and Claude-SearchBot often parse raw SSR HTML without firing analytics JS, detect their User-Agent in Edge/Node middleware and dispatch `event.waitUntil()` to `/t/edge` with zero added TTFB latency.',
        codeLabel: 'src/middleware.ts',
        code: `import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';

const AI_CRAWLERS = [
  'oai-searchbot', 'chatgpt-user', 'gptbot',
  'claudebot', 'claude-searchbot', 'claude-user',
  'perplexitybot', 'googlebot', 'bingbot',
];

export function middleware(request: NextRequest, event: NextFetchEvent) {
  const ua = request.headers.get('user-agent') || '';
  if (ua && AI_CRAWLERS.some((t) => ua.toLowerCase().includes(t))) {
    event.waitUntil(
      fetch('https://prismuv.com/t/edge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Prism-Edge-Secret': process.env.PRISMUV_EDGE_SECRET || '',
        },
        body: JSON.stringify({
          site_id: 'YOUR_SITE_ID',
          path: request.nextUrl.pathname || '/',
          status_code: 200,
          ua: ua.slice(0, 300),
          ip: request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '',
        }),
      }).catch(() => {})
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.).*)'],
};`,
      },
      {
        title: '3. Allow PrismUV in Content-Security-Policy (if strict CSP is enabled)',
        detail:
          'If your Next.js headers or Nginx gateway enforce Content-Security-Policy directives, permit `https://prismuv.com` inside `script-src` and `connect-src` (or skip third-party CSP entirely by using our `/_t/*` first-party proxy pattern).',
        codeLabel: 'next.config.ts CSP Snippet',
        code: `// CSP directives when loading directly from prismuv.com:
script-src 'self' https://prismuv.com;
connect-src 'self' https://prismuv.com;`,
      },
    ],
    pitfalls: [
      'Never wrap `middleware.ts` `matcher` to skip inner tool or blog routes—use negative lookaheads excluding `_next/static` and `_next/image` so new pages automatically emit AI crawler logs.',
      'Do not commit `PRISMUV_EDGE_SECRET` into `NEXT_PUBLIC_*` variables; keep `PRISMUV_EDGE_SECRET` strictly server-side inside middleware/Worker env vars.',
      'Remember to pair `layout.tsx` metadata `title.template` length limits (`<= 55` raw title chars) so `<title>` stays cleanly inside 70 chars for Google & GEO checks.',
    ],
    verifyCommand: `curl -A "Claude-SearchBot/1.0" -sI https://yourdomain.com/docs`,
    faqs: [
      {
        qEn: 'Does PrismUV automatically count Next.js Link client-side transitions?',
        qZh: 'PrismUV 能自动识别 Next.js App Router 的前端无刷新路由切换吗？',
        aEn: 'Yes. The 3.9 KB script intercepts `history.pushState` and `popstate` automatically so App Router navigations count accurately without React context wrappers.',
        aZh: '可以，脚本内置监听 `history.pushState` 与 `popstate`，无需额外写 React Provider 或 Hook。',
      },
      {
        qEn: 'Does middleware.ts tracking slow down SSR page TTFB for human users?',
        qZh: '在 Next.js middleware 里加 AI 爬虫上报会拖慢用户访问响应吗？',
        aEn: 'No. Non-crawler user requests skip telemetry completely in microseconds, and crawler beacons execute asynchronously inside `event.waitUntil()`.',
        aZh: '不会。真人访客不会触发边缘上报，而爬虫命中也严格包裹在 `event.waitUntil()` 异步执行，不阻塞页面返回。',
      },
      {
        qEn: 'Can I configure PrismUV completely via first-party /_t proxy on Next.js?',
        qZh: '可以用 Next.js Rewrites 或 Cloudflare Worker 代理成同域名 `/_t/*` 吗？',
        aEn: 'Yes. Either use Next.js rewrites or place a Cloudflare Worker on `/_t/*` forwarding to PrismUV upstream so zero third-party requests leave your domain.',
        aZh: '支持，通过 Next.js rewrites 或前置 Cloudflare Worker `/_t/*` 即可实现 100% 同域上报。',
      },
      {
        qEn: 'How do I trigger custom Next.js conversion events from client buttons?',
        qZh: '在客户端按钮点击或表单提交时怎样用 TypeScript 发自定义转化事件？',
        aEn: 'Call `(window as { prismuv?: (...a: unknown[]) => void }).prismuv?.("event", "signup_clicked", { plan: "pro" })` cleanly with zero blocking overhead.',
        aZh: '直接调用 `window.prismuv?.("event", "事件名", { 属性 })`，安全空判断不阻塞渲染。',
      },
      {
        qEn: 'Does Next.js static export (`output: "export"`) work with PrismUV?',
        qZh: '开启了 `output: "export"` 纯静态导出的 Next.js 站能用 PrismUV 吗？',
        aEn: 'Yes. Static Next.js sites load `prismuv.js` normally, and when deployed on Cloudflare Workers / Pages you can pair our `/integrations/cloudflare-workers` `/t/edge` beacon.',
        aZh: '完全兼容！静态导出部署到 Cloudflare Workers 后，搭配我们的 Worker `/t/edge` 方案同样能抓全 AI 爬虫。',
      },
      {
        qEn: 'How quickly can I verify Next.js setup inside PrismUV?',
        qZh: '接好后怎么确认 Next.js 页面已经稳定产生真实指标？',
        aEn: 'Run `Verify Install` in your PrismUV site settings to test live HTML script resolution and non-stub ingestion inside seconds.',
        aZh: '在后台点一次 `Verify Install`（或通过 MCP 调 `run_self_test`）即可瞬间校验线上源码与入库状态。',
      },
    ],
  },
  {
    slug: 'cloudflare-workers',
    frameworkName: 'Cloudflare Workers & Edge Proxy',
    badge: 'Stack Guide · First-Party /_t Proxy + Edge Telemetry',
    metaTitle: 'Cloudflare Workers /_t Proxy & Edge Bot Telemetry',
    metaDescription:
      'Deploy a fail-open first-party /_t proxy in Cloudflare Workers to stop ad-blocker drops, log AI crawlers via /t/edge, and keep TTFB under 100ms.',
    h1Title: 'Cloudflare Workers First-Party /_t Proxy, AI Crawler Beacon & Fail-Open Guide',
    executiveSummary:
      'Serving analytics from `/_t/f.js` on your own domain eliminates third-party ad-blocker blind spots while logging every `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `Claude-SearchBot`, and `PerplexityBot` edge hit via `ctx.waitUntil()`. Configure strictly fail-open timeouts so upstream issues never interrupt your site.',
    setupTime: '4 minutes',
    downloadUrl: '/downloads/prismuv-cf-worker-proxy.zip',
    downloadLabel: 'Download prismuv-cf-worker-proxy.zip (Worker + wrangler.toml)',
    capabilities: [
      'First-party `/_t/f.js`, `/_t/in`, `/_t/v`, `/_t/err` routing on your apex domain',
      'Non-blocking `ctx.waitUntil()` AI crawler logging to `/t/edge` using `PRISMUV_EDGE_SECRET`',
      'Zero-impact fail-open behavior (if upstream times out, Worker returns empty HTTP 204)',
      'Works seamlessly with static Cloudflare Cache Rules (`CF-Cache-Status: HIT`)',
    ],
    steps: [
      {
        title: '1. Configure Worker Secrets & Environment Variables',
        detail:
          'Copy your site-scoped `PRISMUV_EDGE_SECRET` (`pve_...`) from PrismUV Dashboard -> Install & Export -> Site Credentials, and store it securely using Wrangler.',
        codeLabel: 'wrangler.toml + secret setup',
        code: `# Store per-site edge secret cleanly (never hardcode in Git)
npx wrangler secret put PRISMUV_EDGE_SECRET

# wrangler.toml [vars]
[vars]
PRISMUV_UPSTREAM = "https://prismuv.com"
PRISMUV_SITE_ID = "YOUR_SITE_ID"`,
      },
      {
        title: '2. Mount the Fail-Open /_t/* Proxy & AI Crawler Beacon',
        detail:
          'Handle `/_t/*` first-party requests by proxying cleanly with strict header forwarding (`CF-Connecting-IP`, `CF-IPCountry`), and enqueue non-blocking `/t/edge` logs when AI/Search bots request HTML or `/llms*.txt` documents.',
        codeLabel: 'worker/index.ts',
        code: `const BOT_RE = /(oai-searchbot|chatgpt-user|gptbot|claudebot|claude-searchbot|claude-user|perplexitybot|googlebot|bingbot)/i;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // 1. First-party /_t/* proxy
    if (url.pathname.startsWith('/_t/')) {
      const upstreamPath = url.pathname.replace(/^\\/_t/, '');
      const target = new URL(upstreamPath + url.search, env.PRISMUV_UPSTREAM);
      try {
        const resp = await fetch(target.toString(), {
          method: request.method,
          headers: request.headers,
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
        });
        return resp;
      } catch {
        return new Response(null, { status: 204 }); // Fail-open
      }
    }

    // 2. Serve origin / static assets and log AI crawlers without blocking TTFB
    const response = await env.ASSETS.fetch(request);
    const ua = request.headers.get('user-agent') || '';
    if (ua && BOT_RE.test(ua) && response.status < 400) {
      ctx.waitUntil(
        fetch(\`\${env.PRISMUV_UPSTREAM}/t/edge\`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Prism-Edge-Secret': env.PRISMUV_EDGE_SECRET || '',
          },
          body: JSON.stringify({
            site_id: env.PRISMUV_SITE_ID,
            path: url.pathname,
            status_code: response.status,
            ua: ua.slice(0, 300),
            country: request.headers.get('cf-ipcountry') || '',
            asn: request.cf?.asn,
            asn_org: request.cf?.asOrganization,
            ip: request.headers.get('cf-connecting-ip') || '',
          }),
        }).catch(() => {})
      );
    }
    return response;
  },
};`,
      },
      {
        title: '3. Reference the First-Party Script in HTML',
        detail:
          'Load `/_t/f.js` from your own apex origin with `data-site` pointing to your site ID and `data-endpoint="/_t"` so zero cross-origin analytics calls appear.',
        codeLabel: 'Root Layout <head>',
        code: `<script
  defer
  src="/_t/f.js"
  data-site="YOUR_SITE_ID"
  data-endpoint="/_t"
  data-release="v1.0.0"
></script>`,
      },
    ],
    pitfalls: [
      'Never wrap `/_t/f.js` with a hardcoded dummy fail-open stub returning `window.prismuv=function(){}`—real analytics drops cleanly if it proxies upstream directly or falls back only on network exception.',
      'Exclude `/_t/*` inside your site Service Worker (`public/sw.js`) with an immediate `if (url.pathname.startsWith("/_t/")) return;` guard so offline caches never hijack live beacons.',
      'Ensure `/robots.txt` allows AI search crawlers (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`) while keeping `private` or `/_t/` paths isolated as intended.',
    ],
    verifyCommand: `curl -sI https://yourdomain.com/_t/f.js && curl -A "OAI-SearchBot/1.0" -sI https://yourdomain.com/`,
    faqs: [
      {
        qEn: 'Does proxying through Cloudflare Workers add noticeable latency for human visitors?',
        qZh: '通过 Cloudflare Worker 代理 `/_t/f.js` 会增加访客加载延迟吗？',
        aEn: 'No. Because `/_t/f.js` loads with `defer` alongside global edge POP caching, critical LCP rendering finishes untouched.',
        aZh: '不会。`/_t/f.js` 带有 `defer` 属性且脚本体积仅 ~4 KB，几乎零首屏阻塞。',
      },
      {
        qEn: 'Do I still pay Cloudflare Workers fees on high traffic?',
        qZh: '用 Cloudflare Worker 跑第一方转发在成本上高吗？',
        aEn: 'Cloudflare Workers’ Free tier includes 100,000 requests/day, and Workers Paid ($5/mo) handles 10M+ requests—plenty for nearly all SaaS & utility tool hubs.',
        aZh: 'Cloudflare Workers 免费额度支持每天 10 万次请求，付费版 $5/月含 1000 万次，足以支撑绝大多数工具站与 SaaS。',
      },
      {
        qEn: 'Why must public/sw.js explicitly bypass /_t/* routes?',
        qZh: '为什么强调前端 PWA Service Worker（`sw.js`）必须绕过 `/_t/*`？',
        aEn: 'If a Service Worker caches `/_t/v` or `/_t/in` responses offline or strips POST bodies, telemetry and AdGuard checks misfire. A single early `return;` keeps beacons network-only.',
        aZh: '否则 PWA 离线缓存可能拦截统计或广告检测请求，导致数据丢失或误放行，一行提前 `return` 即可杜绝。',
      },
      {
        qEn: 'What does ctx.waitUntil() do if /t/edge takes 100ms to respond?',
        qZh: '如果上报 `/t/edge` 耗时 100 毫秒，会拖慢爬虫拿网页的速度吗？',
        aEn: 'Not at all—`ctx.waitUntil()` resolves asynchronously after the origin HTML response has already streamed back to the crawler.',
        aZh: '完全不会。HTML 响应会先发回给客户端，`ctx.waitUntil()` 仅在后台继续异步完成上报。',
      },
      {
        qEn: 'Can Cloudflare Workers preserve visitor country and real client IP for SHA-256 hashing?',
        qZh: '经过 Worker 转发后，真实国家和访客防重统计还会准确吗？',
        aEn: 'Yes—forwarding `CF-Connecting-IP` and `CF-IPCountry` lets PrismUV hash daily rotating `ip_hash` accurately without ever saving raw IPs.',
        aZh: '准确。只要透传标准头部，后台依然能按国家精准出图并完成日盐值单向哈希防重。',
      },
      {
        qEn: 'What triggers if Cloudflare Edge Cache returns CF-Cache-Status: HIT?',
        qZh: '如果网页开启了 Cloudflare 边缘整页 HTML 缓存（`HIT`），Worker 中间件还能统计 AI 爬虫吗？',
        aEn: 'Yes—when the Cloudflare Worker runs in front of your asset/route pipeline before cache returns, `ctx.waitUntil()` captures every cache HIT sweep by `Googlebot`, `OAI-SearchBot`, and `ClaudeBot`.',
        aZh: '可以！Worker 运行在请求管线前端，即便页面直接命中缓存毫秒级返图，`ctx.waitUntil()` 仍可稳定记录每次爬虫抓取。',
      },
    ],
  },
  {
    slug: 'wordpress',
    frameworkName: 'WordPress',
    badge: 'Official Plugin · AdSense & Cloudflare Safe',
    metaTitle: 'WordPress Privacy Analytics & AdSense IVT Plugin (Cloudflare Safe)',
    metaDescription:
      'Replace crashing PHP click blockers on WordPress with PrismUV: Cloudflare CF-Connecting-IP safe, Mediapartners-Google protected, <4KB script, zero 503 IP-API failures.',
    h1Title: 'WordPress Cookieless Analytics & Cloudflare-Safe AdSense IVT Protection Plugin',
    executiveSummary:
      'Install the lightweight official PrismUV WordPress plugin (`v1.0.0`) to track clean human visitors and AI search crawlers (`OAI-SearchBot`, `ClaudeBot`, `PerplexityBot`) while fixing two common WordPress AdSense plugin failures: Cloudflare proxy shared-IP false bans and synchronous IP-API 503 crashes.',
    setupTime: '2 minutes',
    downloadUrl: '/downloads/prismuv-analytics-adguard.zip',
    downloadLabel: 'Download prismuv-analytics-adguard.zip (v1.0.0 · WordPress 5.8+)',
    capabilities: [
      'Safely resolves Cloudflare CF-Connecting-IP / X-Forwarded-For without banning proxy IPs',
      'Never performs blocking synchronous PHP API calls on page load (zero 503 server spikes)',
      'Explicitly protects Mediapartners-Google and AdsBot-Google from suppression rules',
      'Optional non-blocking shutdown AI crawler telemetry (/t/edge) for OAI-SearchBot & ClaudeBot',
    ],
    steps: [
      {
        title: '1. Upload prismuv-analytics-adguard.zip inside WordPress Admin',
        detail:
          'Download the official ZIP package, navigate to Plugins -> Add New -> Upload Plugin inside wp-admin, and click Activate.',
        codeLabel: 'wp-admin -> Plugins -> Add New -> Upload Plugin',
        code: `# Or install via WP-CLI once uploaded to your server:
wp plugin install https://prismuv.com/downloads/prismuv-analytics-adguard.zip --activate`,
      },
      {
        title: '2. Enter your free Site ID in Settings -> PrismUV',
        detail:
          'Create a free account and Site ID on PrismUV, paste the Site ID into Settings -> PrismUV, choose Balanced AdGuard mode (300ms Fail-Open), and optionally add your AdSense ca-pub ID.',
        codeLabel: 'Resulting <head> output injected automatically on public pages',
        code: `<script src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js" defer data-adguard="balanced"></script>`,
      },
    ],
    pitfalls: [
      'Avoid stacking old PHP IP-counter AdSense blockers behind Cloudflare proxy: reading REMOTE_ADDR makes every visitor appear from the same Cloudflare node IP and hides ads sitewide.',
      'Exclude https://prismuv.com/s/*/prismuv.js and /_t/* from JS delay/combine plugins like WP Rocket Delay JS if you want pre-bid AdGuard checks running before AdSense initializes.',
      'Keep Mediapartners-Google and AdsBot-Google allowed in Cloudflare WAF and /robots.txt—check both instantly using https://prismuv.com/adsense-ivt-checker .',
    ],
    verifyCommand: `curl -sI https://yourdomain.com/ | grep -i cf-ray && curl -s https://yourdomain.com/ | grep -o "prismuv.js"`,
    faqs: [
      {
        qEn: 'How does PrismUV fix Cloudflare shared-IP false bans found in legacy AICP WordPress plugins?',
        qZh: 'PrismUV 插件如何避免类似老牌 WP 防点击插件在 Cloudflare 下的全站误封？',
        aEn: 'Instead of banning IP addresses in a local PHP transient based on `REMOTE_ADDR`, PrismUV resolves `CF-Connecting-IP` cleanly, scores WebDriver/honeypot/datacenter signals out-of-band, and enforces a 300ms Fail-Open check before ads render.',
        aZh: 'PrismUV 优先安全读取 `CF-Connecting-IP`，不靠本地 PHP 计数器粗暴封 IP，而是结合前端真实交互特征与 300ms 超时放行机制保护正常用户展示广告。',
      },
      {
        qEn: 'Will the WordPress plugin trigger PHP 503 timeouts when traffic spikes?',
        qZh: '高并发访问时，插件会像同步调用免费 IP 接口一样把 WordPress 拖垮报 503 吗？',
        aEn: 'No. Frontend telemetry runs strictly via async browser requests and optional AI crawler logging executes with `blocking: false` and a `1.0s` timeout after `fastcgi_finish_request()` flushes HTML.',
        aZh: '不会。前台追踪完全由浏览器异步延迟加载，可选的边缘爬虫上报也在 `fastcgi_finish_request()` 刷出响应后的非阻塞 `shutdown` 钩子以 `1.0s` 超时发出。',
      },
    ],
  },
  {
    slug: 'chrome-extension',
    frameworkName: 'Chrome Extension (GEO & AI Bot Checker)',
    badge: 'Browser Companion · Manifest V3 Extension',
    metaTitle: 'PrismUV Chrome Extension: Instant GEO & AI Crawler Audit',
    metaDescription:
      'Audit any live webpage from Chrome: inspect SSR words, JSON-LD Schema, /llms.txt, and OAI-SearchBot/ClaudeBot robots.txt rules in 1 click.',
    h1Title: 'PrismUV Chrome Extension: Live GEO Readiness & AI Crawler Checker',
    executiveSummary:
      'Inspect SEO & AI answer-engine readiness on any active browser tab in one click. Built strictly on Manifest V3 with minimal `activeTab` permission—zero background browsing tracking.',
    setupTime: '1 minute',
    downloadUrl: '/downloads/prismuv-chrome-geo-checker.zip',
    downloadLabel: 'Download prismuv-chrome-geo-checker.zip (Manifest V3)',
    capabilities: [
      'Inspects active DOM SSR word count, JSON-LD blocks, and og:image tags locally',
      'Fetches live 100-pt GEO readiness score, /llms.txt status, and OAI-SearchBot/ClaudeBot access',
      'Deep links directly into Full Sitemap GEO Audit and AdSense IVT Readiness Checker',
    ],
    steps: [
      {
        title: '1. Download & unpack the Manifest V3 Chrome bundle',
        detail:
          'Download prismuv-chrome-geo-checker.zip, unzip it locally, open chrome://extensions, toggle Developer mode ON, and click Load unpacked.',
        codeLabel: 'chrome://extensions -> Load unpacked',
        code: `unzip prismuv-chrome-geo-checker.zip -d prismuv-chrome-geo-checker`,
      },
      {
        title: '2. Click the PrismUV icon on any landing page or competitor URL',
        detail:
          'View instant local DOM metrics alongside live /robots.txt AI permissions and /llms.txt availability, then jump to the full AdSense or Sitemap checker if gaps appear.',
        codeLabel: 'Endpoint called on explicit popup click',
        code: `POST https://prismuv.com/v1/public/geo-audit`,
      },
    ],
    pitfalls: [
      'Browser internal tabs (chrome://, about:blank) do not expose webpage DOMs; navigate to any public http/https URL before clicking.',
    ],
    verifyCommand: `curl -s https://prismuv.com/downloads/prismuv-chrome-geo-checker.zip -I`,
    faqs: [
      {
        qEn: 'Does the Chrome extension track my browsing history in the background?',
        qZh: '安装这个浏览器扩展会后台收集我的浏览记录吗？',
        aEn: 'Never. It requests only `activeTab` + `scripting` on explicit icon click and sends zero URLs until you open the popup.',
        aZh: '绝不会。扩展仅使用 `activeTab` 最小权限，只有在你主动点击扩展图标时才读取当前页面并进行一次检测。',
      },
    ],
  },
  {
    slug: 'vercel',
    frameworkName: 'Vercel & Guarded Ad Pixels',
    badge: 'First-Party /_t Proxy · Vercel Rewrites + guardPixel()',
    metaTitle: 'Vercel First-Party /_t Analytics Proxy & guardPixel() Setup',
    metaDescription:
      'Serve PrismUV via Vercel /_t rewrites to stop 15-30% ad-blocker drops, log AI crawlers cleanly in Edge Middleware, and gate Meta/Google Ads pixels with guardPixel().',
    h1Title: 'Vercel First-Party /_t Proxy, AI Edge Telemetry & guardPixel() Conversion Gate',
    executiveSummary:
      'Eliminate third-party script blockers on Vercel in two steps using first-party `/_t/*` rewrites (`vercel.json`) paired with non-blocking Edge Middleware (`event.waitUntil`), then wrap Meta `fbq` or Google Ads `gtag` calls in `window.prismuv.guardPixel()` (300ms Fail-Open) so automated datacenter bots never pollute paid ad ROAS.',
    setupTime: '3 minutes',
    downloadUrl: '/downloads/prismuv-vercel-proxy.zip',
    downloadLabel: 'Download prismuv-vercel-proxy.zip (vercel.json + middleware.ts)',
    capabilities: [
      'Recovers 15-30% of sessions dropped by browser ad blockers via first-party `/_t/*` rewrites',
      'Logs `OAI-SearchBot`, `ClaudeBot`, `PerplexityBot` & `Mediapartners-Google` in Vercel Edge Middleware',
      'Protects Meta `fbq` & Google Ads `gtag` pixels via `window.prismuv.guardPixel()` within 300ms',
      'Fail-open guaranteed (`shadow` / `off` modes run pixel callbacks immediately with zero delay)',
    ],
    steps: [
      {
        title: '1. Route /_t/f.js and /_t/* cleanly via vercel.json rewrites',
        detail:
          'Add first-party rewrite rules in `vercel.json` so browsers load the ~4.3 KB gzip script and `/_t/v` IVT verdict check strictly from your own apex origin.',
        codeLabel: 'vercel.json',
        code: `{
  "rewrites": [
    { "source": "/_t/f.js", "destination": "https://prismuv.com/f.js" },
    { "source": "/_t/:path*", "destination": "https://prismuv.com/t/:path*" }
  ]
}`,
      },
      {
        title: '2. Gate Paid Conversion Pixels with window.prismuv.guardPixel()',
        detail:
          'Load `/_t/f.js` with `data-site="YOUR_SITE_ID"`, `data-endpoint="/_t"`, and `data-adguard="balanced"`, then wrap paid conversion triggers in `window.prismuv.guardPixel()` (strict 300ms Fail-Open timeout).',
        codeLabel: 'Client pixel gating (Meta / Google Ads safe)',
        code: `window.prismuv?.guardPixel?.(() => {
  window.fbq?.('track', 'Lead');
  window.gtag?.('event', 'conversion', { send_to: 'AW-XXXXXXXXX/YYYYYY' });
});`,
      },
    ],
    pitfalls: [
      'Exclude `/_t/` from `middleware.ts` matcher (`(?!_next/static|_next/image|favicon.ico|_t/)`) so Vercel Edge Middleware never runs redundant work on telemetry beacons.',
      'Pair Vercel Edge Middleware `PRISMUV_EDGE_SECRET` exclusively in Project Environment Variables (never prefix with `NEXT_PUBLIC_`).',
    ],
    verifyCommand: `curl -sI https://yourdomain.com/_t/f.js | head -n 5`,
    faqs: [
      {
        qEn: 'How does window.prismuv.guardPixel() prevent blocking real customer conversions?',
        qZh: '用 guardPixel() 包裹 Google Ads / Meta 转化像素会不会漏掉真人付费转化？',
        aEn: 'It enforces a strict `300ms` Fail-Open deadline and runs callbacks immediately in `off` or `shadow` modes. Only high-confidence automated datacenter/WebDriver bursts verified before the deadline are withheld.',
        aZh: '不会。在 `off`/`shadow` 档位会零等待直接放行，即使在严格模式下也强制执行 300ms 超时即放行（Fail-Open），仅阻断明确命中的自动化机房与无头脚本。',
      },
    ],
  },
];

export const INTEGRATION_GUIDES_BY_SLUG: Record<string, IntegrationGuideSpec> = Object.fromEntries(
  INTEGRATION_GUIDES.map((g) => [g.slug, g])
);
