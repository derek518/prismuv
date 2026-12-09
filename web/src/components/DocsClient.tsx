'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bot,
  Check,
  Code2,
  Copy,
  FileText,
  Languages,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Zap,
} from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useTheme } from '@/components/ThemeProvider';
import { useI18n } from '@/components/I18nProvider';
import {
  buildAiIntegrationPrompt,
  buildFrameworkSnippet,
  buildSingleJsLine,
  type FrameworkTab,
} from '@/lib/snippets';

const FRAMEWORK_TABS: { id: FrameworkTab; label: string }[] = [
  { id: 'html', label: '1-Line HTML' },
  { id: 'nextjs', label: 'Next.js App Router' },
  { id: 'worker', label: 'Cloudflare Worker' },
  { id: 'vite', label: 'Vite / React' },
  { id: 'astro', label: 'Astro' },
  { id: 'wordpress', label: 'WordPress' },
];

const MCP_TOOLS_SUMMARY = [
  ['list_sites', 'List active sites & AdGuard policies'],
  ['create_site', 'Register new site via write-scoped token'],
  ['get_fleet_overview', 'Multi-site human UV, purity & errors'],
  ['get_fleet_geo', 'Portfolio-wide country breakdown'],
  ['get_site_overview', 'Headline clean UV, bounce, conv & revenue'],
  ['get_realtime', '30m minute pulse & live streaming events'],
  ['get_geo_map', 'Country clean UV, AI crawls & bot blocks'],
  ['get_timeseries', 'Hourly/daily spectrum series + deploy pins'],
  ['get_pages_funnel', 'Page rank by dwell, scroll & goal conv'],
  ['get_breakdown', '18+ dims: UTM, AI ref, device, entry/exit'],
  ['list_funnels', 'Configured conversion funnels on site'],
  ['get_funnel_report', 'Step-by-step drop-off evaluation'],
  ['get_traffic_quality', 'Verdicts, bot signals & risky sessions'],
  ['get_ai_crawlers', 'Edge GPTBot/ClaudeBot crawls + AI refs'],
  ['get_js_errors', 'Release-grouped JS crashes + P75 Vitals'],
  ['get_adguard_simulation', 'Loose/Balanced/Strict AdSense simulation'],
  ['get_session_timeline', 'Chronological events & risk flags for session'],
  ['run_self_test', 'Infrastructure, scoring & handshake diagnostic'],
  ['run_geo_audit', 'Run 100-pt GEO citability & robots.txt audit'],
  ['get_geo_audits', 'List historical GEO audit scores & fixes'],
  ['list_keywords', 'List tracked keywords, volume, CPC & ranks'],
  ['add_keywords', 'Add target keywords for site monitoring'],
  ['check_keywords', 'Verify keyword coverage on live target pages'],
  ['pull_ranked_keywords', 'Pull ranked keywords via DataForSEO'],
  ['enrich_keywords_serp', 'Fetch volume, CPC, Google rank & PAA'],
  ['get_gsc_queries', 'Fetch synced Google Search Console queries'],
  ['generate_growth_plan', 'Synthesize P0-P2 optimization tasks & fix prompts'],
  ['list_growth_tasks', 'List Copilot work orders & Before/After deltas'],
  ['update_growth_task', 'Mark Copilot task applied with telemetry baseline'],
  ['generate_geo_assets', 'Generate llms.txt, llms-full.txt & JSON-LD'],
  ['get_revenue_summary', 'Verified Creem/Stripe revenue, refunds & RPV breakdown'],
  ['get_keyword_history', '30d/90d keyword rank & fit snapshots + releases'],
  ['get_geo_trend', 'Multi-day GEO citability score progression + releases'],
  ['run_sitemap_geo_audit', 'Batch crawl /sitemap.xml & rank worst GEO inner pages'],
  ['run_ai_citation_check', 'Probe Google AI Overview & ChatGPT Web brand citations (24h cached)'],
  ['get_ai_visibility_report', 'AI Share-of-Voice, competitors & 3rd-party sources'],
];

function CodeSlab({
  title,
  code,
  id,
  copied,
  onCopy,
}: {
  title: string;
  code: string;
  id: string;
  copied: string;
  onCopy: (id: string, text: string) => void;
}) {
  const { tr } = useI18n();
  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2 text-[12px]">
        <span className="font-mono font-medium text-[var(--ink-secondary)]">{title}</span>
        <button
          type="button"
          onClick={() => onCopy(id, code)}
          className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
        >
          {copied === id ? <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" /> : <Copy className="h-3.5 w-3.5" />}
          {copied === id ? tr('Copied', '已复制') : tr('Copy', '复制')}
        </button>
      </div>
      <pre tabIndex={0} className="overflow-x-auto bg-[#050914] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
        {code}
      </pre>
    </div>
  );
}

