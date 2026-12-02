'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Check,
  Code2,
  Copy,
  Globe2,
  Languages,
  Moon,
  Radar,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
} from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { OpticalBeamCanvas } from '@/components/OpticalBeamCanvas';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { LiveWorldPulseMap } from '@/components/LiveWorldPulseMap';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useTheme } from '@/components/ThemeProvider';
import { useI18n } from '@/components/I18nProvider';
import { buildFrameworkSnippet, type FrameworkTab } from '@/lib/snippets';
import type { DemoPayload, GeoCountryRow } from '@/lib/types';

const FALLBACK_GEO: GeoCountryRow[] = [
  { country: 'US', clean_uv: 2840, raw_pv: 4910, bot_pv: 1120, edge_crawls: 312 },
  { country: 'JP', clean_uv: 1140, raw_pv: 1560, bot_pv: 185, edge_crawls: 64 },
  { country: 'GB', clean_uv: 890, raw_pv: 1210, bot_pv: 140, edge_crawls: 58 },
  { country: 'DE', clean_uv: 760, raw_pv: 1180, bot_pv: 260, edge_crawls: 42 },
  { country: 'SG', clean_uv: 540, raw_pv: 790, bot_pv: 110, edge_crawls: 38 },
  { country: 'CA', clean_uv: 480, raw_pv: 640, bot_pv: 74, edge_crawls: 26 },
  { country: 'FR', clean_uv: 390, raw_pv: 520, bot_pv: 68, edge_crawls: 19 },
  { country: 'AU', clean_uv: 310, raw_pv: 410, bot_pv: 42, edge_crawls: 14 },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, tr } = useI18n();
  const [demo, setDemo] = useState<DemoPayload | null>(null);
  const [prismSplit, setPrismSplit] = useState(true);
  const [fwTab, setFwTab] = useState<FrameworkTab>('html');
  const [origin, setOrigin] = useState('https://prismuv.example.com');
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
    fetch('/v1/public/demo')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DemoPayload | null) => {
        if (d) setDemo(d);
      })
      .catch(() => {});
  }, []);

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const snippet = buildFrameworkSnippet(fwTab, {
    siteId: 'lokadrop',
    origin,
    adguardMode: 'shadow',
    releaseTag: 'v2.0.0',
  });

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* 1. ABYSSAL OPTICAL CHAMBER HERO */}
      <section className="abyssal-chamber relative overflow-hidden">
        {/* Navigation */}
        <header className="relative z-20 border-b border-white/10">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-8">
              <Link href="/" className="hover:opacity-90">
                <PrismMark size={26} variant="dark" />
              </Link>
              <nav className="hidden items-center gap-6 text-[13.5px] font-medium text-[#9DB5BC] md:flex">
                <a href="#spectrum" className="transition-colors hover:text-white">
                  {tr('Telemetry', '实时光谱')}
                </a>
                <a href="#geo" className="transition-colors hover:text-white">
                  {tr('GEO Radar', 'AI 雷达')}
                </a>
                <Link href="/docs" className="transition-colors hover:text-white">
                  {tr('Docs & AI', '文档与 AI 集成')}
                </Link>
                <a href="#pricing" className="transition-colors hover:text-white">
                  {tr('Deployment', '部署方案')}
                </a>
              </nav>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={toggleLang}
                aria-label="Toggle language"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-[12px] font-medium text-[#EBF4F3] hover:bg-white/10"
              >
                <Languages className="h-3.5 w-3.5 text-emerald-400" />
                <span>{lang === 'en' ? '中文' : 'EN'}</span>
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/5 text-[#EBF4F3] hover:bg-white/10"
              >
                {theme === 'daylight' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </button>
              <Link
                href="/login"
                className="hidden rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-[13px] font-medium text-[#EBF4F3] hover:bg-white/10 sm:inline-flex"
              >
                {tr('Sign In', '登录')}
              </Link>
              <Link href="/app" className="btn-emerald text-[13px]">
                {tr('Observatory', '进入控制台')}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </header>

        {/* Hero Copy + Live 60fps Interactive Canvas */}
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-16">
          <div className="min-w-0 lg:col-span-5">
            <h1 className="font-display text-[clamp(2.15rem,4.1vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white">
              {tr(
                'Split noisy web traffic into verified human truth.',
                '把真假混杂的网站请求，实时折射成纯净人类信号。'
              )}
            </h1>
            <p className="mt-5 max-w-[46ch] text-[15.5px] leading-relaxed text-[#9DB5BC]">
              {tr(
                'PrismUV separates human visitors, AI search crawlers, and malicious bots in real time via a <4KB SDK — shielding AdSense revenue Fail-Open and feeding clean telemetry to your AI coding agents.',
                'PrismUV 通过仅 3.8KB 的轻量探针，毫秒级分离真实人类访客、GPTBot/ClaudeBot AI 爬虫与恶意机器流量，Fail-Open 守护 AdSense 账号并向 MCP/AI 工具开放实时数据。'
              )}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/app/sites/new" className="btn-emerald">
                {tr('Add Your First Site', '免费接入第一个站点')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2.5 text-[13.5px] font-medium text-[#EBF4F3] hover:bg-white/10"
              >
                <Code2 className="h-4 w-4 text-sky-400" />
                {tr('Docs, MCP & AI Guide', '开发文档与 AI / MCP 接入')}
              </Link>
            </div>

            {/* Crisp hairline verification specs */}
            <div className="mt-8 grid grid-cols-3 border-t border-white/10 pt-5 text-[12.5px]">
              <div>
                <div className="font-display tabular text-[1.25rem] font-bold text-[#10B981]">3.8 KB</div>
                <div className="text-[#8DB2BA]">{tr('Gzip SDK', 'Gzip 探针体积')}</div>
              </div>
              <div className="border-l border-white/10 pl-4">
                <div className="font-display tabular text-[1.25rem] font-bold text-[#38BDF8]">&lt;50 ms</div>
                <div className="text-[#8DB2BA]">{tr('Fail-Open AdGuard', '毫秒级广告风控')}</div>
              </div>
              <div className="border-l border-white/10 pl-4">
                <div className="font-display tabular text-[1.25rem] font-bold text-white">18 Tools</div>
                <div className="text-[#8DB2BA]">{tr('Native MCP + Skill', '原生 MCP 与 Skill')}</div>
              </div>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-7">
            <OpticalBeamCanvas />
          </div>
        </div>
      </section>

      {/* 2. DUAL-TRACK SPECTRUM BAND (OPTICAL MIST / PORCELAIN) */}
      <section id="spectrum" className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-[var(--ink-primary)]">
                {tr('Raw Requests vs. Optical Human Truth', '传统统计数字 vs. 棱镜光学真相')}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] text-[var(--ink-secondary)]">
                {tr(
                  'Toggle between unverified raw pageviews and PrismUV’s 4-band split. Every bot spike detected by our 3-layer IVT engine is hatched and stripped from human funnels.',
                  '自由切换“未去噪原始浏览”与“PrismUV 四维光谱分离视图”。三层风控识别出的任何机器洪峰都会被独立标记，不再污染页面转化率与停留指标。'
                )}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[13px]">
                <button
                  type="button"
                  onClick={() => setPrismSplit(false)}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    !prismSplit ? 'bg-[#071A21] text-white' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {tr('Legacy Raw View', '传统混杂视角')}
                </button>
                <button
                  type="button"
                  onClick={() => setPrismSplit(true)}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    prismSplit ? 'bg-[var(--spec-human)] text-white' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {tr('Prism 4-Band Split', '棱镜分光透视')}
                </button>
              </div>
            </div>
          </div>

          <div className="panel p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
              <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--ink-secondary)]">
                <span className="inline-flex rounded border border-emerald-500/30 bg-[var(--spec-human-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--spec-human)]">
                  SAMPLE TELEMETRY
                </span>
                <span>{demo ? `${demo.site.name} · ${demo.site.domain}` : 'LokaDrop Matrix · lokadrop.com'}</span>
              </div>
              <Link
                href="/live/lokadrop"
                className="text-[13px] font-semibold text-[var(--spec-crawler)] hover:underline"
              >
                {tr('Open Public Verified Board ->', '查看公开透明数据看板 ->')}
              </Link>
            </div>

            <div className="mb-6 grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] pb-5 md:grid-cols-4">
              <div className="pr-4">
                <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('Verified Human UV', '真实人类访客')}</div>
                <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--spec-human)]">
                  <AnimatedNumber value={demo?.summary.clean_uv ?? 6840} />
                </div>
              </div>
              <div className="px-4">
                <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('Optical Purity', '光学纯度比')}</div>
                <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--ink-primary)]">
                  <AnimatedNumber value={demo?.summary.purity_pct ?? 74.2} format="percent" />
                </div>
              </div>
              <div className="px-4">
                <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('AI & Search Crawls', 'AI 边缘抓取')}</div>
                <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--spec-crawler)]">
                  <AnimatedNumber value={demo?.summary.edge_ai_crawls ?? 924} />
                </div>
              </div>
              <div className="pl-4">
                <div className="text-[12.5px] text-[var(--ink-muted)]">{tr('Goal Conversion', '真实工具转化')}</div>
                <div className="font-display mt-1 text-[1.9rem] font-bold text-[var(--ink-primary)]">
                  <AnimatedNumber value={demo?.summary.conversion_rate ?? 42.6} format="percent" />
                </div>
              </div>
            </div>

            <DualTrackPrismChart
              buckets={demo?.timeseries || []}
              releases={demo?.releases || []}
              forcePrismSplit={prismSplit}
            />
          </div>
        </div>
      </section>

      {/* 3. DEEP PETROL MARINE GEO & WORLD PULSE BAND */}
      <section id="geo" className="marine-band border-b border-[#11313D] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-white">
                {tr('GEO AI Search Radar & Global Pulse', 'GEO 大模型雷达与全球实时流向')}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] text-[#9DB5BC]">
                {tr(
                  'Track GPTBot, OAI-SearchBot, ClaudeBot, and PerplexityBot crawling edge routes — then connect every AI citation click directly to conversion goals.',
                  '从边缘节点捕捉 GPTBot、OAI-SearchBot、ClaudeBot 与 PerplexityBot 抓取轨迹，并将来自 ChatGPT / Perplexity 的人类引流点击直接关联最终转化率。'
                )}
              </p>
            </div>
            <Link
              href="/docs#section-sdk"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-emerald-400 hover:text-emerald-300"
            >
              <Radar className="h-4 w-4" />
              {tr('Inspect Cloudflare Edge Worker Setup ->', '查看边缘采集 Worker 配置 ->')}
            </Link>
          </div>

          <LiveWorldPulseMap countries={FALLBACK_GEO} />

          {/* GEO Crawlers & Human Citations Row */}
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="marine-card p-5">
              <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-[15px] font-semibold text-white">
                  {tr('AI & Search Edge Crawler Pulse', '边缘 AI 爬虫收录活跃榜')}
                </h3>
                <Bot className="h-4 w-4 text-sky-400" />
              </div>
              <div className="divide-y divide-white/10 text-[13px]">
                {(demo?.ai_crawlers || [
                  { crawler: 'OAI-SearchBot', category: 'ai_search', hits: 312, top_path: '/tools/image-compressor' },
                  { crawler: 'GPTBot', category: 'ai_training', hits: 248, top_path: '/llms.txt' },
                  { crawler: 'ClaudeBot', category: 'ai_search', hits: 194, top_path: '/tools/pdf-redactor' },
                  { crawler: 'PerplexityBot', category: 'ai_search', hits: 142, top_path: '/tools/passport-photo-maker' },
                ]).map((c) => (
                  <div key={c.crawler} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="font-medium text-white">{c.crawler}</div>
                      <div className="font-mono text-[11.5px] text-[#8DB2BA]">{c.top_path}</div>
                    </div>
                    <div className="tabular font-mono font-semibold text-[#38BDF8]">
                      {c.hits} hits
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="marine-card p-5">
              <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-[15px] font-semibold text-white">
                  {tr('Human Visitors Cited from AI Engines', '来自大模型的真实人类引流转化')}
                </h3>
                <Globe2 className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="divide-y divide-white/10 text-[13px]">
                {(demo?.ai_referrals || [
                  { source: 'chatgpt', clean_uv: 418, conversions: 192, conversion_rate: 45.9 },
                  { source: 'perplexity', clean_uv: 264, conversions: 118, conversion_rate: 44.7 },
                  { source: 'claude', clean_uv: 175, conversions: 84, conversion_rate: 48.0 },
                  { source: 'gemini', clean_uv: 122, conversions: 52, conversion_rate: 42.6 },
                ]).map((r) => (
                  <div key={r.source} className="flex items-center justify-between py-2.5">
                    <div className="font-medium capitalize text-white">{r.source}.com</div>
                    <div className="tabular flex items-center gap-4">
                      <span className="text-[#9DB5BC]">{r.clean_uv} UV</span>
                      <span className="font-semibold text-[#10B981]">{r.conversion_rate}% conv</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 30-SECOND INTEGRATION & OPEN AI ECOSYSTEM BAND */}
      <section id="ai-docs" className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-[var(--ink-primary)]">
                {tr('30-Second Integration & AI Agent Native', '30 秒极速接码 & 面向 AI 的开放架构')}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] text-[var(--ink-secondary)]">
                {tr(
                  'Drop one script tag into <head> or let Claude Code, Cursor, or Codex read /docs/prismuv-skill.md and wire analytics + MCP autonomously.',
                  '既可复制单行脚本快速接入，也可让 Claude Code / Cursor / Codex 直接读取 /docs/prismuv-skill.md 与 18 个 MCP 工具实现全自动埋点与巡检。'
                )}
              </p>
            </div>
            <Link href="/docs" className="btn-primary">
              {tr('Open Interactive Docs Portal', '打开完整开发者与 AI 文档中心')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Code Slab */}
            <div className="panel overflow-hidden lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-2.5">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['html', 'HTML <head>'],
                      ['nextjs', 'Next.js'],
                      ['worker', 'CF Worker /_t'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFwTab(id)}
                      className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                        fwTab === id
                          ? 'bg-[#071A21] text-white'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => copyText('hero-snip', snippet)}
                  className="inline-flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium hover:bg-[var(--bg-inset)]"
                >
                  {copiedKey === 'hero-snip' ? <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'hero-snip' ? tr('Copied', '已复制') : tr('Copy', '复制代码')}
                </button>
              </div>
              <pre className="overflow-x-auto bg-[#040A14] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
                {snippet}
              </pre>
            </div>

            {/* AI Tool Endpoints List (No nested boxes) */}
            <div className="panel flex flex-col justify-between divide-y divide-[var(--border-hairline)] p-5 lg:col-span-5">
              <div className="pb-4">
                <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                  <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
                  <span>{tr('Machine-Readable Agent Endpoints', '开箱即用 AI 与程序接口')}</span>
                </div>
                <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  {tr(
                    'Give any coding assistant one link to inspect schemas, install tracking, or query live conversion drops.',
                    '支持标准 /llms.txt、Agent SKILL.md 与 MCP stdio 协议。'
                  )}
                </p>
              </div>

              <div className="space-y-2.5 py-4 text-[13px]">
                <a href="/llms.txt" className="flex items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                  <span>/llms.txt</span>
                  <span className="text-[var(--spec-human)]">LLM Index -&gt;</span>
                </a>
                <a href="/docs/prismuv-skill.md" className="flex items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                  <span>/docs/prismuv-skill.md</span>
                  <span className="text-[var(--spec-crawler)]">SKILL.md -&gt;</span>
                </a>
                <a href="/docs/ai-integration.md" className="flex items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                  <span>/docs/ai-integration.md</span>
                  <span className="text-[var(--spec-crawler)]">MCP Guide -&gt;</span>
                </a>
                <a href="/docs/api.md" className="flex items-center justify-between rounded-md bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px] hover:underline">
                  <span>/docs/api.md</span>
                  <span className="text-[var(--ink-secondary)]">REST Spec -&gt;</span>
                </a>
              </div>

              <div className="pt-4">
                <div className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--ink-secondary)]">
                  <Terminal className="h-4 w-4 text-[var(--spec-crawler)]" />
                  <span>{tr('Includes 18-Tool MCP Server + CSV Export + Webhooks', '内置 18 项 MCP 工具、CSV 导出与 Discord/飞书告警')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. PRICING / DEPLOYMENT MATRIX */}
      <section id="pricing" className="bg-[var(--bg-surface)] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold text-[var(--ink-primary)]">
                {tr('Own Your Telemetry Stack or Launch SaaS-Style', '自托管零边际成本 · 或多站点团队版')}
              </h2>
              <p className="mt-2 max-w-2xl text-[15px] text-[var(--ink-secondary)]">
                {tr(
                  'Self-host the complete PostgreSQL 17 + FastAPI + Next.js observatory on a single ARM64/x86 node with zero per-event taxes.',
                  '完整 Docker Compose 部署于自有服务器（PostgreSQL 17 + FastAPI + Next.js），彻底告别高昂按事件计费账单。'
                )}
              </p>
            </div>
          </div>

          <div className="panel grid divide-y divide-[var(--border-hairline)] overflow-hidden md:grid-cols-3 md:divide-x md:divide-y-0">
            <div className="flex flex-col justify-between p-6">
              <div>
                <h3 className="text-[17px] font-bold">{tr('Self-Hosted Core', '开源自部署版')}</h3>
                <div className="font-display tabular mt-2 text-[2.2rem] font-bold">$0</div>
                <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  {tr('Unlimited events on your own PostgreSQL 17 infrastructure.', '完全私有化部署，事件采集与网站数零限制。')}
                </p>
                <ul className="mt-5 space-y-2 text-[13.5px] text-[var(--ink-secondary)]">
                  <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--spec-human)]" />{tr('3-Layer IVT + AdGuard Simulator', '三层风控引擎与 AdGuard 模拟器')}</li>
                  <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--spec-human)]" />{tr('Cloudflare /_t Proxy + GEO Radar', '第一方代理穿透与 AI 爬虫雷达')}</li>
                  <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--spec-human)]" />{tr('18-Tool MCP + Webhooks + Funnels', '18 工具 MCP + Webhook + 漏斗分析')}</li>
                </ul>
              </div>
              <Link href="/app/sites/new" className="btn-primary mt-6 w-full">
                {tr('Open Workspace', '进入控制台')}
              </Link>
            </div>

            <div className="flex flex-col justify-between bg-[#071A21] p-6 text-[#EBF4F3]">
              <div>
                <h3 className="text-[17px] font-bold text-white">{tr('Fleet Pro Studio', '工具站矩阵商业版')}</h3>
                <div className="font-display tabular mt-2 text-[2.2rem] font-bold text-[#10B981]">$19<span className="text-[14px] font-normal text-[#8DB2BA]">/mo</span></div>
                <p className="mt-1 text-[13px] text-[#9DB5BC]">
                  {tr('Designed for indie studios monetizing 5–25 tool domains.', '为运营 5–25 个出海工具站与 AdSense 矩阵的独立工作室设计。')}
                </p>
                <ul className="mt-5 space-y-2 text-[13.5px] text-[#C8DDE0]">
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-[#10B981]" />{tr('Multi-Site Matrix + Geo World Map', '全矩阵对比与全球脉冲雷达地图')}</li>
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-[#10B981]" />{tr('Google OAuth + Team API Tokens', '支持 Google 登录与只读/读写密钥')}</li>
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-[#10B981]" />{tr('Release-Linked JS Sentry + Vitals P75', '绑定发布版本的 JS 报错与性能监控')}</li>
                </ul>
              </div>
              <Link href="/login" className="btn-emerald mt-6 w-full">
                {tr('Sign In & Configure', '登录并配置站点')}
              </Link>
            </div>

            <div className="flex flex-col justify-between p-6">
              <div>
                <h3 className="text-[17px] font-bold">{tr('AutoSite Network', '自动化站群闭环版')}</h3>
                <div className="font-display tabular mt-2 text-[2.2rem] font-bold">$79<span className="text-[14px] font-normal text-[var(--ink-muted)]">/mo</span></div>
                <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
                  {tr('Automated daily telemetry bridge into AutoSite Cloud Hub.', '自动同步每日真实人类转化数据至 AutoSite 决策中枢。')}
                </p>
                <ul className="mt-5 space-y-2 text-[13.5px] text-[var(--ink-secondary)]">
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-[var(--spec-crawler)]" />{tr('Clean UV -> Keyword Feedback Loop', 'Clean UV 反向校准关键词挖掘优先级')}</li>
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-[var(--spec-crawler)]" />{tr('90-Day Partitioned PostgreSQL Retention', '按月自动分区与 90 天冷热归档')}</li>
                  <li className="flex items-center gap-2"><Check className="h-4 w-4 text-[var(--spec-crawler)]" />{tr('Verified Public Share Boards (/live)', '内置公开可审计增长证明看板')}</li>
                </ul>
              </div>
              <Link href="/docs" className="btn-secondary mt-6 w-full">
                {tr('Explore Full Architecture', '查看技术文档')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-[#11313D] bg-[#040A14] py-10 text-[13px] text-[#8DB2BA]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <PrismMark size={22} variant="dark" />
            <span>{tr('Deep Marine Optical Observatory', '深海光学网站监测实验室')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/docs" className="hover:text-white">{tr('Docs Portal', '用户文档')}</Link>
            <a href="/llms.txt" className="hover:text-white">/llms.txt</a>
            <a href="/docs/api.md" className="hover:text-white">/docs/api.md</a>
            <a href="/docs/prismuv-skill.md" className="hover:text-white">SKILL.md</a>
            <Link href="/live/lokadrop" className="hover:text-white">LokaDrop Live</Link>
            <Link href="/login" className="hover:text-white">{tr('Sign In', '登录')}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
