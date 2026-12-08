import type { PrismLang } from '@/components/I18nProvider';

export type FrameworkTab = 'html' | 'nextjs' | 'worker' | 'vite' | 'astro' | 'wordpress';

export interface SnippetOptions {
  siteId: string;
  origin: string;
  adguardMode?: string;
  releaseTag?: string;
  useProxy?: boolean;
}

export function buildSingleJsLine(opts: { siteId: string; origin: string; useProxy?: boolean }): string {
  const base = opts.origin.replace(/\/+$/, '');
  const src = opts.useProxy ? '/_t/f.js' : `${base}/s/${opts.siteId}/prismuv.js`;
  return opts.useProxy
    ? `<script defer src="/_t/f.js" data-site="${opts.siteId}" data-api="/_t" data-adguard="shadow"></script>`
    : `<script defer src="${src}"></script>`;
}

export function buildHeadTag(opts: SnippetOptions): string {
  return buildSingleJsLine(opts);
}

export function buildFrameworkSnippet(tab: FrameworkTab, opts: SnippetOptions): string {
  const base = opts.origin.replace(/\/+$/, '');
  const rel = opts.releaseTag || 'v1.0.0';
  const mode = opts.adguardMode || 'shadow';
  const singleSrc = `${base}/s/${opts.siteId}/prismuv.js`;

  switch (tab) {
    case 'html':
      return `<!-- 只需这一行 JS 文件，粘贴到 <head> 即可开箱采集 + 广告守护 + 崩溃监听 -->
<script defer src="${singleSrc}"></script>

<!-- 可选：如需自定义发布版本号或覆盖默认策略，加对应 data-* 属性即可 -->
<!-- <script defer src="${singleSrc}" data-release="${rel}" data-adguard="${mode}"></script> -->`;

    case 'nextjs':
      return `// app/layout.tsx (Next.js App Router — 单文件一行接入)
import Script from 'next/script';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script src="${singleSrc}" strategy="afterInteractive" />
      </body>
    </html>
  );
}`;

    case 'worker':
      return `// Cloudflare Worker first-party /_t proxy + Edge AI Crawler radar
// 1. wrangler.jsonc: "vars": { "PRISMUV_UPSTREAM": "${base}" }
// 2. Secret sync: npx wrangler secret put PRISMUV_EDGE_SECRET (copy this site's secret from Site Credentials above)
// 3. HTML tag: <script defer src="/_t/f.js" data-site="${opts.siteId}" data-api="/_t" data-adguard="${mode}"></script>
// Note: Proxy /_t/f.js -> \${upstream}/f.js (not /s/.../prismuv.js) so data-api="/_t" is respected.
// If PRISMUV_UPSTREAM is empty, the Worker falls back to a fail_open stub; verify with:
//   curl -i https://YOUR_DOMAIN/_t/f.js  (must be ~8KB live SDK, NOT mode:'fail_open')
export default {
  async fetch(request: Request, env: { PRISMUV_UPSTREAM?: string; PRISMUV_EDGE_SECRET?: string }, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const upstream = (env.PRISMUV_UPSTREAM || '').trim().replace(/\\/+$/, '');

    if (url.pathname.startsWith('/_t/')) {
      if (!upstream) {
        if (url.pathname === '/_t/f.js') {
          return new Response(
            "window.prismuv=window.prismuv||function(){};window.prismuv.isValidTraffic=function(){return true};window.prismuv.track=function(){};window.__prismVerdict={verdict:'clean',allow_ads:true,mode:'fail_open'};",
            { status: 200, headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' } }
          );
        }
        return new Response(null, { status: 204 });
      }
      const target = url.pathname === '/_t/f.js' ? \`\${upstream}/f.js\` : \`\${upstream}/t\${url.pathname.slice(3)}\`;
      const hdrs = new Headers();
      for (const k of ['content-type', 'user-agent', 'origin', 'referer', 'sec-fetch-site']) {
        const v = request.headers.get(k);
        if (v !== null) hdrs.set(k, v);
      }
      if (request.cf?.country) hdrs.set('x-prism-country', String(request.cf.country));
      if (request.cf?.region) hdrs.set('x-prism-region', String(request.cf.region));
      if (request.cf?.city) hdrs.set('x-prism-city', String(request.cf.city));
      if (request.cf?.asn) hdrs.set('x-prism-asn', String(request.cf.asn));
      if (request.cf?.asOrganization) hdrs.set('x-prism-asn-org', String(request.cf.asOrganization));
      const ip = request.headers.get('cf-connecting-ip');
      if (ip) hdrs.set('x-prism-client-ip', ip);
      if (env.PRISMUV_EDGE_SECRET) hdrs.set('x-prism-edge-secret', env.PRISMUV_EDGE_SECRET);

      if (url.pathname === '/_t/v') {
        try {
          return await fetch(target, { method: 'POST', headers: hdrs, body: request.body, signal: AbortSignal.timeout(350) });
        } catch {
          return Response.json({ allow_ads: true, shadow: true, verdict: 'clean', score: 0 });
        }
      }
      return fetch(target, { method: request.method, headers: hdrs, body: request.method === 'GET' ? undefined : request.body });
    }

    const ua = request.headers.get('user-agent') || '';
    if (upstream && /(GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Googlebot|Bingbot)/i.test(ua)) {
      ctx.waitUntil(
        fetch(\`\${upstream}/t/edge\`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-prism-edge-secret': env.PRISMUV_EDGE_SECRET || '' },
          body: JSON.stringify({
            site_id: '${opts.siteId}',
            path: url.pathname,
            ua,
            country: request.cf?.country,
            asn: request.cf?.asn,
            asn_org: request.cf?.asOrganization,
            ip: request.headers.get('cf-connecting-ip') || '',
          }),
        }).catch(() => {})
      );
    }
    return fetch(request);
  },
};`;

    case 'vite':
      return `<!-- index.html (Vite / React / Vue SPA — 自动监听路由切换) -->
<head>
  <script defer src="${singleSrc}"></script>
</head>

// src/lib/analytics.ts（可选业务事件上报）
export function trackGoal(name: string, props?: Record<string, unknown>) {
  (window as unknown as { prismuv?: (...a: unknown[]) => void }).prismuv?.('event', name, props || {});
}`;

    case 'astro':
      return `---
// src/layouts/BaseLayout.astro
---
<html lang="en">
  <head>
    <script is:inline defer src="${singleSrc}"></script>
  </head>
  <body><slot /></body>
</html>`;

    case 'wordpress':
      return `<?php
// functions.php — 在全部公开页面注入 PrismUV 单文件脚本
add_action('wp_head', function () {
  if (is_admin()) return;
  echo '<script defer src="${singleSrc}"></script>' . "\\n";
});`;
  }
}