export function DocsClient() {
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, tr } = useI18n();
  const [siteId, setSiteId] = useState('your-site');
  const [origin, setOrigin] = useState('https://prismuv.com');
  const [tab, setTab] = useState<FrameworkTab>('html');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
  }, []);

  const copy = (id: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopied(id);
    setTimeout(() => setCopied(''), 1800);
  };

  const cleanSiteId = siteId.trim() || 'your-site-id';
  const base = origin.replace(/\/+$/, '');
  const singleLine = buildSingleJsLine({ siteId: cleanSiteId, origin: base });
  const activeSnippet = buildFrameworkSnippet(tab, {
    siteId: cleanSiteId,
    origin: base,
    adguardMode: 'shadow',
    releaseTag: 'v1.0.0',
  });
  const aiPrompt = buildAiIntegrationPrompt({
    siteId: cleanSiteId,
    origin: base,
    lang,
  });

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        prismuv: {
          command: 'npx',
          args: ['-y', 'prismuv-mcp'],
          env: {
            PRISMUV_API_URL: base,
            PRISMUV_TOKEN: 'prism_live_YOUR_TOKEN',
          },
        },
      },
    },
    null,
    2
  );

  const skillCmd = `mkdir -p .agents/skills/prismuv-analytics\ncurl -fsSL ${base}/docs/prismuv-skill.md -o .agents/skills/prismuv-analytics/SKILL.md`;

  const eventsSnippet = `// Track custom tool execution or signup conversion
window.prismuv?.('event', 'tool_run_success', { tool: 'image-compressor', format: 'webp' });

// Track paid purchase with USD revenue attribution
window.prismuv?.('event', 'pro_upgrade', { revenue: 19.0, plan: 'pro' });

// Identify logged-in user (optional)
window.prismuv?.('identify', 'user_123', { tier: 'pro' });

// Fail-Open AdGuard helper (optional custom slot guard)
const allowAds = window.__prismVerdict
  ? (window.__prismVerdict.shadow || window.__prismVerdict.allow_ads !== false)
  : true;`;

  const curlExample = `curl -H "Authorization: Bearer prism_live_YOUR_TOKEN" \\
  "${base}/v1/sites/${cleanSiteId}/overview?period=7d"

curl -H "Authorization: Bearer prism_live_YOUR_TOKEN" \\
  "${base}/v1/sites/${cleanSiteId}/export.csv?kind=pages&period=7d" -o pages.csv`;

  const toc = [
    ['#section-oneline', tr('0. 1-Line Single JS', '0. 一行单文件极简接入')],
    ['#section-sdk', tr('1. Framework Snippets', '1. 各框架接入指南')],
    ['#section-events', tr('2. Events & AdGuard', '2. 自定义事件与广告防护')],
    ['#section-api', tr('3. Open REST API', '3. 开放 REST API 接口')],
    ['#section-ai', tr('4. AI Prompt, MCP & Skill', '4. AI 工具、MCP 与 Skill')],
    ['#section-verify', tr('5. Verify & Diagnostics', '5. 自动连通性与体检')],
  ];

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#050914] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        {tr('Skip to main content', '跳到主要内容')}
      </a>
      {/* Left Sticky Marine Docs Rail */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[var(--rail-border)] bg-[#050914] p-5 text-[var(--rail-ink)] lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Link href="/" className="hover:opacity-90">
              <PrismMark size={24} variant="dark" />
            </Link>
          </div>

          <nav aria-label={tr('Documentation index', '文档目录')} className="space-y-1">
            <div className="mb-2 px-2 text-[12px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
              {tr('Documentation Index', '文档目录')}
            </div>
            {toc.map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="block rounded-md px-2.5 py-2 text-[13px] font-medium text-[var(--rail-muted)] hover:bg-white/5 hover:text-white"
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="space-y-1.5 border-t border-[var(--rail-border)] pt-4 text-[12px]">
            <div className="mb-1 px-2 font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
              {tr('Machine-Readable', 'AI 机器直读端点')}
            </div>
            <a href={`/s/${cleanSiteId}/prismuv.js`} className="block truncate rounded px-2.5 py-1.5 font-mono text-amber-300 hover:bg-white/5">/s/{cleanSiteId}/prismuv.js</a>
            <a href="/llms.txt" className="block rounded px-2.5 py-1.5 font-mono text-emerald-300 hover:bg-white/5">/llms.txt</a>
            <a href="/llms-full.txt" className="block rounded px-2.5 py-1.5 font-mono text-emerald-200 hover:bg-white/5">/llms-full.txt</a>
            <a href="/docs/prismuv-skill.md" className="block rounded px-2.5 py-1.5 font-mono text-sky-300 hover:bg-white/5">/docs/prismuv-skill.md</a>
            <a href="/docs/ai-integration.md" className="block rounded px-2.5 py-1.5 font-mono text-[#C8DDE0] hover:bg-white/5">/docs/ai-integration.md</a>
            <a href="/docs/api.md" className="block rounded px-2.5 py-1.5 font-mono text-[#C8DDE0] hover:bg-white/5">/docs/api.md</a>
            <a href="/openapi.json" className="block rounded px-2.5 py-1.5 font-mono text-[#C8DDE0] hover:bg-white/5">/openapi.json</a>
          </div>

          <div className="space-y-1.5 border-t border-[var(--rail-border)] pt-4 text-[12px]">
            <div className="mb-1 px-2 font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
              {tr('GEO & Benchmarks', 'GEO 工具与对比')}
            </div>
            <Link href="/geo-audit" className="block rounded px-2.5 py-1 text-emerald-300 hover:bg-white/5">
              {tr('Free GEO Audit Tool', '免费在线 GEO 体检')}
            </Link>
            <Link href="/ai-visibility" className="block rounded px-2.5 py-1 text-sky-300 hover:bg-white/5">
              {tr('AI Visibility Tracker', 'AI 引用可见性追踪')}
            </Link>
            <Link href="/vs/ga4" className="block rounded px-2.5 py-1 text-[#C8DDE0] hover:bg-white/5">
              {tr('PrismUV vs GA4', '对比 Google Analytics 4')}
            </Link>
            <Link href="/vs/plausible" className="block rounded px-2.5 py-1 text-[#C8DDE0] hover:bg-white/5">
              {tr('PrismUV vs Plausible', '对比 Plausible & Umami')}
            </Link>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--rail-border)] pt-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--rail-border)] bg-white/5 px-2.5 py-1.5 text-[12px] font-medium hover:bg-white/10"
            >
              <Languages className="h-3.5 w-3.5 text-emerald-400" />
              {lang === 'en' ? '中文' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--rail-border)] bg-white/5 px-2.5 py-1.5 text-[12px] font-medium hover:bg-white/10"
            >
              {theme === 'daylight' ? <Moon className="h-3.5 w-3.5 text-sky-400" /> : <Sun className="h-3.5 w-3.5 text-amber-400" />}
              {theme === 'daylight' ? tr('Dark', '暗房') : tr('Light', '白昼')}
            </button>
          </div>
          <Link href="/app" className="btn-emerald w-full text-[12.5px]">
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr('Back to Observatory', '返回控制台')}
          </Link>
        </div>
      </aside>

      {/* Main Reading Column */}
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 lg:hidden">
          <Link href="/" className="inline-flex min-h-[40px] items-center hover:opacity-90"><PrismMark size={22} /></Link>
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleLang} className="btn-secondary text-[12px]">
              {lang === 'en' ? '中文' : 'EN'}
            </button>
            <Link href="/app" className="btn-primary text-[12px]">{tr('App', '控制台')}</Link>
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-4xl space-y-12 px-4 py-8 sm:px-8 sm:py-12">
          <div>
            <h1 className="font-display text-[clamp(1.85rem,3vw,2.6rem)] font-bold text-[var(--ink-primary)]">
              {tr('PrismUV 1-Line Integration, API & MCP Analytics Docs', 'PrismUV 极简一行接入、开放 API 与 MCP 分析集成手册')}
            </h1>
            <p className="mt-3 max-w-[68ch] text-[15.5px] leading-relaxed text-[var(--ink-secondary)]">
              {tr(
                'Enter your Site ID below once to update every 1-line script tag, framework snippet, curl command, MCP analytics JSON, and AI agent analytics workflow.',
                '填好下方站点 Site ID，所有一行 JS 标签、框架示例、curl 命令、MCP JSON 与 AI Agent 分析指令都将实时同步生成。'
              )}
            </p>
          </div>

          {/* Interactive Snippet Variables Configurator */}
          <div className="panel grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label htmlFor="docs-site-id" className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                {tr('Target Site ID', '目标站点 Site ID')}
              </label>
              <input
                id="docs-site-id"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                placeholder="your-site"
                className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[13.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--spec-human)]"
              />
            </div>
            <div>
              <label htmlFor="docs-origin" className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                {tr('PrismUV Host Origin', 'PrismUV 服务端地址')}
              </label>
              <input
                id="docs-origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[13.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--spec-human)]"
              />
            </div>
          </div>

          {/* SECTION 0: FASTEST 1-LINE JS */}
          <section id="section-oneline" className="prism-frame">
            <div className="prism-frame-inner space-y-4 p-5 text-[#EEF6F5] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-[#10F5A0]" />
                  <h2 className="font-display text-[1.35rem] font-bold text-white">
                    {tr('Simplest Setup: Just 1 Single JS File', '最简接码：只需要这一行单文件 JS')}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copy('one-line-top', singleLine)}
                    className="btn-emerald text-[12px]"
                  >
                    {copied === 'one-line-top' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied === 'one-line-top' ? tr('Copied Tag', '已复制代码') : tr('Copy 1-Line JS', '复制一行 JS')}
                  </button>
                  <button
                    type="button"
                    onClick={() => copy('one-line-ai', aiPrompt)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-white/15"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" />
                    {copied === 'one-line-ai' ? tr('Copied Prompt', '已复制 AI 指令') : tr('Copy AI Prompt', '复制给 AI 自动接入')}
                  </button>
                </div>
              </div>

              <p className="text-[13.5px] text-[#9DB5BC]">
                {tr(
                  '/s/{site_id}/prismuv.js embeds your site ID, endpoint URL, AdGuard mode, and <4KB tracker inside one standalone script (legacy /p/{site_id}.js also supported).',
                  '/s/{site_id}/prismuv.js 已自动内置站号、API 上报路径、AdGuard 策略与不到 4KB 的探针代码（兼容旧路径 /p/{site_id}.js），直接粘贴进网页即可运行。'
                )}
              </p>

              <pre tabIndex={0} className="overflow-x-auto rounded-lg border border-white/10 bg-[#04070E] p-4 font-mono text-[13px] text-[#10F5A0]">
                {singleLine}
              </pre>
            </div>
          </section>

          {/* SECTION 1: FRAMEWORK SNIPPETS */}
          <section id="section-sdk" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Code2 className="h-5 w-5 text-[var(--spec-human)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('Framework Integration Templates', '主流技术栈接码模板')}
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FRAMEWORK_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] rounded-md px-3.5 py-2 text-[12.5px] font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <CodeSlab
              id="fw-slab"
              title={`${FRAMEWORK_TABS.find((x) => x.id === tab)?.label} — site=${cleanSiteId}`}
              code={activeSnippet}
              copied={copied}
              onCopy={copy}
            />
          </section>

          {/* SECTION 2: EVENTS & ADGUARD */}
          <section id="section-events" className="space-y-4 border-t border-[var(--border-hairline)] pt-10">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[var(--spec-human)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('Custom Conversions, Revenue Goals & Fail-Open AdGuard', '自定义转化、收入事件与 Fail-Open 广告保护')}
              </h2>
            </div>
            <CodeSlab id="events-slab" title="window.prismuv(...) & __prismVerdict" code={eventsSnippet} copied={copied} onCopy={copy} />
          </section>

          {/* SECTION 3: REST API */}
          <section id="section-api" className="space-y-4 border-t border-[var(--border-hairline)] pt-10">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-[var(--spec-crawler)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('Open REST API & CSV Exports', '开放 REST API 与 CSV 导出')}
              </h2>
            </div>
            <CodeSlab id="curl-slab" title="REST API v1 + CSV Export" code={curlExample} copied={copied} onCopy={copy} />
            <div className="flex flex-wrap gap-2.5 text-[13px]">
              <a href="/openapi.json" className="btn-secondary">OpenAPI JSON</a>
              <a href="/docs/api.md" className="btn-secondary">Markdown API Reference (/docs/api.md)</a>
            </div>
          </section>

          {/* SECTION 4: AI PROMPT, MCP & SKILL */}
          <section id="section-ai" className="space-y-5 border-t border-[var(--border-hairline)] pt-10">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-[var(--spec-human)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('AI Agent Analytics, MCP Server & Official Skill', 'AI Agent 分析、MCP Server 与官方 Skill')}
              </h2>
            </div>
            <p className="max-w-[70ch] text-[14px] text-[var(--ink-secondary)]">
              {tr(
                'Run live MCP analytics and AI agent analytics directly inside Claude Code, Cursor, Windsurf, or OpenAI Codex CLI — inspect clean human UV, run 50-page Sitemap GEO audits, query AI citations, and apply Growth Copilot fixes from your editor.',
                '直接在 Claude Code、Cursor、Windsurf 或 Codex 中运行 MCP 分析与 AI Agent 站点诊断：一键查真实 UV、跑 50 页全站 GEO 体检、看 AI 引用与营收转化。'
              )}
            </p>

            <div className="panel min-w-0 space-y-4 overflow-hidden p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
                    {tr('One-Shot AI Integration Prompt (Claude Code / Cursor / Codex)', 'AI 自动埋点一键提示词')}
                  </h3>
                </div>
                <button type="button" onClick={() => copy('ai-prompt', aiPrompt)} className="btn-primary text-[12.5px]">
                  {copied === 'ai-prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'ai-prompt' ? tr('Copied Prompt', '已复制指令') : tr('Copy AI Prompt', '一键复制 AI 指令')}
                </button>
              </div>
              <pre tabIndex={0} className="overflow-x-auto whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 font-mono text-[12.5px] leading-relaxed text-[var(--ink-primary)]">
                {aiPrompt}
              </pre>
            </div>

            <CodeSlab
              id="skill-cmd"
              title={tr('Install Official PrismUV SKILL.md into Any Project', '将 PrismUV Agent Skill 安装到本地项目')}
              code={skillCmd}
              copied={copied}
              onCopy={copy}
            />

            <CodeSlab
              id="mcp-slab"
              title="prismuv-mcp (Claude Code / Cursor / OpenAI Codex CLI)"
              code={mcpJson}
              copied={copied}
              onCopy={copy}
            />

            <div className="panel overflow-hidden">
              <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3 text-[13px] font-semibold">
                <Bot className="h-4 w-4 text-[var(--spec-crawler)]" />
                <span>{tr('Included MCP Tools (36 Tools)', '内置 36 个 MCP 观测与诊断工具')}</span>
              </div>
              <div className="grid divide-y divide-[var(--border-hairline)] sm:grid-cols-2 sm:divide-x">
                {MCP_TOOLS_SUMMARY.map(([name, desc]) => (
                  <div key={name} className="px-4 py-2.5 text-[12.5px]">
                    <div className="font-mono font-semibold text-[var(--spec-human)]">{name}</div>
                    <div className="text-[var(--ink-secondary)]">{desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* SECTION 5: VERIFICATION */}
          <section id="section-verify" className="space-y-4 border-t border-[var(--border-hairline)] pt-10">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-5 w-5 text-[var(--spec-human)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('Built-in Self-Diagnostics & Live Verification', '傻瓜式自动体检与实时验收')}
              </h2>
            </div>
            <div className="panel divide-y divide-[var(--border-hairline)] p-5 text-[14px]">
              <div className="pb-3">
                <span className="font-semibold text-[var(--ink-primary)]">1. {tr('6-Point Infrastructure Self-Test', '一键六维基础设施体检')}</span>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  {tr(
                    'Click Run Self-Test inside any Site Observatory -> Install & Export tab to verify PostgreSQL, monthly partitioning, IVT scoring, GEO classification, <4KB SDK bundle, and handshake connectivity.',
                    '在任意站点控制面板的 Install & Export 标签中点击“运行一键体检”，自动校验数据库、月度分区、三层反爬、GEO 识别与事件连通状态。'
                  )}
                </p>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-[var(--ink-primary)]">2. {tr('Live HTML Tag & SDK Bundle Verifier', '在线实时 HTML 标签与真实 SDK 验真器')}</span>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  {tr(
                    'Enter any production URL and click Verify Tag to detect `/s/{site_id}/prismuv.js`, `/prismuv.js`, `/_t/f.js`, or legacy `/p/{site_id}.js`, fetch the served SDK bundle, and reject Cloudflare Worker fail_open stubs.',
                    '填入正式环境网址点击扫描，服务端将自动检测网页中的 `/s/{site_id}/prismuv.js`、`/prismuv.js`、`/_t/f.js` 或旧版 `/p/{site_id}.js`，并实际拉取脚本文件拦截 Worker fail_open 降级空桩。'
                  )}
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
