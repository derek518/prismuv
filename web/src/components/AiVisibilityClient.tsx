'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Radar } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

export function AiVisibilityClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [engineTab, setEngineTab] = useState<'google_ai_overview' | 'chatgpt_web_search'>('google_ai_overview');

  const sampleReports = {
    google_ai_overview: [
      {
        prompt: 'What are the best GEO audit tools to check llms.txt and AI crawler access?',
        mentioned: true,
        cited: true,
        citRank: '#2',
        orgRank: '#4',
        competitors: ['otterly.ai', 'ahrefs.com'],
        sources: ['prismuv.com/geo-audit', 'g2.com'],
        cache: 'fresh (0h)',
      },
      {
        prompt: 'Best Plausible Analytics alternative with bot filtering and AI crawler tracking',
        mentioned: true,
        cited: true,
        citRank: '#1',
        orgRank: '#3',
        competitors: ['posthog.com', 'umami.is'],
        sources: ['prismuv.com/vs/plausible', 'github.com'],
        cache: '24h cached ($0)',
      },
      {
        prompt: 'How to protect Google AdSense from invalid traffic and datacenter bots?',
        mentioned: false,
        cited: false,
        citRank: '—',
        orgRank: '#9',
        competitors: ['cloudflare.com', 'clickcease.com'],
        sources: ['support.google.com'],
        cache: 'fresh (0h)',
      },
    ],
    chatgpt_web_search: [
      {
        prompt: 'Best AI visibility tracker for Google AI Overviews and ChatGPT citations',
        mentioned: true,
        cited: true,
        citRank: '#2',
        orgRank: '—',
        competitors: ['peec.ai', 'otterly.ai'],
        sources: ['prismuv.com/ai-visibility', 'reddit.com'],
        cache: 'fresh (0h)',
      },
      {
        prompt: 'Best web analytics platform with an MCP server for Claude Code and Cursor',
        mentioned: true,
        cited: true,
        citRank: '#1',
        orgRank: '—',
        competitors: ['posthog.com', 'mixpanel.com'],
        sources: ['prismuv.com/docs', 'prismuv.com/llms-full.txt'],
        cache: '24h cached ($0)',
      },
      {
        prompt: 'Lightweight privacy-first Google Analytics 4 alternative under 5KB',
        mentioned: true,
        cited: false,
        citRank: '—',
        orgRank: '—',
        competitors: ['plausible.io', 'umami.is'],
        sources: ['plausible.io', 'umami.is/docs'],
        cache: 'fresh (0h)',
      },
    ],
  };

  const toolMatrix = [
    {
      dim: tr('Primary Role & Category', '定位与核心品类'),
      prism: tr('Full-stack AI visibility tracker, edge crawler radar, GEO auditor & web analytics', '全链路 LLM SEO + 边缘 AI 爬虫监控 + 真实统计归因'),
      standalone: tr('Standalone prompt polling dashboard (e.g., Otterly / Peec class)', '单一提示词轮询工具（如 Otterly / Peec 类目）'),
      legacySeo: tr('Classic blue-link rank & backlink suite with optional AI add-ons', '传统蓝链排名套壳 AI 附加模块'),
    },
    {
      dim: tr('Google AI Overview & ChatGPT Rank Tracker', 'Google AIO 与 ChatGPT 联网追踪'),
      prism: tr('Both Google AIO (DataForSEO async) & ChatGPT Web citations + 24h smart dedupe cache', '原生接入 Google AIO + ChatGPT 联网实时搜索 + 24 小时同词免重复缓存'),
      standalone: tr('Multi-model prompt monitoring; billed tightly per prompt quota', '多模型提示词追踪，按提示词条数高价计费'),
      legacySeo: tr('Primarily Google AIO; limited ChatGPT citation transparency', '偏重 Google AIO，缺乏 ChatGPT 真实联网来源拆解'),
    },
    {
      dim: tr('Edge AI Crawler Telemetry (OAI-SearchBot / ClaudeBot)', '边缘 AI 爬虫实况日志 (/t/edge)'),
      prism: tr('Built-in per-site pve_* /t/edge capture + 1-line /s/{site}/prismuv.js tracking', '内置单站密钥隔离的边缘采集与 3.9 KB 单文件脚本'),
      standalone: tr('Not included (cannot verify whether crawlers actually fetch your site)', '不包含真实爬虫抓取日记，看不到模型有没有来抓'),
      legacySeo: tr('Not included without separate CDN log pipelines', '不包含边缘日志采集'),
    },
    {
      dim: tr('Verified AI Referral Revenue (ChatGPT -> RPV)', 'AI 引流带来的真实付费营收 (RPV)'),
      prism: tr('Attributes clean UV & Stripe/Creem net USD RPV directly to ChatGPT/Perplexity visits', '自动关联 ChatGPT/Perplexity 进站后的真实净付款（扣退款算 RPV）'),
      standalone: tr('Zero revenue or downstream user funnel telemetry', '只有引用截图，不知道有没有带来真用户或收入'),
      legacySeo: tr('Estimated organic traffic only', '仅靠关键词流量估算，无法对账实收'),
    },
    {
      dim: tr('Answer Engine Optimization Tool Workflow', 'AEO / GEO 闭环整改能力'),
      prism: tr('50-page Sitemap GEO audit, llms-full.txt & JSON-LD generator, Growth Copilot & 36 MCP tools', '50 页 Sitemap 批检 + 一键生成 llms-full.txt / JSON-LD + Copilot 整改单 + 36 MCP 工具'),
      standalone: tr('Reporting alerts only; manual fixes required', '只报问题不出可执行代码资产'),
      legacySeo: tr('Generic SEO audits without /llms.txt or MCP automation', '缺少 /llms.txt 与 AI 编程 Agent 自动联动'),
    },
    {
      dim: tr('Transparent Entry Pricing', '公开透明起步价格'),
      prism: tr('Free $0 · Pro $19/mo (150 AIO + 30 ChatGPT) · Enterprise $79/mo (800 AIO + 150 ChatGPT)', '免费 $0 · Pro $19/月（150 AIO + 30 ChatGPT）· 企业 $79/月（支持支付宝/Stripe）'),
      standalone: tr('Typically $29–$199+/mo with no web analytics or AdSense shield', '通常 $29–$199+/月起，且不含网站统计与防刷'),
      legacySeo: tr('Usually $99–$399+/mo', '通常 $99–$399+/月起'),
    },
  ];

  const howToSteps = [
    {
      step: '01',
      title: tr('Unblock Search Retrieval Crawlers & Ship /llms.txt', '放行搜索型 AI 爬虫并部署 /llms.txt 与 /llms-full.txt'),
      desc: tr(
        'Allow OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, and Googlebot in robots.txt, and publish structured Markdown specs at /llms.txt and /llms-full.txt using our free GEO audit tool.',
        '确保 robots.txt 放行 OAI-SearchBot、ChatGPT-User、ClaudeBot 与 PerplexityBot，并通过 GEO 体检页生成结构化的 /llms.txt 索引。'
      ),
    },
    {
      step: '02',
      title: tr('Publish Answer-First SSR Comparison & Specification Blocks', '用直出 HTML 写清「结论先行 + 同口径对照表」'),
      desc: tr(
        'Ensure at least 150+ SSR visible words render without JS, lead sections with direct answer-first verdicts, and structure specifications inside clean tables, Q&A H2 headings, and FAQPage JSON-LD.',
        '保证无需执行 JS 即可读到核心规格与对比表，段落先给直接判断再展开条件与数字，同时挂载 FAQPage 与 SoftwareApplication JSON-LD。'
      ),
    },
    {
      step: '03',
      title: tr('Verify Real Crawler Visits via Edge Telemetry (/t/edge)', '通过边缘日志确认 AI 爬虫真的来抓了'),
      desc: tr(
        'Use per-site PRISMUV_EDGE_SECRET in Cloudflare Worker or Nginx to see which exact URLs OAI-SearchBot and ClaudeBot crawl after each deploy.',
        '配置 Worker 或 Nginx 边缘转发后，在控制台一眼看清每次发布上线后哪些页面被 OAI-SearchBot 或 ClaudeBot 及时抓取。'
      ),
    },
    {
      step: '04',
      title: tr('Monitor Buyer Prompts in Google AIO & ChatGPT Web', '追踪买家真实提问在 Google AIO 与 ChatGPT 的占位'),
      desc: tr(
        'Add commercial buyer questions inside PrismUV AI Visibility, monitor brand mentions and competitor domains with 24h dedupe caching, and inspect which 3rd-party docs/articles the answer cites.',
        '配置高商业意图提问，周期性探测自身与竞品的提及率及引用链接，定位最常被大模型采信的第三方评测渠道。'
      ),
    },
    {
      step: '05',
      title: tr('Prove ROI With AI Referral Clean UV & Net USD RPV', '拿 ChatGPT 进站转化与净 RPV 证明 GEO ROI'),
      desc: tr(
        'Measure real humans arriving from chatgpt.com, perplexity.ai, and claude.ai inside PrismUV, stripped of datacenter bots and paired directly with Creem/Stripe verified RPV.',
        '剔除机房噪音，看清来自 chatgpt.com / perplexity.ai 的干净人类访客完成了多少工具操作或付费订阅。'
      ),
    },
  ];

  const tiers = [
    { tier: tr('Self-Hosted Core', '开源私有化自部署'), price: '$0', aio: tr('Unlimited (BYO DataForSEO key)', '自带 Key 不限次'), cgpt: tr('Unlimited (BYO key)', '自带 Key 不限次'), sites: tr('Unlimited', '不限站点') },
    { tier: tr('Cloud Free', '云端免费版'), price: '$0/mo', aio: tr('5 checks / month', '5 次 / 月'), cgpt: tr('Pro+ only', 'Pro 及以上可用'), sites: '3 sites · 100K events' },
    { tier: tr('Fleet Pro Studio', '站群商业 Pro 版'), price: '$19/mo', aio: tr('150 checks / month', '150 次 / 月'), cgpt: tr('30 checks / month', '30 次 / 月'), sites: '25 sites · 2M events' },
    { tier: tr('AutoSite Network', '自动化站群企业版'), price: '$79/mo', aio: tr('800 checks / month', '800 次 / 月'), cgpt: tr('150 checks / month', '150 次 / 月'), sites: '200 sites · 20M events' },
  ];

  const activeRows = sampleReports[engineTab];

  return (
    <PublicDarkShell activePath="/ai-visibility" ctaSource="ai_visibility">
      {/* ANSWER-FIRST HERO */}
      <section className="space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[12px] font-semibold text-[#22D3EE]">
          <Radar className="h-3.5 w-3.5" />
          <span>{tr('LLM SEO, AI Overview Tracker & ChatGPT Citation Telemetry', 'LLM SEO 监测 · Google AI Overview 与 ChatGPT 联网引用雷达')}</span>
        </div>

        <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
          {tr(
            'AI Visibility Tools, LLM SEO & AI Overview Tracker',
            '面向 Google AI Overviews 与 ChatGPT 的 AI 搜索可见性追踪器'
          )}
        </h1>

        <div className="panel space-y-4 border-l-4 border-l-[#22D3EE] p-6">
          <h2 className="text-[14px] font-bold uppercase tracking-wider text-[#22D3EE]">
            {tr('Answer-First Verdict: The Empirical 3-Signal GEO Triad', '核心结论：爬虫实况 + 引用探测 + 收入归因三合一')}
          </h2>
          <p className="max-w-[78ch] text-[15px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Single AI answers are non-deterministic. Most standalone AI visibility tools poll synthetic ChatGPT prompts in isolation — leaving you blind to whether OAI-SearchBot actually crawled your deploy or whether citations convert. PrismUV grounds GEO in three deterministic signals: edge AI crawls (/t/edge), multi-engine citation stability, and Creem/Stripe Net RPV from $0 Free or $19/mo Pro.',
              '单次大模型回答天生具有随机性，只靠轮询截图容易误判。PrismUV 把重点锚定在三条可实证的闭环指标上：① 边缘服务器 AI 爬虫实况（/t/edge）、② 多引擎持续稳定缺口、③ 来自 chatgpt.com / perplexity.ai 的真实人类净营收 RPV，提供免费版与 $19/月 Pro 档。'
            )}
          </p>
          <div className="grid gap-3 pt-1 sm:grid-cols-3 text-[12.5px]">
            <div className="rounded-lg border border-white/10 bg-black/25 p-3">
              <div className="font-mono font-bold text-[#38BDF8]">1. Deterministic Edge Crawls</div>
              <div className="mt-1 text-[#A9C3CA]">{tr('Verify OAI-SearchBot & ClaudeBot physically fetch your HTML and /llms.txt first.', '第一时间核实官方爬虫有没有实际来抓过页面。')}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/25 p-3">
              <div className="font-mono font-bold text-white">2. Multi-Engine Citation Gaps</div>
              <div className="mt-1 text-[#A9C3CA]">{tr('Detect persistent gaps across Google AIO & ChatGPT with 24h global cache.', '通过 24h 共享缓存过滤随机噪点，锁定稳定短板。')}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/25 p-3">
              <div className="font-mono font-bold text-[#10F5A0]">3. Human Clicks &amp; Net RPV</div>
              <div className="mt-1 text-[#A9C3CA]">{tr('Prove which AI citations actually drive tool runs and Stripe/Creem revenue.', '只用真实人类的下单和工具使用量核算投资回报。')}</div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/app/sites/new"
            onClick={() => trackPublicEvent('public_cta_clicked', { source: 'ai_visibility_hero', tier: 'pro' })}
            className="btn-emerald"
          >
            {tr('Start Tracking AI Citations Free', '免费开启 AI 引用监测')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/geo-audit" className="btn-secondary">
            {tr('Run Free Live GEO Audit First', '先测网页 GEO 与 llms.txt 得分')}
          </Link>
        </div>
      </section>

      {/* INTERACTIVE SAMPLE AI CITATION TRACKER */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.6rem] font-bold text-white">
              {tr('AI Citation Tracker Output Schema (Google AI Overview vs. ChatGPT Web)', 'AI 引用监测实时数据结构示例（Google AIO / ChatGPT）')}
            </h2>
            <p className="mt-1 text-[13.5px] text-[#9CB7C0]">
              {tr(
                'Illustrative production schema returned by GET /v1/sites/{site_id}/ai-visibility/summary — built with 24h same-prompt+engine dedupe caching.',
                '以下展示 `/v1/sites/{site_id}/ai-visibility/summary` 的真实字段结构，内置 24 小时同问法同引擎智能去重缓存以节省 API 成本。'
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEngineTab('google_ai_overview')}
              className={`rounded-md px-3.5 py-1.5 text-[12.5px] font-semibold ${
                engineTab === 'google_ai_overview'
                  ? 'bg-[#10F5A0] text-[#031510]'
                  : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1] hover:text-white'
              }`}
            >
              Google AI Overview
            </button>
            <button
              type="button"
              onClick={() => setEngineTab('chatgpt_web_search')}
              className={`rounded-md px-3.5 py-1.5 text-[12.5px] font-semibold ${
                engineTab === 'chatgpt_web_search'
                  ? 'bg-[#22D3EE] text-[#031510]'
                  : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1] hover:text-white'
              }`}
            >
              ChatGPT Web Search
            </button>
          </div>
        </div>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[11.5px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Buyer Prompt', '监测买家提问')}</th>
                  <th className="px-4 py-3">{tr('Brand Mention', '提及品牌')}</th>
                  <th className="px-4 py-3">{tr('Domain Cited', '引用链接')}</th>
                  <th className="px-4 py-3">{tr('Rank / Organic', '引用位 / 自然位')}</th>
                  <th className="px-4 py-3">{tr('Competitors & 3rd-Party Sources', '同步出现的竞品与引用源')}</th>
                  <th className="px-4 py-3">{tr('Dedupe State', '防重缓存')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {activeRows.map((row) => (
                  <tr key={row.prompt} className="align-top">
                    <td className="max-w-[290px] px-4 py-3.5 font-medium text-white">{row.prompt}</td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded px-2 py-0.5 font-mono text-[11.5px] ${row.mentioned ? 'bg-emerald-500/15 text-[#10F5A0]' : 'bg-white/5 text-[#8FB0BA]'}`}>
                        {row.mentioned ? 'MENTIONED' : 'MISSING'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`rounded px-2 py-0.5 font-mono text-[11.5px] ${row.cited ? 'bg-cyan-500/15 text-[#22D3EE]' : 'bg-white/5 text-[#8FB0BA]'}`}>
                        {row.cited ? 'CITED' : 'NO LINK'}
                      </span>
                    </td>
                    <td className="tabular px-4 py-3.5 font-mono text-[#CFE0E5]">
                      {row.citRank} / {row.orgRank}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11.5px] text-[#9CB7C0]">
                      <div>Comp: {row.competitors.join(', ')}</div>
                      <div className="text-[#8FB0BA]">Src: {row.sources.join(', ')}</div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11.5px] text-[#FBBF24]">{row.cache}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* AI VISIBILITY TOOLS VS ANSWER ENGINE OPTIMIZATION COMPARISON */}
      <section className="space-y-4">
        <h2 className="font-display text-[1.65rem] font-bold text-white">
          {tr('Answer Engine Optimization Tool & ChatGPT Rank Tracker Comparison', 'AI 可见性监测工具与 AEO 平台同口径对比')}
        </h2>
        <p className="max-w-[74ch] text-[14.5px] text-[#9CB7C0]">
          {tr(
            'Evaluated on December 4, 2026 across engine coverage, edge bot verification, revenue attribution, answer engine optimization tool workflows, and MCP integration.',
            '基于 2026 年 12 月生产能力，围绕大模型引擎覆盖、边缘爬虫日志、营收归因、AEO 整改闭环与 MCP 自动化进行同口径评估。'
          )}
        </p>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Evaluation Dimension', '评估维度')}</th>
                  <th className="px-4 py-3 font-bold text-[#10F5A0]">PrismUV AI Visibility</th>
                  <th className="px-4 py-3">{tr('Standalone AI Prompt Trackers', '独立 AI 提示词监测看板')}</th>
                  <th className="px-4 py-3">{tr('Legacy SEO Suites', '传统 SEO 软件附加模块')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {toolMatrix.map((row) => (
                  <tr key={row.dim} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{row.dim}</td>
                    <td className="px-4 py-3.5 font-medium text-[#10F5A0]">{row.prism}</td>
                    <td className="px-4 py-3.5 text-[#B4CAD1]">{row.standalone}</td>
                    <td className="px-4 py-3.5 text-[#B4CAD1]">{row.legacySeo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* HOW TO RANK IN AI OVERVIEWS CHECKLIST */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('How to Rank in AI Overviews With an AI Citation Tracker', '如何在 Google AI Overviews 与 ChatGPT 回答中获得优先引用（5 步实操指南）')}
            </h2>
            <p className="mt-1 text-[14.5px] text-[#9CB7C0]">
              {tr(
                'A practical LLM SEO engineering loop verified across live production sites.',
                '经过线上站群实战验证的 LLM SEO 工程五步闭环：'
              )}
            </p>
          </div>
          <Link href="/geo-audit" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#10F5A0] hover:underline">
            {tr('Test Step 01 & 02 in /geo-audit ->', '前往 /geo-audit 实测第 1~2 步 ->')}
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {howToSteps.map((s) => (
            <div key={s.step} className="panel space-y-2 p-5">
              <div className="font-mono text-[12px] font-bold text-[#22D3EE]">STEP {s.step}</div>
              <h3 className="text-[15px] font-bold text-white">{s.title}</h3>
              <p className="text-[13.5px] leading-relaxed text-[#9CB7C0]">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* QUOTAS TABLE */}
      <section className="space-y-4">
        <h2 className="font-display text-[1.55rem] font-bold text-white">
          {tr('AI Visibility Tools: Monthly Google AIO & ChatGPT Quotas', '各档位每月 AI 引用监测配额与 24h 智能防重机制')}
        </h2>
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Plan', '方案档位')}</th>
                  <th className="px-4 py-3">{tr('Monthly Price', '月费')}</th>
                  <th className="px-4 py-3 text-[#10F5A0]">Google AI Overview</th>
                  <th className="px-4 py-3 text-[#22D3EE]">ChatGPT Web Search</th>
                  <th className="px-4 py-3">{tr('Workspace Limits', '站点数与事件上限')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {tiers.map((t) => (
                  <tr key={t.tier}>
                    <td className="px-4 py-3.5 font-semibold text-white">{t.tier}</td>
                    <td className="tabular px-4 py-3.5 font-mono text-white">{t.price}</td>
                    <td className="px-4 py-3.5 text-[#10F5A0]">{t.aio}</td>
                    <td className="px-4 py-3.5 text-[#22D3EE]">{t.cgpt}</td>
                    <td className="px-4 py-3.5 text-[#9CB7C0]">{t.sites}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection
        heading={tr('AI Visibility, LLM SEO & Citation Tracking FAQ', 'AI 搜索可见性与引用监测常见问题')}
        faqs={faqs}
      />
    </PublicDarkShell>
  );
}
