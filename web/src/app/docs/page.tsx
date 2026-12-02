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
} from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useTheme } from '@/components/ThemeProvider';
import { useI18n } from '@/components/I18nProvider';
import {
  buildAiIntegrationPrompt,
  buildFrameworkSnippet,
  type FrameworkTab,
} from '@/lib/snippets';

const FRAMEWORK_TABS: { id: FrameworkTab; label: string }[] = [
  { id: 'html', label: 'HTML <head>' },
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
  ['get_breakdown', '14+ dims: UTM, AI ref, device, entry/exit'],
  ['list_funnels', 'Configured conversion funnels on site'],
  ['get_funnel_report', 'Step-by-step drop-off evaluation'],
  ['get_traffic_quality', 'Verdicts, bot signals & risky sessions'],
  ['get_ai_crawlers', 'Edge GPTBot/ClaudeBot crawls + AI refs'],
  ['get_js_errors', 'Release-grouped JS crashes + P75 Vitals'],
  ['get_adguard_simulation', 'Loose/Balanced/Strict AdSense simulation'],
  ['get_session_timeline', 'Chronological events & risk flags for session'],
  ['run_self_test', '6-point infra, scoring & handshake diagnostic'],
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
      <pre className="overflow-x-auto bg-[#040A14] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
        {code}
      </pre>
    </div>
  );
}

