import type { PrismLang } from '@/components/I18nProvider';

export type FrameworkTab = 'html' | 'nextjs' | 'worker' | 'vite' | 'astro' | 'wordpress';

export interface SnippetOptions {
  siteId: string;
  origin: string;
  adguardMode?: string;
  releaseTag?: string;
  useProxy?: boolean;
}

export function buildHeadTag(opts: SnippetOptions): string {
  const base = opts.origin.replace(/\/+$/, '');
  const src = opts.useProxy ? '/_t/f.js' : `${base}/f.js`;
  const api = opts.useProxy ? '/_t' : `${base}/t`;
  const mode = opts.adguardMode || 'shadow';
  const rel = opts.releaseTag || 'v1.0.0';
  return `<script>(function(q){window.__eq=q;addEventListener('error',function(e){if(!e.target||e.target===window)q.push(['e',e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack])});addEventListener('unhandledrejection',function(e){q.push(['r',e.reason])})})([]);window.pvuv=window.pvuv||function(){(window.pvuv.q=window.pvuv.q||[]).push(arguments)}</script>
<script defer src="${src}" data-site="${opts.siteId}" data-api="${api}" data-release="${rel}" data-adguard="${mode}"></script>`;
}

export function buildFrameworkSnippet(tab: FrameworkTab, opts: SnippetOptions): string {
  const base = opts.origin.replace(/\/+$/, '');
  const rel = opts.releaseTag || 'v1.0.0';
  const mode = opts.adguardMode || 'shadow';

  switch (tab) {
    case 'html':
      return buildHeadTag(opts);

    case 'nextjs':
      return `// app/layout.tsx (Next.js App Router)
import Script from 'next/script';

const ERROR_STUB = [
  '(function(q){window.__eq=q;',
  'addEventListener("error",function(e){if(!e.target||e.target===window)q.push(["e",e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack])});',
  'addEventListener("unhandledrejection",function(e){q.push(["r",e.reason])})})([]);',
  'window.pvuv=window.pvuv||function(){(window.pvuv.q=window.pvuv.q||[]).push(arguments)};',
].join('');

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: ERROR_STUB }} />
        <Script
          src="${opts.useProxy ? '/_t/f.js' : `${base}/f.js`}"
          strategy="afterInteractive"
          data-site="${opts.siteId}"
          data-api="${opts.useProxy ? '/_t' : `${base}/t`}"
          data-release={process.env.NEXT_PUBLIC_RELEASE_SHA || '${rel}'}
          data-adguard="${mode}"
        />
      </head>
      <body>{children}</body>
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
      const target = url.pathname === '/_t/f.js' ? \`\${upstream}/f.js\` : \`\${upstream}/t/\${url.pathname.slice(4)}\`;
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
      return `<!-- index.html (Vite / React / Vue SPA) — SPA routes auto-tracked -->
<head>
  ${buildHeadTag(opts).split('\n').join('\n  ')}
</head>

// src/lib/analytics.ts
export function trackGoal(name: string, props?: Record<string, unknown>) {
  (window as unknown as { pvuv?: (...a: unknown[]) => void }).pvuv?.('event', name, props || {});
}`;

    case 'astro':
      return `---
// src/layouts/BaseLayout.astro
---
<html lang="en">
  <head>
    <script is:inline>(function(q){window.__eq=q;addEventListener('error',function(e){if(!e.target||e.target===window)q.push(['e',e.message,e.filename,e.lineno,e.colno,e.error&&e.error.stack])});addEventListener('unhandledrejection',function(e){q.push(['r',e.reason])})})([]);window.pvuv=window.pvuv||function(){(window.pvuv.q=window.pvuv.q||[]).push(arguments)}</script>
    <script is:inline defer src="${base}/f.js" data-site="${opts.siteId}" data-api="${base}/t" data-release="${rel}" data-adguard="${mode}"></script>
  </head>
  <body><slot /></body>
</html>`;

    case 'wordpress':
      return `<?php
// functions.php — Inject PrismUV header telemetry across all public pages
add_action('wp_head', function () {
  if (is_admin()) return;
  ?>
  ${buildHeadTag(opts).split('\n').join('\n  ')}
  <?php
});`;
  }
}

export function buildAiIntegrationPrompt(opts: { siteId: string; origin: string; lang: PrismLang }): string {
  const base = opts.origin.replace(/\/+$/, '');
  if (opts.lang === 'zh') {
    return `请先读取并遵循 PrismUV 官方 Skill 文档：${base}/docs/prismuv-skill.md （以及 OpenAPI ${base}/docs/api.md）。
任务要求：
1. 在项目根布局的 <head> 中植入 PrismUV 早期错误捕获脚本 (window.__eq + window.pvuv) 以及 <script defer src="${base}/f.js" data-site="${opts.siteId}" data-api="${base}/t" data-adguard="shadow">；若本项目使用 Cloudflare Workers，优先配置 /_t/* 第一方代理路径。
2. 在核心用户转化动作成功时调用 window.pvuv?.('event', 'tool_run_success', { ... })；购买事件附带 revenue 字段。
3. 保证广告组件采用 Fail-Open 模式（300ms 超时或阴影模式默认展示广告）。
4. 完成后运行项目构建与静态检查，确保零 TypeScript/构建报错。`;
  }
  return `Read and follow the official PrismUV Agent Skill at ${base}/docs/prismuv-skill.md (and API docs at ${base}/docs/api.md).
Tasks:
1. Add the inline window.__eq + window.pvuv stub and <script defer src="${base}/f.js" data-site="${opts.siteId}" data-api="${base}/t" data-adguard="shadow"> into our root <head> (or configure first-party /_t/* proxy if Cloudflare Workers is present).
2. Fire window.pvuv?.('event', 'tool_run_success', { ... }) on primary conversions (include { revenue } in USD for paid conversions).
3. Ensure any AdSense / SafeAdSlot guards remain strictly Fail-Open on timeout or shadow policy.
4. Run typecheck and build afterwards to verify zero errors.`;
}
