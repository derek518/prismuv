'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, Copy, Languages, ShieldCheck } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useI18n } from '@/components/I18nProvider';

export interface VsFaqItem {
  qEn: string;
  qZh: string;
  aEn: string;
  aZh: string;
}

export function VsPlausibleClient({ faqs }: { faqs: VsFaqItem[] }) {
  const { lang, toggleLang, tr } = useI18n();
  const [copiedKey, setCopiedKey] = useState('');

  const trackCta = (tier: string) => {
    try {
      (window as unknown as { pvuv?: (...a: unknown[]) => void }).pvuv?.('event', 'pricing_cta_clicked', {
        source: 'vs_plausible',
        tier,
      });
    } catch {}
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const tagSnippet = '<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>';

  const rows = [
    {
      dim: tr('Single-Script Footprint', '接入脚本文本与体积'),
      prism: tr('3.9 KB gzip (~8.2 KB raw), pre-configured via /s/{site_id}/prismuv.js', '3.9 KB gzip（约 8.2 KB），单文件预配置免手动属性'),
      plausible: tr('~1 KB core script + manual extension scripts for goals/outbound', '约 1 KB 核心脚本，事件与出站追踪需追加扩展文件'),
      umami: tr('~2 KB tracker.js, manual data-website-id setup', '约 2 KB tracker.js，需手动配置 Website ID'),
      ga4: tr('~90+ KB gtag.js + Google Tag Manager containers', '约 90+ KB gtag.js，通常还需 GTM 容器管理'),
    },
    {
      dim: tr('Bot & Datacenter IVT Separation', '机房爬虫与刷量识别隔离'),
      prism: tr('3-layer score: WebDriver/canvas + behavioral + ASN into Clean / Crawler / Suspect / Bot', '三层评分：自动化指纹 + 交互启发 + 机房 ASN 四维隔离'),
      plausible: tr('Basic open-source robot user-agent / datacenter heuristic filtering', '开源基础 UA 黑名单与简单过滤'),
      umami: tr('Basic crawler user-agent list; no Fail-Open behavioral scoring', '基础 Crawler UA 过滤，无实时行为风控评分'),
      ga4: tr('Opaque automated bot exclusion; mixes undetected headless traffic into sessions', '黑盒弱过滤，无法拦截无头浏览器脚本混入指标'),
    },
    {
      dim: tr('AdSense Fail-Open Shield (<300ms)', 'AdSense 广告防误伤拦截'),
      prism: tr('Built-in pre-bid /t/v verdict (Shadow counterfactual simulator, Loose/Balanced/Strict)', '原生支持广告渲染前 300ms 毫秒鉴权与沙盒误伤预估'),
      plausible: tr('Not supported', '不支持'),
      umami: tr('Not supported', '不支持'),
      ga4: tr('Not supported', '不支持'),
    },
    {
      dim: tr('Edge AI Crawler Radar (/t/edge)', 'AI 搜索引擎边缘抓取雷达'),
      prism: tr('First-party logs for OAI-SearchBot, GPTBot, ChatGPT-User, ClaudeBot & PerplexityBot', '第一方记录 OAI-SearchBot、GPTBot、ClaudeBot 与 PerplexityBot 路径级抓取'),
      plausible: tr('Not tracked at origin/edge', '不采集服务端或边缘 AI 爬虫日志'),
      umami: tr('Not tracked at origin/edge', '不采集边缘 AI 爬虫日志'),
      ga4: tr('Not tracked (bots do not reliably execute JS tags)', '无法统计无头或只读 HTML 的 AI 爬虫'),
    },
    {
      dim: tr('AI Citation & Search Engine Visibility', 'AI 回答引用与搜索引擎监测'),
      prism: tr('Google AI Overview + ChatGPT Web citation tracking (24h dedupe), DataForSEO SERP & GSC', '内置 Google AIO + ChatGPT 联网引用（24h 缓存），整合排名与 GSC 进站词'),
      plausible: tr('Google Search Console keyword import only; zero AI answer probes', '仅支持导入 GSC 搜索词，无 AI 回答引用追踪'),
      umami: tr('Search referrer counts only', '仅展示基础搜索引擎引荐来路'),
      ga4: tr('Session referrer labels + Search Console link only', '仅支持基础来源与 GSC 关联，无 AI 回答监测'),
    },
    {
      dim: tr('GEO Audits & Machine Endpoints', 'GEO 全站体检与机读入口生成'),
      prism: tr('50-page /sitemap.xml GEO audit + llms.txt, llms-full.txt & FAQPage JSON-LD generator', '单次 50 页全站 Sitemap GEO 体检 + 一键生成 llms-full.txt 与 JSON-LD'),
      plausible: tr('Not included', '无此能力'),
      umami: tr('Not included', '无此能力'),
      ga4: tr('Not included', '无此能力'),
    },
    {
      dim: tr('Payment-Verified Revenue & RPV', '支付网关核验营收与 RPV'),
      prism: tr('Signed Creem & Stripe webhooks deducting refunds into Net USD RPV by source & AI engine', 'Creem / Stripe 签名回调自动扣除退款，按渠道与 AI 引擎算准净 RPV'),
      plausible: tr('Client-side custom revenue prop (no server refund sync or Creem webhook)', '仅靠前端上报金额，无法同步退款或对账'),
      umami: tr('Client event properties or custom revenue queries without payment gateway webhooks', '依赖前端自定义事件属性，无网关回调校验'),
      ga4: tr('Client/server purchase tags + native Google Ads ROAS bidding integration', '支持电商埋点与 Google Ads 投放 ROAS 自动出价'),
    },
    {
      dim: tr('MCP Server & AI Coding Workflow', 'MCP 与 AI 编程助手协作'),
      prism: tr('Native 36-tool prismuv-mcp server, /docs/prismuv-skill.md & Growth Copilot work orders', '原生 36 项 MCP 工具、Agent Skill 文档与 Growth Copilot 自动出单'),
      plausible: tr('REST Stats API v2; no official MCP or Copilot remediation workflow', '仅提供统计 REST API，无原生 MCP 或优化闭环'),
      umami: tr('REST API; no native MCP server or GEO remediation generator', '仅提供常规 REST API'),
      ga4: tr('Complex GA4 Data API with OAuth & quota management', '接口与 OAuth 鉴权较重，AI 助手极难零配置接通'),
    },
    {
      dim: tr('Release-Linked JS Error Monitoring', '关联发版的前端崩溃追踪'),
      prism: tr('Captures window errors & Web Vitals P75 tagged by data-release', '采集核心页面 P75 性能与按 release 发版号分组的 JS 异常'),
      plausible: tr('Optional 404 tracking only; no JS stacktraces', '不支持前端 JS 堆栈追踪'),
      umami: tr('Not included', '不包含 JS 报错堆栈追踪'),
      ga4: tr('Requires custom exception events; not release-grouped out of the box', '需手动配置异常事件，无发布版本回归视角'),
    },
    {
      dim: tr('Pricing & Self-Hosting Model', '价格与私有化部署机制'),
      prism: tr('Self-hosted $0 (Apache/Docker + PG 17). Cloud Free $0 / Pro $19/mo (Creem & Stripe)', '开源 Docker + PostgreSQL 17 免费自部署；云端 Free $0 / Pro $19 月（支持支付宝/Stripe）'),
      plausible: tr('Self-hosted CE free; Managed Cloud starts $9/mo (scales by pageviews)', '自部署社区版免费；官方云端 $9/月起，按 PV 阶梯涨价'),
      umami: tr('Open-source self-hosted free; Cloud starts $0 hobby / $20/mo Pro', '自部署免费；官方云端 Hobby 免费，Pro $20/月起'),
      ga4: tr('Free tier (sampled / BigQuery export billing for large properties)', '基础免费，大规模原始明细需开通 BigQuery 计费'),
    },
  ];

  return (
    <div data-theme="darkroom" className="min-h-screen bg-[#050914] text-[#EEF6F5]">
      <header className="border-b border-[#14253B] bg-[#070F1E]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="inline-flex min-h-[40px] items-center hover:opacity-90">
              <PrismMark size={24} variant="dark" />
            </Link>
            <nav aria-label={tr('Comparison navigation', '对比页导航')} className="hidden items-center gap-4 text-[13px] font-medium text-[#A4C1CA] md:flex">
              <Link href="/" className="inline-flex min-h-[36px] items-center px-1.5 hover:text-white">
                {tr('Home', '官网首页')}
              </Link>
              <Link href="/docs" className="inline-flex min-h-[36px] items-center px-1.5 hover:text-white">
                {tr('Docs & MCP', '文档与 MCP')}
              </Link>
              <Link href="/live/lokadrop" className="inline-flex min-h-[36px] items-center px-1.5 hover:text-white">
                {tr('Live Telemetry Sample', '真实公开数据样例')}
              </Link>
              <a href="/llms-full.txt" className="inline-flex min-h-[36px] items-center px-1.5 font-mono text-[12px] hover:text-white">
                /llms-full.txt
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[12.5px] font-medium text-[#EBF4F3] hover:bg-white/10"
            >
              <Languages className="h-3.5 w-3.5 text-[#10F5A0]" />
              <span>{lang === 'en' ? '中文' : 'EN'}</span>
            </button>
            <Link
              href="/app/sites/new"
              onClick={() => trackCta('header_signup')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#10F5A0] px-4 py-1.5 text-[12.5px] font-bold text-[#031510] hover:opacity-90"
            >
              {tr('Try Free', '免费试用')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-14 px-4 py-12 sm:px-6">
        {/* Answer-First Verdict */}
        <section className="space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{tr('Verified December 2026 · Same-Criteria Benchmark (PrismUV v3.3.0)', '2026 年 12 月同口径核验 · PrismUV v3.3.0 工程选型评测')}</span>
          </div>

          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr(
              'PrismUV vs. Plausible, Umami & GA4: When to Switch and What Stays Better in Incumbents',
              'PrismUV 对比 Plausible、Umami 与 GA4：何时值得替换，各自又有什么边界？'
            )}
          </h1>

          <div className="panel border-l-4 border-l-[#10F5A0] p-6">
            <h2 className="text-[14px] font-bold uppercase tracking-wider text-[#10F5A0]">
              {tr('Direct Verdict (Answer-First Summary)', '核心结论（同口径对比）')}
            </h2>
            <p className="mt-2 max-w-[78ch] text-[15px] leading-relaxed text-[#CFE0E5]">
              {tr(
                'Plausible and Umami excel when you only need a lightweight cookie-free pageview counter. GA4 remains unmatched if your acquisition runs heavily on Google Ads automated ROAS bidding. Choose PrismUV when automated scraper traffic distorts conversion metrics, AdSense needs 300ms Fail-Open IVT protection, or you want AI crawler telemetry (OAI-SearchBot/ClaudeBot), Google AI Overview / ChatGPT citations, and Creem/Stripe verified RPV revenue in one 3.9 KB script.',
                '如果你的唯一诉求是“极简免 Cookie PV 统计看板”，Plausible 和 Umami 已经足够好用；如果你重度依赖 Google Ads 的转化回传自动出价，GA4 依然具备原生优势。当你遇到机房脚本污染转化率、需要保护 Google AdSense 账号免受无效流量威胁，或需要监控 OAI-SearchBot / ClaudeBot 抓取、追踪 Google AIO / ChatGPT 引用并同步 Creem/Stripe 真实净营收时，PrismUV 能用一行 3.9 KB 脚本替代原本 3–4 套独立工具。'
              )}
            </p>
          </div>
        </section>

        {/* 10-Row Same-Criteria Matrix */}
        <section className="space-y-4">
          <h2 className="font-display text-[1.65rem] font-bold text-white">
            {tr('10-Point Side-by-Side Technical Comparison', '10 项核心能力同口径对照表')}
          </h2>
          <p className="max-w-[68ch] text-[14.5px] text-[#9CB7C0]">
            {tr(
              'Evaluated against documented production capabilities verified on December 4, 2026 across script footprint, traffic filtering, monetization safety, AI discovery, and agent readiness.',
              '基于 2026 年 12 月 4 日可公开核验的产品文档与线上实测版本整理。'
            )}
          </p>

          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13.5px]">
                <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                  <tr>
                    <th className="px-4 py-3">{tr('Capability Dimension', '评估维度')}</th>
                    <th className="px-4 py-3 font-bold text-[#10F5A0]">PrismUV 3.3</th>
                    <th className="px-4 py-3">Plausible Analytics</th>
                    <th className="px-4 py-3">Umami</th>
                    <th className="px-4 py-3">Google Analytics 4</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14253B]">
                  {rows.map((r) => (
                    <tr key={r.dim} className="align-top">
                      <td className="px-4 py-3.5 font-semibold text-white">{r.dim}</td>
                      <td className="px-4 py-3.5 font-medium text-[#10F5A0]">{r.prism}</td>
                      <td className="px-4 py-3.5 text-[#B4CAD1]">{r.plausible}</td>
                      <td className="px-4 py-3.5 text-[#B4CAD1]">{r.umami}</td>
                      <td className="px-4 py-3.5 text-[#B4CAD1]">{r.ga4}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Honest Decision Boundaries */}
        <section className="grid gap-6 md:grid-cols-2">
          <div className="panel space-y-3 p-6">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              {tr('When Plausible, Umami, or GA4 Still Fits Best', '什么时候没必要切换，继续用原有工具就好？')}
            </h2>
            <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#B4CAD1]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#22D3EE]" />
                <span>{tr('Personal blogs or static portfolios that only care about top referrers and daily pageviews without ad monetization or AI search tracking.', '仅关注每日 PV 和来源排名的个人博客，没有 AdSense 广告收益防护与 AI 引用追踪需求。')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#22D3EE]" />
                <span>{tr('Paid-acquisition teams deeply tied to Google Ads automated conversion bidding and Cross-Device BigQuery data warehouses (GA4 native moat).', '重度依赖 Google Ads 投放自动出价、需要回传 Google Ads 生态转换的广告投放团队（GA4 原生生态优势仍在）。')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#22D3EE]" />
                <span>{tr('Organizations requiring strict EU-hosted managed SaaS contracts with zero custom server maintenance (Plausible Cloud managed tier).', '合同明确要求欧盟托管且完全无需自研工具链集成的传统团队。')}</span>
              </li>
            </ul>
          </div>

          <div className="panel border-t-2 border-t-[#10F5A0] space-y-3 p-6">
            <h2 className="font-display text-[1.25rem] font-bold text-white">
              {tr('When Switching to PrismUV Pays Off Immediately', '哪些场景迁移到 PrismUV 会立刻见效？')}
            </h2>
            <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#B4CAD1]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#10F5A0]" />
                <span>{tr('Online utility sites & programmatic content hubs running Google AdSense that cannot afford bot click floods risking account limits.', '接入了 Google AdSense 的工具站或内容站：需要在不影响真人广告展现（300ms Fail-Open）的前提下拦截高危机器流量。')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#10F5A0]" />
                <span>{tr('Indie SaaS & AI web products billing on Creem or Stripe that want net USD RPV per keyword, landing page, and ChatGPT citation.', '使用 Creem（支付宝）/ Stripe 收款的出海 SaaS：想看清哪个关键词、ChatGPT 引流或落地页带来了扣除退款后的真实净收入与 RPV。')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[#10F5A0]" />
                <span>{tr('Teams using Cursor, Claude Code, or Codex that want Growth Copilot + 36 MCP tools inspecting GEO scores and fixing regressions directly.', '高频使用 AI 编程助手的团队：直接通过 MCP 查线上数据、巡检 Sitemap GEO 与 AI 引用并自动定位报错。')}</span>
              </li>
            </ul>
          </div>
        </section>

        {/* 3-Step Migration Checklist */}
        <section className="panel space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[1.45rem] font-bold text-white">
                {tr('3-Step Side-by-Side Migration (Run Parallel Before Removing Old Tags)', '三步无痛迁移方案（支持与 Plausible / Umami 并行对比）')}
              </h2>
              <p className="mt-1 text-[14px] text-[#9CB7C0]">
                {tr(
                  'PrismUV runs safely alongside Plausible, Umami, or GA4 during your verification window so you can compare Clean Human UV vs. unfiltered sessions before cutting over.',
                  '可以在过渡期内与现有统计代码并行挂靠几天，实测对比“真实人类 UV”与原始统计口径差异后再下线旧脚本。'
                )}
              </p>
            </div>
            <Link
              href="/app/sites/new"
              onClick={() => trackCta('migration_signup')}
              className="btn-emerald shrink-0"
            >
              {tr('Create Site & Get Script', '生成专属一行脚本')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-[#172A42] bg-[#081222] p-4">
              <div className="font-mono text-[12px] font-bold text-[#10F5A0]">STEP 01</div>
              <h3 className="mt-1 font-semibold text-white">{tr('Add 1-Line /s/{site_id}/prismuv.js', '注入一行单文件脚本')}</h3>
              <p className="mt-1.5 text-[13px] text-[#9CB7C0]">
                {tr('Drop the single pre-configured tag into <head> or Next.js RootLayout — no external containers required.', '放到 <head> 或全局根布局即可，无需配置第三方容器。')}
              </p>
            </div>
            <div className="rounded-lg border border-[#172A42] bg-[#081222] p-4">
              <div className="font-mono text-[12px] font-bold text-[#22D3EE]">STEP 02</div>
              <h3 className="mt-1 font-semibold text-white">{tr('Map Conversion Events & Checkout vid()', '对接核心转化事件与支付归因')}</h3>
              <p className="mt-1.5 text-[13px] text-[#9CB7C0]">
                {tr('Call window.pvuv?.("event", "tool_run_success") and pass window.pvuv?.vid?.() into Creem/Stripe metadata.prism_vid.', '在工具完成或支付回调中关联 window.pvuv?.vid?.()，即可自动算准净 RPV。')}
              </p>
            </div>
            <div className="rounded-lg border border-[#172A42] bg-[#081222] p-4">
              <div className="font-mono text-[12px] font-bold text-[#FBBF24]">STEP 03</div>
              <h3 className="mt-1 font-semibold text-white">{tr('Optional First-Party /_t Edge Proxy', '可选 /_t/* 第一方边缘代理')}</h3>
              <p className="mt-1.5 text-[13px] text-[#9CB7C0]">
                {tr('Enable Worker or Nginx /_t/edge forwarding using your per-site PRISMUV_EDGE_SECRET in Site Credentials to log AI crawlers cleanly.', '在站点凭证页一键复制独立 PRISMUV_EDGE_SECRET 配入服务端或 Worker，即可解锁边缘 AI 爬虫雷达。')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#040914] px-4 py-3">
            <code className="overflow-x-auto whitespace-nowrap font-mono text-[12.5px] text-[#D8EAE7]">{tagSnippet}</code>
            <button
              type="button"
              onClick={() => copyText('vs-tag', tagSnippet)}
              className="btn-secondary shrink-0 px-3 py-1 text-[12px]"
            >
              {copiedKey === 'vs-tag' ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'vs-tag' ? tr('Copied', '已复制') : tr('Copy Tag', '复制标签')}
            </button>
          </div>
        </section>

        {/* Native <details> FAQ synced 1:1 with FAQPage JSON-LD */}
        <section className="space-y-5">
          <h2 className="font-display text-[1.55rem] font-bold text-white">
            {tr('Migration & Architecture FAQ', '迁移与架构常见问题')}
          </h2>
          <div className="panel divide-y divide-[#14253B] overflow-hidden">
            {faqs.map((item, idx) => (
              <details key={item.qEn} open={idx === 0} className="group">
                <summary className="flex min-h-[52px] w-full cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-white hover:bg-[#0D1A2D] [&::-webkit-details-marker]:hidden">
                  <span className="text-[14.5px]">{lang === 'zh' ? item.qZh : item.qEn}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <div className="max-w-[72ch] px-5 pb-4 text-[14px] leading-relaxed text-[#B4CAD1]">
                  <p className="m-0">{lang === 'zh' ? item.aZh : item.aEn}</p>
                </div>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#14253B] bg-[#040812] py-8 text-[13px] text-[#8FB0BA]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <span>PrismUV · {tr('Same-Criteria Plausible, Umami & GA4 Alternative', '面向独立站与出海 SaaS 的新一代数据统计与 GEO 平台')}</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/" className="hover:text-white">{tr('Home', '首页')}</Link>
            <Link href="/docs" className="hover:text-white">{tr('Docs', '文档')}</Link>
            <Link href="/live/lokadrop" className="hover:text-white">LokaDrop Live</Link>
            <a href="/llms-full.txt" className="hover:text-white">/llms-full.txt</a>
            <Link href="/privacy" className="hover:text-white">{tr('Privacy', '隐私政策')}</Link>
            <Link href="/terms" className="hover:text-white">{tr('Terms', '服务条款')}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