export default function DocsPortalPage() {
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, tr } = useI18n();
  const [siteId, setSiteId] = useState('lokadrop');
  const [origin, setOrigin] = useState('https://prismuv.example.com');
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

  const base = origin.replace(/\/+$/, '');
  const activeSnippet = buildFrameworkSnippet(tab, {
    siteId: siteId.trim() || 'your-site-id',
    origin: base,
    adguardMode: 'shadow',
    releaseTag: 'v1.0.0',
  });
  const aiPrompt = buildAiIntegrationPrompt({
    siteId: siteId.trim() || 'your-site-id',
    origin: base,
    lang,
  });

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        prismuv: {
          command: 'node',
          args: ['/ABS/PATH/TO/prismuv/mcp/index.mjs'],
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

  const eventsSnippet = `// Track tool run conversion or signup
window.pvuv?.('event', 'tool_run_success', {
  tool: 'image-compressor',
  output_format: 'webp'
});

// Track paid checkout with USD revenue goal attribution
window.pvuv?.('event', 'pro_upgrade', { revenue: 19.0, plan: 'pro' });

// Identify logged-in user (optional)
window.pvuv?.('identify', 'user_123', { tier: 'pro' });

// Safe AdSense Fail-Open rendering check
const allowAds = window.__prismVerdict
  ? (window.__prismVerdict.shadow || window.__prismVerdict.allow_ads !== false)
  : true;`;

  const curlExample = `# Create a read or write token under Settings -> API Tokens
curl -H "Authorization: Bearer prism_live_YOUR_TOKEN" \\
  "${base}/v1/sites/${siteId.trim() || 'lokadrop'}/overview?period=7d"

# Export CSV telemetry report directly
curl -H "Authorization: Bearer prism_live_YOUR_TOKEN" \\
  "${base}/v1/sites/${siteId.trim() || 'lokadrop'}/export.csv?kind=pages&period=7d" -o pages.csv`;

  const toc = [
    ['#section-sdk', tr('1. 30s SDK Integration', '1. 30秒框架接码')],
    ['#section-events', tr('2. Events & AdGuard', '2. 自定义事件与广告防护')],
    ['#section-api', tr('3. Open REST API', '3. 开放 REST API 接口')],
    ['#section-ai', tr('4. AI Prompt, MCP & Skill', '4. AI 工具、MCP 与 Skill')],
    ['#section-verify', tr('5. Verify & Diagnostics', '5. 自动连通性与体检')],
  ];

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Left Sticky Marine Docs Rail */}
      <aside className="hidden w-68 shrink-0 flex-col justify-between border-r border-[var(--rail-border)] bg-[var(--rail-bg)] p-5 text-[var(--rail-ink)] lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Link href="/" className="hover:opacity-90">
              <PrismMark size={24} variant="dark" />
            </Link>
          </div>

          <div className="space-y-1">
            <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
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
          </div>

          <div className="space-y-1.5 border-t border-[var(--rail-border)] pt-4 text-[12px]">
            <div className="mb-1 px-2 font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
              {tr('Machine-Readable', 'AI 机器直读端点')}
            </div>
            <a href="/llms.txt" className="block rounded px-2.5 py-1.5 font-mono text-emerald-300 hover:bg-white/5">/llms.txt</a>
            <a href="/docs/prismuv-skill.md" className="block rounded px-2.5 py-1.5 font-mono text-sky-300 hover:bg-white/5">/docs/prismuv-skill.md</a>
            <a href="/docs/ai-integration.md" className="block rounded px-2.5 py-1.5 font-mono text-[#C8DDE0] hover:bg-white/5">/docs/ai-integration.md</a>
            <a href="/docs/api.md" className="block rounded px-2.5 py-1.5 font-mono text-[#C8DDE0] hover:bg-white/5">/docs/api.md</a>
            <a href="/openapi.json" className="block rounded px-2.5 py-1.5 font-mono text-[#C8DDE0] hover:bg-white/5">/openapi.json</a>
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
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 lg:hidden">
          <Link href="/"><PrismMark size={22} /></Link>
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleLang} className="btn-secondary text-[12px]">
              {lang === 'en' ? '中文' : 'EN'}
            </button>
            <Link href="/app" className="btn-primary text-[12px]">{tr('App', '控制台')}</Link>
          </div>
        </header>

        <main className="mx-auto max-w-4xl space-y-12 px-4 py-8 sm:px-8 sm:py-12">
          <div>
            <h1 className="font-display text-[clamp(1.85rem,3vw,2.6rem)] font-bold text-[var(--ink-primary)]">
              {tr('PrismUV User, Developer & AI Integration Guide', 'PrismUV 用户接入、开放 API 与 AI Agent 集成手册')}
            </h1>
            <p className="mt-3 max-w-[68ch] text-[15.5px] leading-relaxed text-[var(--ink-secondary)]">
              {tr(
                'Configure your target Site ID once below — every framework snippet, curl command, MCP configuration, and One-Shot AI Prompt adapts automatically.',
                '在下方填好您的 Site ID 后，本页面所有框架代码、API 调试命令、MCP 配置以及 AI 一键提示词都会自动替换并可直接复制使用。'
              )}
            </p>
          </div>

          {/* Interactive Snippet Variables Configurator */}
          <div className="panel grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                {tr('Target Site ID', '目标站点 Site ID')}
              </label>
              <input
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                placeholder="lokadrop"
                className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[13.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--spec-human)]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                {tr('PrismUV Host Origin', 'PrismUV 服务端地址')}
              </label>
              <input
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[13.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--spec-human)]"
              />
            </div>
          </div>

          {/* SECTION 1: 30s SDK */}
          <section id="section-sdk" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Code2 className="h-5 w-5 text-[var(--spec-human)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('30-Second Framework Integration', '30 秒各框架极速接码')}
              </h2>
            </div>
            <p className="max-w-[68ch] text-[14.5px] text-[var(--ink-secondary)]">
              {tr(
                'Choose your framework tab below. Always keep both the tiny window.__eq + window.pvuv stub and the deferred f.js tag so synchronous errors are queued even before f.js loads.',
                '选择您使用的技术栈标签页。建议同时保留轻量的早期 window.__eq / window.pvuv 内联桩函数与 f.js 脚本，确保首屏加载阶段的任何 JS 崩溃也能被完整捕获。'
              )}
            </p>

            <div className="flex flex-wrap gap-1.5">
              {FRAMEWORK_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-[#071A21] text-white'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <CodeSlab
              id="fw-slab"
              title={`${FRAMEWORK_TABS.find((x) => x.id === tab)?.label} — site=${siteId}`}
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
            <p className="max-w-[68ch] text-[14.5px] text-[var(--ink-secondary)]">
              {tr(
                'Call window.pvuv() anywhere in client code to track tool executions, file exports, signups, or revenue. AdGuard runs in under 300ms and guarantees fail-open ad delivery.',
                '可在任意按钮点击或工具运行成功回调中调用 window.pvuv() 上报自定义事件与收入；SafeAdSlot 配合 Fail-Open 策略确保绝不误杀正常人类用户的广告展现。'
              )}
            </p>
            <CodeSlab
              id="events-slab"
              title="window.pvuv(...) & __prismVerdict"
              code={eventsSnippet}
              copied={copied}
              onCopy={copy}
            />
          </section>

          {/* SECTION 3: REST API */}
          <section id="section-api" className="space-y-4 border-t border-[var(--border-hairline)] pt-10">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-[var(--spec-crawler)]" />
              <h2 className="font-display text-[1.45rem] font-bold">
                {tr('Open REST API & CSV Exports', '开放 REST API 与 CSV 导出')}
              </h2>
            </div>
            <p className="max-w-[68ch] text-[14.5px] text-[var(--ink-secondary)]">
              {tr(
                'Create read-only or read-write scoped tokens (prism_live_...) in Settings -> API Tokens to pull verified telemetry into internal dashboards, BI warehouses, or CI release checks.',
                '在“设置 -> API 密钥”创建带权限作用域的 Bearer Token，即可从任意脚本、BI 看板或自动化 CI 流水线直接查询全站指标与导出报表。'
              )}
            </p>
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
                {tr('AI Coding Tools, MCP Server & Official Agent Skill', 'AI 编程助手集成：一键提示词、MCP 与 Skill')}
              </h2>
            </div>

            <div className="panel space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
                    {tr('One-Shot AI Integration Prompt (Claude Code / Cursor / Codex)', 'AI 自动埋点一键提示词')}
                  </h3>
                  <p className="text-[13px] text-[var(--ink-secondary)]">
                    {tr(
                      'Copy this single prompt into your coding agent inside any web project.',
                      '复制下面整段指令贴给 Cursor / Claude Code / Codex，即可全自动完成网站接入与验证。'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copy('ai-prompt', aiPrompt)}
                  className="btn-primary text-[12.5px]"
                >
                  {copied === 'ai-prompt' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'ai-prompt' ? tr('Copied Prompt', '已复制指令') : tr('Copy AI Prompt', '一键复制 AI 指令')}
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 font-mono text-[12.5px] leading-relaxed text-[var(--ink-primary)]">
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
                <span>{tr('Included MCP Tools (18 Tools)', '内置 18 个 MCP 观测与诊断工具')}</span>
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
                    'Inside any Site Observatory -> Integrate, Test & AI tab, click Run 6-Point Self-Diagnostic to validate PostgreSQL, monthly partitioning, IVT scoring, GEO classification, SDK size (<4KB gzip), and event handshake.',
                    '在任意站点的“接码、自检与 AI”标签页点击“运行一键体检”，自动检查数据库、分区、风控算法、AI 爬虫识别、探针体积与数据回传连通性。'
                  )}
                </p>
              </div>
              <div className="pt-3">
                <span className="font-semibold text-[var(--ink-primary)]">2. {tr('Live HTML Tag Detector', '在线实时 HTML 标签扫描器')}</span>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  {tr(
                    'Enter any production URL and click Verify Live HTML to inspect whether f.js, matching data-site, early error collector window.__eq, and AdGuard policy attributes are live on the served page.',
                    '输入线上网页地址点击“扫描网页标签”，服务端将实时抓取网页源码验证 f.js、Site ID、早期异常捕获器与 AdGuard 参数是否生效。'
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