export function buildAiIntegrationPrompt(opts: { siteId: string; origin: string; lang: PrismLang }): string {
  const base = opts.origin.replace(/\/+$/, '');
  const jsUrl = `${base}/s/${opts.siteId}/prismuv.js`;
  if (opts.lang === 'zh') {
    return `只需一行 JS 即可接入 PrismUV（站点 ID: PUBLIC_PRISMUV_SITE_ID=${opts.siteId}；完整文档见 ${base}/docs/prismuv-skill.md）：
1. 在项目根布局（HTML <head> 或 Next.js RootLayout）中加入这一行单文件脚本：
   <script defer src="${jsUrl}"></script>
2. 在核心转化成功回调处（如工具执行完成、提交订单）触发 window.prismuv?.('event', 'tool_run_success')；付费事件附带 { revenue }。
3. 保持所有广告组件 Fail-Open（300ms 超时或 Shadow 策略下默认展示）；若部署服务端 /_t/edge 边缘 AI 爬虫转发，请在服务端环境变量配置 PRISMUV_EDGE_SECRET（从 Install & Export -> 站点凭证 复制）。完成后构建并调用 POST /v1/sites/${opts.siteId}/verify-install 验真。`;
  }
  return `Integrate PrismUV in 1 line (PUBLIC_PRISMUV_SITE_ID=${opts.siteId}; full specification at ${base}/docs/prismuv-skill.md):
1. Add this single pre-configured script to the root layout (<head> or Next.js RootLayout):
   <script defer src="${jsUrl}"></script>
2. Fire window.prismuv?.('event', 'tool_run_success') on primary conversion callbacks (include { revenue } in USD for paid actions).
3. Keep any ad slot rendering Fail-Open; if forwarding AI crawlers via server-side /_t/edge, set PRISMUV_EDGE_SECRET in server env using this site's Edge Ingest Secret from Install & Export -> Site Credentials. Run build, then verify live delivery via POST /v1/sites/${opts.siteId}/verify-install.`;
}
