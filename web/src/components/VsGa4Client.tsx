'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, ShieldCheck } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

export function VsGa4Client({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [copied, setCopied] = useState(false);

  const tagSnippet = '<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>';

  const copyTag = () => {
    navigator.clipboard?.writeText(tagSnippet);
    setCopied(true);
    trackPublicEvent('copy_1line_js', { source: 'vs_ga4' });
    setTimeout(() => setCopied(false), 1800);
  };

  const rows = [
    {
      dim: tr('GDPR Compliance & Cookie Banners', 'GDPR 合规与 Cookie 弹窗要求'),
      prism: tr('GDPR compliant web analytics: zero cookies by default, daily salted IP SHA-256 hashing', '开箱即用的零 Cookie 与日轮转 IP 哈希，免挂烦人 Cookie 横幅'),
      ga4: tr('Relies on client cookies/IDs across Google properties; triggers CMP consent banners & signal loss', '依赖跨站 Cookie 与客户 ID，必须弹合规授权框且拒收即丢数据'),
    },
    {
      dim: tr('Script Weight & Core Web Vitals (LCP/INP)', '脚本体积与页面性能影响'),
      prism: tr('3.9 KB gzip (~8.2 KB raw) single pre-configured bundle (/s/{site}/prismuv.js)', '仅 3.9 KB gzip（约 8.2 KB），单文件预配置极速加载'),
      ga4: tr('~90+ KB gtag.js plus Google Tag Manager containers and third-party network roundtrips', '约 90+ KB gtag.js，常叠加 GTM 容器拖慢首屏加载与 TBT'),
    },
    {
      dim: tr('Bot, WebDriver & Datacenter IVT Separation', '机房脚本与无效流量隔离'),
      prism: tr('3-layer scoring into Clean Human / AI Crawler / Suspect / Bot with visible audit reasons', '三层风控把真实人类、AI 爬虫与机房脚本彻底拆开，原因全透明'),
      ga4: tr('Opaque auto-exclusion only; undetected headless scrapers inflate active users and bounce', '黑盒默认过滤，大量无头自动化脚本照样混入活跃用户与漏斗'),
    },
    {
      dim: tr('AdSense 300ms Fail-Open IVT Shield', 'Google AdSense 广告前防刷护盾'),
      prism: tr('Pre-bid /t/v verdict within 300ms + Shadow counterfactual simulator before ads render', '广告渲染前 300ms 内完成风险判定与误伤沙盒预估，超时自动放行'),
      ga4: tr('Not supported (reports post-hoc hits without gating ad units)', '不支持广告渲染前防刷拦截'),
    },
    {
      dim: tr('AI Crawler Edge Telemetry (/t/edge)', 'AI 爬虫边缘实时监测'),
      prism: tr('Logs OAI-SearchBot, GPTBot, ChatGPT-User, ClaudeBot & PerplexityBot fetches per path', '第一方记录主流 AI 搜索与训练爬虫对各页面的实时抓取频次'),
      ga4: tr('Blind to AI crawlers (HTML scrapers do not fire gtag.js)', '盲区：绝大多数 AI 爬虫不执行 gtag.js，报表完全看不见'),
    },
    {
      dim: tr('GEO Audits & AI Citation Monitoring', 'GEO 体检与 AI 引用监测'),
      prism: tr('50-page Sitemap GEO audit, llms-full.txt generator & Google AIO / ChatGPT citation tracking', '全站 Sitemap GEO 巡检、llms.txt 生成与 Google AIO / ChatGPT 引用探测'),
      ga4: tr('Not included (Search Console integration shows organic clicks only)', '无 GEO 体检或 AI 回答引用追踪'),
    },
    {
      dim: tr('Revenue Verification & RPV (Creem / Stripe)', '真实支付净营收与 RPV 归因'),
      prism: tr('HMAC-signed server webhooks automatically deduct refunds into Net USD RPV by source & AI engine', '服务端签名回调核账并自动扣减退款，算清每个来源的真实 RPV'),
      ga4: tr('Browser JS purchase events dropped by ad blockers; no native Creem webhook refund sync', '依赖前端购买埋点，易被广告拦截插件屏蔽且无实时退款冲减'),
    },
    {
      dim: tr('UI Simplicity & Team Onboarding', '上手复杂度与报表直观度'),
      prism: tr('Single-screen cockpit (Clean UV, Funnels, Vitals, RPV) in plain English or 中文', '单屏直观工作台，开箱即看干净 UV、转化漏斗与异常崩溃'),
      ga4: tr('Steep learning curve, thresholded explorations, delayed 24–48h standard reports', '配置门槛高、探索报表常触发数据采样或延迟 24–48 小时才出数'),
    },
    {
      dim: tr('Google Ads ROAS & Cross-Property Remarketing', 'Google Ads 投放归因与再营销（GA4 优势）'),
      prism: tr('Focuses on organic SEO/GEO, AI search & first-party revenue; does not feed Google Ads audiences', '聚焦自然 SEO/GEO 与 AI 引流变现，不回传 Google Ads 竞价人群'),
      ga4: tr('Native bidirectional Google Ads ROAS bidding & audience remarketing lists', '原生无缝打通 Google Ads 竞价优化与受众再营销（不可替代场景）'),
    },
    {
      dim: tr('Data Ownership & Self-Hosting', '数据主权与私有化部署'),
      prism: tr('Self-host on your own PostgreSQL 17 with zero per-event fees, or Cloud Free $0 / Pro $19/mo', '支持 Docker + PostgreSQL 17 免费私有部署，云端 Free $0 / Pro $19 月'),
      ga4: tr('Free tier with data retention caps & raw row export billed in Google Cloud BigQuery', '云端托管无法自部署，原始明细导出需开通 GCP BigQuery 按量计费'),
    },
  ];

  return (
    <PublicDarkShell activePath="/vs/ga4" ctaSource="vs_ga4">
      {/* ANSWER-FIRST VERDICT */}
      <section className="space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{tr('Verified December 2026 · Privacy-First Google Analytics 4 Replacement Guide', '2026 年 12 月核验 · 隐私合规且不丢数据的 GA4 替代选型评测')}</span>
        </div>

        <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
          {tr(
            'PrismUV vs. Google Analytics 4: A Lightweight, Privacy-First GA4 Alternative',
            'PrismUV 对比 Google Analytics 4：更轻、合规且懂 AI 流量的 GA4 替代方案'
          )}
        </h1>

        <div className="panel border-l-4 border-l-[#10F5A0] p-6">
          <h2 className="text-[14px] font-bold uppercase tracking-wider text-[#10F5A0]">
            {tr('Direct Verdict: When to Replace GA4 With PrismUV', '核心结论：什么时候该选 PrismUV 作为 Google Analytics 替代？')}
          </h2>
          <p className="mt-2 max-w-[78ch] text-[15px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Keep GA4 if paid Google Ads ROAS bidding and YouTube remarketing audiences drive your business. Switch to PrismUV when you want a fast 3.9 KB GDPR compliant web analytics alternative that eliminates cookie banners, strips datacenter bot inflation from funnels, guards Google AdSense against invalid traffic, and tracks ChatGPT/OAI-SearchBot discovery alongside verified Stripe & Creem RPV.',
              '如果你的核心增长靠 Google Ads 自动出价和再营销人群包，建议继续保留 GA4。如果你想要一款仅 3.9 KB、免 Cookie 弹窗的 GDPR 合规 Google Analytics 替代工具——能把机房假量彻底踢出报表、300ms 护航 AdSense 广告账户，同时看清 OAI-SearchBot / ClaudeBot 抓取与 Stripe/Creem 真实净收入——PrismUV 可以用极低门槛立即接管核心增长分析。'
            )}
          </p>
        </div>
      </section>

      {/* 10-POINT COMPARISON TABLE */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('GDPR Compliant Web Analytics: 10-Point PrismUV vs. GA4 Comparison', '10 项工程能力同口径对照：PrismUV vs. GA4')}
            </h2>
            <p className="mt-1 text-[14.5px] text-[#9CB7C0]">
              {tr(
                'Same-criteria evaluation comparing PrismUV v3.3.0 against Google Analytics 4 for utility tools, content publishers, and indie SaaS.',
                '围绕脚本开销、合规隐私、防刷与 AI 可观测能力，对比两者的真实工程差异。'
              )}
            </p>
          </div>
          <Link href="/vs/plausible" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#22D3EE] hover:underline">
            {tr('Also compare PrismUV vs. Plausible & Umami ->', '查看同时对比 Plausible 与 Umami 评测 ->')}
          </Link>
        </div>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Evaluation Dimension', '评估维度')}</th>
                  <th className="px-4 py-3 font-bold text-[#10F5A0]">PrismUV 3.3</th>
                  <th className="px-4 py-3">Google Analytics 4 (GA4)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {rows.map((r) => (
                  <tr key={r.dim} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{r.dim}</td>
                    <td className="px-4 py-3.5 font-medium text-[#10F5A0]">{r.prism}</td>
                    <td className="px-4 py-3.5 text-[#B4CAD1]">{r.ga4}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* HONEST DECISION BOUNDARIES */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="panel space-y-3 p-6">
          <h2 className="font-display text-[1.25rem] font-bold text-white">
            {tr('When to Keep Google Analytics 4', '什么情况下应该继续保留 GA4？')}
          </h2>
          <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#B4CAD1]">
            <li className="flex items-start gap-2.5">
              <Check className="mt-1 h-4 w-4 shrink-0 text-[#22D3EE]" />
              <span>{tr('Performance marketing teams bidding aggressively on Google Ads and YouTube campaigns requiring automated conversion feedback.', '重度投放 Google Ads / YouTube 信息流且高度依赖 ROAS 自动回传调优的团队。')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="mt-1 h-4 w-4 shrink-0 text-[#22D3EE]" />
              <span>{tr('Native mobile iOS/Android Firebase app rollups combined into unified Google properties.', '需要将原生 iOS/Android Firebase 应用事件汇总到统一 Google 资产库的大型 App。')}</span>
            </li>
          </ul>
        </div>

        <div className="panel border-t-2 border-t-[#10F5A0] space-y-3 p-6">
          <h2 className="font-display text-[1.25rem] font-bold text-white">
            {tr('When Switching to PrismUV Pays Off Immediately', '哪些站点换成 PrismUV 会立竿见影？')}
          </h2>
          <ul className="space-y-2.5 text-[14px] leading-relaxed text-[#B4CAD1]">
            <li className="flex items-start gap-2.5">
              <Check className="mt-1 h-4 w-4 shrink-0 text-[#10F5A0]" />
              <span>{tr('Ad-monetized content sites & web tools wanting faster Core Web Vitals, clean human counts, and Fail-Open AdSense IVT protection.', '面向欧美日流量的工具站和内容站：既能大幅减轻 JS 负载提速 LCP，又能免 Cookie 弹窗且护航 AdSense。')}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="mt-1 h-4 w-4 shrink-0 text-[#10F5A0]" />
              <span>{tr('SaaS & AI apps wanting ChatGPT/OAI-SearchBot crawler tracking, AI citation alerts, Creem/Stripe net RPV, and 36 MCP tools.', '需要看清 AI 搜索爬虫、ChatGPT 引用占位以及 Stripe / Creem 真实净收入（扣退款后）的出海 SaaS。')}</span>
            </li>
          </ul>
        </div>
      </section>

      {/* 3-STEP ZERO-DOWNTIME MIGRATION */}
      <section className="panel space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.45rem] font-bold text-white">
              {tr('Zero-Downtime GDPR Compliant Web Analytics Migration (3 Steps)', '三步平滑迁移方案（支持与 gtag.js 并行对比验证）')}
            </h2>
            <p className="mt-1 text-[14px] text-[#9CB7C0]">
              {tr(
                'PrismUV uses its own window.prismuv namespace — run alongside GA4 for a few days to measure exact bot inflation before removing gtag.js.',
                'PrismUV 使用独立 window.prismuv 命名空间，过渡期可直接和 GA4 并存，验证完机房水分后再干净下线 gtag。'
              )}
            </p>
          </div>
          <Link
            href="/app/sites/new"
            onClick={() => trackPublicEvent('pricing_cta_clicked', { source: 'vs_ga4_migration', tier: 'free' })}
            className="btn-emerald shrink-0"
          >
            {tr('Replace GA4 in 1 Minute', '1 分钟获取专属一行脚本')}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-[#172A42] bg-[#081222] p-4">
            <div className="font-mono text-[12px] font-bold text-[#10F5A0]">STEP 01</div>
            <h3 className="mt-1 font-semibold text-white">{tr('Drop 1-Line /s/{site}/prismuv.js', '粘贴一行单文件 JS')}</h3>
            <p className="mt-1.5 text-[13px] text-[#9CB7C0]">
              {tr('No GTM containers or consent-mode gymnastics required. Works in HTML, Next.js, Astro, Vite, and WordPress.', '告别繁琐 GTM 容器与 Consent Mode 调试，一行脚本支持所有前端栈。')}
            </p>
          </div>
          <div className="rounded-lg border border-[#172A42] bg-[#081222] p-4">
            <div className="font-mono text-[12px] font-bold text-[#22D3EE]">STEP 02</div>
            <h3 className="mt-1 font-semibold text-white">{tr('Sync GSC & Check GEO Audit', '同步 Search Console 与 GEO 体检')}</h3>
            <p className="mt-1.5 text-[13px] text-[#9CB7C0]">
              {tr('Connect Google Search Console in 1 click to pull incoming queries alongside /geo-audit and AI citation tracking.', '一键关联 GSC 拉取真实搜索曝光词，同步完成全站 Sitemap GEO 体检。')}
            </p>
          </div>
          <div className="rounded-lg border border-[#172A42] bg-[#081222] p-4">
            <div className="font-mono text-[12px] font-bold text-[#FBBF24]">STEP 03</div>
            <h3 className="mt-1 font-semibold text-white">{tr('Connect Stripe/Creem & Retire gtag', '对接支付净营收并下线 GA4')}</h3>
            <p className="mt-1.5 text-[13px] text-[#9CB7C0]">
              {tr('Verify conversion funnels and server-side net RPV, then remove 90 KB+ of heavy GA4 scripts for faster LCP.', '核对转化漏斗与 RPV 无误后，拆掉 90+ KB 的 gtag 脚本给网站全面提速。')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#040914] px-4 py-3">
          <code className="overflow-x-auto whitespace-nowrap font-mono text-[12.5px] text-[#D8EAE7]">{tagSnippet}</code>
          <button type="button" onClick={copyTag} className="btn-secondary shrink-0 px-3 py-1 text-[12px]">
            {copied ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? tr('Copied', '已复制') : tr('Copy Tag', '复制标签')}
          </button>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection
        heading={tr('Google Analytics 4 Alternative FAQ', '替换 Google Analytics 4 常见问题')}
        faqs={faqs}
      />
    </PublicDarkShell>
  );
}
