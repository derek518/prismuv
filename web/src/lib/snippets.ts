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
export default {
  async fetch(request: Request, env: { PRISMUV_ORIGIN?: string; PRISMUV_EDGE_SECRET?: string }, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const upstream = (env.PRISMUV_ORIGIN || '${base}').replace(/\\/+$/, '');

    if (url.pathname.startsWith('/_t/')) {
      const target = url.pathname === '/_t/f.js' ? \`\${upstream}/s/${opts.siteId}/prismuv.js\` : \`\${upstream}/t/\${url.pathname.slice(4)}\`;
      const hdrs = new Headers(request.headers);
      hdrs.set('X-Prism-Real-Country', (request.cf?.country as string) || '');
      hdrs.set('X-Prism-ASN', String(request.cf?.asn || ''));
      hdrs.set('X-Prism-ASN-Org', String(request.cf?.asOrganization || ''));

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
    if (/(GPTBot|OAI-SearchBot|ClaudeBot|PerplexityBot|Googlebot|Bingbot)/i.test(ua)) {
      ctx.waitUntil(
        fetch(\`\${upstream}/t/edge\`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-prism-edge-secret': env.PRISMUV_EDGE_SECRET || '' },
          body: JSON.stringify({ site_id: '${opts.siteId}', path: url.pathname, ua, country: request.cf?.country }),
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
  (window as unknown as { pvuv?: (...a: unknown[]) => void }).pvuv?.('event', name, props || {});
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
    return `只需一行 JS 即可接入 PrismUV（完整文档与规则见 ${base}/docs/prismuv-skill.md）：
1. 在项目根布局（HTML <head> 或 Next.js RootLayout）中加入这一行单文件脚本：
   <script defer src="${jsUrl}"></script>
2. 在核心转化成功回调处（如工具执行完成、提交订单）触发 window.pvuv?.('event', 'tool_run_success')；付费事件附带 { revenue }。
3. 保持所有广告组件 Fail-Open（300ms 超时或 Shadow 策略下默认展示），完成后运行构建验证零报错。`;
  }
  return `Integrate PrismUV in 1 line (full specification at ${base}/docs/prismuv-skill.md):
1. Add this single pre-configured script to the root layout (<head> or Next.js RootLayout):
   <script defer src="${jsUrl}"></script>
2. Fire window.pvuv?.('event', 'tool_run_success') on primary conversion callbacks (include { revenue } in USD for paid actions).
3. Keep any ad slot rendering Fail-Open, then run typecheck and build to verify zero errors.`;
}
