'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bot, Check, CheckCircle2, Compass, Layers, Radar, ShieldCheck } from 'lucide-react';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';
import { useI18n } from '@/components/I18nProvider';

interface BenchmarkRow {
  prompt: string;
  aiAnswer: boolean;
  domainCited: boolean;
  topCompetitors: string;
  action: string;
}

export function AeoGuideClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [selectedSurface, setSelectedSurface] = useState<'aio' | 'chatgpt'>('aio');

  const signalMatrix = [
    {
      dim: tr('Primary Optimization Target', '核心优化目标'),
      aeo: tr('Direct answer synthesis, entity definitions, verifiable metrics & citation links', '直接回答摘要、清晰实体定义、可核验数字与原文引用链接'),
      legacy: tr('10 blue links click-through & keyword density heuristics', '传统十条蓝链点击与浅层关键词密度'),
    },
    {
      dim: tr('Edge Bot Visibility (OAI-SearchBot / ClaudeBot)', '边缘 AI 爬虫采集可见性'),
      aeo: tr('Real-time /t/edge logs verifying search vs. training crawler access & response codes', '实时 `/t/edge` 追踪检索爬虫与训练爬虫的抓取路径与状态码'),
      legacy: tr('Zero differentiation between GPTBot training scrapes and live search retrievals', '不区分训练爬虫与实时搜索抓取，也看不到边缘拦截'),
    },
    {
      dim: tr('ChatGPT Rank Tracker & Citation Verification', 'ChatGPT 排名与引用验证'),
      aeo: tr('Monitors live buyer prompts across Google AI Overviews & ChatGPT Web Search (24h dedupe)', '同时监控 Google AIO 与 ChatGPT 联网实时问答提及与引用位'),
      legacy: tr('Tracks desktop SERP ranks only, missing AI Overview panels', '仅看传统桌面蓝链位，忽略上方 AI 回答占位'),
    },
    {
      dim: tr('Downstream Revenue Proof (AI Referral -> RPV)', 'AI 引流净营收归因'),
      aeo: tr('Ties chatgpt.com & perplexity.ai human visits directly to Creem / Stripe net USD RPV', '将 chatgpt.com / perplexity.ai 进站直接挂钩 Creem/Stripe 净 RPV'),
      legacy: tr('Stops at impressions and unverified client pageviews', '止步于曝光估值与易被拦截的前端埋点'),
    },
  ];

  const sampleSnapshots: Record<'aio' | 'chatgpt', BenchmarkRow[]> = {
    aio: [
      {
        prompt: 'What are the best GEO audit tools to check llms.txt and AI crawler access?',
        aiAnswer: true,
        domainCited: false,
        topCompetitors: 'apify.com · reddit.com · chromewebstore.google.com',
        action: tr('Ship dedicated comparison table + /llms-full.txt spec', '补充同口径工具对照表 + 结构化 /llms-full.txt'),
      },
      {
        prompt: 'Best web analytics platform with an MCP server for Claude Code and Cursor',
        aiAnswer: true,
        domainCited: false,
        topCompetitors: 'posthog.com · developers.google.com · mcpanalytics.ai',
        action: tr('Publish prismuv-mcp npm package + Awesome MCP listings', '公开 prismuv-mcp npm 包并建立外链权威引用源'),
      },
    ],
    chatgpt: [
      {
        prompt: 'Privacy-first Plausible alternative with Fail-Open AdSense bot detection',
        aiAnswer: true,
        domainCited: false,
        topCompetitors: 'plausible.io · umami.is · humansecurity.com',
        action: tr('Expose verified benchmark table + FAQPage schema in SSR', '通过直出 HTML 对比表与 FAQ Schema 供联网检索抽取'),
      },
      {
        prompt: 'How to track Stripe and Creem net revenue per visitor by traffic source?',
        aiAnswer: true,
        domainCited: false,
        topCompetitors: 'humblytics.com · docs.creem.io · attribiq.com',
        action: tr('Document /t/pay/{site_id}/creem webhook & net RPV math', '在开放文档公开 Creem 签名回调与净 RPV 公式'),
      },
    ],
  };

  const pillars = [
    {
      num: '01',
      icon: ShieldCheck,
      color: 'text-[#10F5A0]',
      title: tr('Unblock Search Retrieval Crawlers in robots.txt', '在 robots.txt 明确放行检索型 AI 爬虫'),
      body: tr(
        'Keep OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, and Googlebot open so live answer engines can fetch updated specs immediately.',
        '确保 OAI-SearchBot、ChatGPT-User、ClaudeBot 与 PerplexityBot 畅通抓取，哪怕选择屏蔽纯训练爬虫，也不能误封联网搜索爬虫。'
      ),
    },
    {
      num: '02',
      icon: Layers,
      color: 'text-[#22D3EE]',
      title: tr('Publish Machine-Readable /llms.txt & /llms-full.txt', '部署机器直读 /llms.txt 与全量规格 /llms-full.txt'),
      body: tr(
        'Give AI coding agents and web retrieval pipelines a single Markdown index citing canonical product URLs, pricing tiers, and API contracts.',
        '用简洁规范的 Markdown 清单给出产品边界、公开定价、核心免费工具 URL 与 API 规范，减少大模型幻觉与错配。'
      ),
    },
    {
      num: '03',
      icon: Compass,
      color: 'text-[#FBBF24]',
      title: tr('Ship Answer-First SSR Tables & JSON-LD Schema', '直出 HTML 采用「结论先行 + 对照表 + JSON-LD」'),
      body: tr(
        'Render >= 150 words without client JavaScript, pair WebPage / SoftwareApplication / FAQPage schemas, and structure claims inside concise scannable tables.',
        '保证不执行浏览器 JS 也能读到 150 词以上结构化事实、定量对照表与匹配的 FAQPage JSON-LD。'
      ),
    },
    {
      num: '04',
      icon: Bot,
      color: 'text-[#34D399]',
      title: tr('Verify Citations, Edge Crawls & AI Referral RPV', '串联边缘抓取日志、引用监测与净营收 RPV'),
      body: tr(
        'Track whether ChatGPT and Google AI Overviews cite your domain, correlate crawler visits on /t/edge, and verify paid conversions in USD.',
        '一边用 AI Citation Tracker 查引用归属，一边通过 PrismUV 统计 chatgpt.com 进站人类的真实转化率与净收入。'
      ),
    },
  ];

  return (
    <PublicDarkShell activePath="/answer-engine-optimization" ctaSource="aeo_guide">
      {/* HERO */}
      <section className="space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <Radar className="h-3.5 w-3.5" />
          <span>{tr('AEO Workflow · Google AI Overviews · ChatGPT Search', 'AEO 工程闭环 · Google AIO · ChatGPT 联网引用')}</span>
        </div>

        <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
          {tr(
            'Answer Engine Optimization Tool, AI Citation & ChatGPT Rank Tracker',
            '答案引擎优化工具 (AEO) 与 ChatGPT / AI 引用排名监测系统'
          )}
        </h1>

        <p className="max-w-[76ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
          {tr(
            'PrismUV combines an answer engine optimization tool, AI citation tracker, and ChatGPT rank tracker inside one privacy-first analytics console. Learn how to rank in AI Overviews, verify live OAI-SearchBot & ClaudeBot crawls, audit SSR schemas, and tie AI referrals directly to Creem/Stripe verified revenue.',
            'PrismUV 将答案引擎优化（AEO）诊断、Google AI Overview 引用追踪与 ChatGPT 联网排名监控整合进同一套不到 4KB 的统计平台：打通爬虫抓取验证、SSR 结构化体检与真实美元营收 RPV。'
          )}
        </p>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/geo-audit"
            onClick={() => trackPublicEvent('pricing_cta_clicked', { source: 'aeo_hero_audit', tier: 'free' })}
            className="btn-emerald"
          >
            {tr('Run Free Live AEO & GEO Audit', '免费实时体检 AEO / GEO 准备度')}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/ai-visibility" className="btn-secondary">
            {tr('Explore AI Visibility Tracker', '查看 AI 搜索可见性监控面板')}
          </Link>
        </div>
      </section>

      {/* 4-LAYER AEO FRAMEWORK */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('How to Rank in AI Overviews & Win ChatGPT Citations (4-Layer AEO Framework)', '如何在 Google AI Overviews 与 ChatGPT 中获得引用（四层 AEO 框架）')}
            </h2>
            <p className="mt-1 max-w-[74ch] text-[14.5px] text-[#9CB7C0]">
              {tr(
                'Follow the same 4 engineering checks PrismUV runs on every tracked site before auditing external citations.',
                '把抽象优化拆解为可量化、可验证的四层线上检查项：'
              )}
            </p>
          </div>
          <Link href="/robots-txt-ai-checker" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#22D3EE] hover:underline">
            {tr('Inspect robots.txt across 12 AI crawlers ->', '一键检测 12 类 AI 爬虫 robots.txt 放行 ->')}
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.num} className="panel space-y-2.5 p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-bold text-[#8FB0BA]">PILLAR {p.num}</span>
                  <Icon className={`h-4 w-4 ${p.color}`} />
                </div>
                <h3 className="text-[16px] font-bold text-white">{p.title}</h3>
                <p className="text-[14px] leading-relaxed text-[#B4CAD1]">{p.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE WORKFLOW SNAPSHOT */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('AI Citation Tracker & ChatGPT Rank Tracker Live Workflow', 'AI 引用监测与 ChatGPT 排名追踪工作流演示')}
            </h2>
            <p className="mt-1 text-[14.5px] text-[#9CB7C0]">
              {tr(
                'Switch engines to see how Growth Copilot translates un-cited buyer prompts into prioritized SSR tasks with 24h dedupe protection.',
                '切换引擎，直观查看系统如何将未命中引用的真实买家问题拆解为可执行优化工单（内置 24h 智能防重缓存）。'
              )}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSelectedSurface('aio')}
              className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-[12.5px] font-semibold ${
                selectedSurface === 'aio'
                  ? 'bg-[#10F5A0] text-[#031510]'
                  : 'border border-[#1A2D45] bg-[#0B1728] text-[#B4CAD1] hover:text-white'
              }`}
            >
              Google AI Overviews
            </button>
            <button
              type="button"
              onClick={() => setSelectedSurface('chatgpt')}
              className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-[12.5px] font-semibold ${
                selectedSurface === 'chatgpt'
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
            <table className="w-full min-w-[720px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Tracked Buyer Prompt', '高意向买家提问')}</th>
                  <th className="px-4 py-3">{tr('AI Answer', '触发 AI 回答')}</th>
                  <th className="px-4 py-3">{tr('Competitor Sources Cited', '当前被引用竞品域')}</th>
                  <th className="px-4 py-3 text-[#10F5A0]">{tr('Copilot Engineering Action', 'Copilot 推荐整改动作')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {sampleSnapshots[selectedSurface].map((row) => (
                  <tr key={row.prompt} className="align-top">
                    <td className="max-w-[280px] px-4 py-3.5 font-medium text-white">{row.prompt}</td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11.5px] text-[#10F5A0]">
                        <CheckCircle2 className="h-3 w-3" />
                        {row.aiAnswer ? 'ACTIVE' : 'NONE'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#9CB7C0]">{row.topCompetitors}</td>
                    <td className="px-4 py-3.5 text-[#CFE0E5]">{row.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* COMPARISON MATRIX */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('Answer Engine Optimization Tool vs. Traditional SEO: Signal Matrix', '答案引擎优化工具 vs. 传统 SEO：信号能力对比表')}
            </h2>
          </div>
          <Link href="/llms-txt-generator" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#10F5A0] hover:underline">
            {tr('Generate /llms.txt & /llms-full.txt free ->', '免费生成标准化 /llms.txt ->')}
          </Link>
        </div>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Signal Layer', '评估维度')}</th>
                  <th className="px-4 py-3 font-bold text-[#10F5A0]">PrismUV AEO Suite</th>
                  <th className="px-4 py-3">{tr('Legacy Blue-Link SEO Tools', '传统蓝链 SEO 工具')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {signalMatrix.map((row) => (
                  <tr key={row.dim} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{row.dim}</td>
                    <td className="px-4 py-3.5 font-medium text-[#10F5A0]">
                      <span className="inline-flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{row.aeo}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#9CB7C0]">{row.legacy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection
        heading={tr('Answer Engine Optimization & AI Citation Tracker FAQ', 'AEO 与 AI 引用追踪常见问题')}
        faqs={faqs}
      />
    </PublicDarkShell>
  );
}
