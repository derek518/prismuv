'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { PublicDarkShell, PublicFaqSection, trackPublicEvent, type PublicFaqItem } from '@/components/PublicDarkShell';

type GuardMode = 'shadow' | 'loose' | 'balanced' | 'strict';

const MODE_CONFIG: Record<GuardMode, { label: string; descEn: string; descZh: string; catchRate: number; threshold: string }> = {
  shadow: {
    label: 'Shadow (Audit Only)',
    descEn: 'Scores every hit & simulates blocked invalid traffic in background; 100% of ad requests stay unblocked.',
    descZh: '仅后台评分并计算预期拦截率，广告请求 100% 放行零风险，最适合先跑 3 天观测基线。',
    catchRate: 0,
    threshold: 'Audit-only (>= 0 block)',
  },
  loose: {
    label: 'Loose (>= 85 score)',
    descEn: 'Blocks confirmed headless WebDriver scripts and poisoned honeypots; preserves borderline shared-IP traffic.',
    descZh: '仅拦截明确实锤的 WebDriver 自动化脚本与诱饵陷阱，最大程度保护边缘合规流量。',
    catchRate: 0.72,
    threshold: 'score >= 85',
  },
  balanced: {
    label: 'Balanced (>= 60 score)',
    descEn: 'Recommended AdSense invalid traffic shield blocking datacenter ASNs + zero-interaction scrapers.',
    descZh: '官方推荐模式：合并拦截机房 ASN + 零交互脚本，在误伤几乎为零的前提下拦下主要刷量。',
    catchRate: 0.91,
    threshold: 'score >= 60',
  },
  strict: {
    label: 'Strict (>= 45 score)',
    descEn: 'Maximum pre-bid AdSense invalid traffic defense during bot attack waves or high-CPC scraper floods.',
    descZh: '高强度防御档：针对遭受恶意刷点、竞争对手高频爬虫攻击时的严格 AdSense 隔离档位。',
    catchRate: 0.97,
    threshold: 'score >= 45',
  },
};

export function AdGuardLandingClient({
  faqs,
  deepGuideSlot,
}: {
  faqs: PublicFaqItem[];
  deepGuideSlot?: React.ReactNode;
}) {
  const { tr } = useI18n();
  const [monthlyPv, setMonthlyPv] = useState(150000);
  const [rpmUsd, setRpmUsd] = useState(8.5);
  const [botPct, setBotPct] = useState(28);
  const [mode, setMode] = useState<GuardMode>('balanced');
  const [copiedCode, setCopiedCode] = useState(false);

  const calc = useMemo(() => {
    const botHits = Math.round(monthlyPv * (botPct / 100));
    const humanPv = Math.max(0, monthlyPv - botHits);
    const blockedBots = Math.round(botHits * MODE_CONFIG[mode].catchRate);
    const protectedImpressions = humanPv;
    const estMonthlyAdRevenue = Math.round((humanPv / 1000) * rpmUsd);
    const ivtExposedImpressions = Math.max(0, botHits - blockedBots);
    const ivtExposedPct = monthlyPv > 0 ? ((ivtExposedImpressions / monthlyPv) * 100).toFixed(1) : '0.0';
    return {
      botHits,
      humanPv,
      blockedBots,
      protectedImpressions,
      estMonthlyAdRevenue,
      ivtExposedImpressions,
      ivtExposedPct,
    };
  }, [monthlyPv, rpmUsd, botPct, mode]);

  const snippet = `<script defer src="https://prismuv.com/s/YOUR_SITE_ID/prismuv.js"></script>\n<script>\n  // Optional custom slot check before initializing AdSense\n  const allowAds = window.__prismVerdict\n    ? (window.__prismVerdict.shadow || window.__prismVerdict.allow_ads !== false)\n    : true;\n</script>`;

  const copySnippet = () => {
    navigator.clipboard?.writeText(snippet);
    setCopiedCode(true);
    trackPublicEvent('copy_1line_js', { source: 'adguard_page' });
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const layerRows = [
    {
      layer: tr('Layer 1 · Client Runtime Fingerprint', '第一层 · 浏览器运行指纹检测'),
      signals: 'navigator.webdriver, headless UA anomalies, canvas entropy mismatch, automated timing gaps',
      weight: 'Up to +45 pts',
    },
    {
      layer: tr('Layer 2 · Human Behavioral Heuristics', '第二层 · 真实人类交互行为启发式'),
      signals: 'Scroll trajectory variance, pointer dwell timing, honeypot trap clicks, sub-second bounce storms',
      weight: 'Up to +35 pts',
    },
    {
      layer: tr('Layer 3 · Edge Network & Datacenter ASN', '第三层 · 边缘网络与云机房 ASN 画像'),
      signals: 'AWS / GCP / DigitalOcean / Hetzner datacenter ASNs, rotating proxy prefixes, edge header verification',
      weight: 'Up to +35 pts',
    },
    {
      layer: tr('Fail-Open Pre-Bid SLA (<300ms)', 'Fail-Open 广告前 300ms 超时兜底'),
      signals: 'Aborts /t/v cleanly at 300ms; timeouts return allow_ads=true so real humans never lose ad revenue',
      weight: 'Zero RPM penalty',
    },
  ];

  return (
    <PublicDarkShell activePath="/adguard" ctaSource="adguard_page">
      {/* ABOVE-THE-FOLD CALCULATOR */}
      <section className="space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{tr('300ms Fail-Open AdSense Invalid Traffic Protection', '300ms Fail-Open 零误伤机制 · 专护 Google AdSense 与真实转化')}</span>
        </div>

        <div className="space-y-3">
          <h1 className="font-display max-w-4xl text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white">
            {tr('AdSense Invalid Traffic Shield & Website Bot Detection (300ms)', 'Google AdSense 防误伤护盾与三层网站机器人检测')}
          </h1>
          <p className="max-w-[74ch] text-[15.5px] leading-relaxed text-[#CFE0E5]">
            {tr(
              'Stop datacenter scrapers and headless WebDriver traffic from poisoning your Google AdSense standing or inflating funnels. Simulate Shadow, Loose, Balanced, or Strict website bot detection below with a strict 300ms Fail-Open guarantee.',
              '阻止机房爬虫与无头浏览器刷量污染 Google AdSense 账号或扭曲转化报表。下方可实时测算不同 AdGuard 拦截档位的防护效果——无论任何网络波动，300ms 超时强制 Fail-Open 绝不误伤真人收益。'
            )}
          </p>
        </div>

        {/* Interactive IVT Simulator */}
        <div className="panel border border-[#1B3552] bg-[#081323] p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#182C45] pb-4">
            <div className="flex items-center gap-2 text-[14px] font-bold text-white">
              <Zap className="h-4 w-4 text-[#10F5A0]" />
              {tr('Interactive AdSense Invalid Traffic & Mode Simulator', 'AdSense 无效流量隔离与档位收益测算器')}
            </div>
            <span className="font-mono text-[11.5px] text-[#8FB0BA]">Instant client simulation · &lt;16ms</span>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div>
                <div className="mb-1 flex justify-between text-[13px]">
                  <label htmlFor="pv-range" className="font-medium text-[#CFE0E5]">{tr('Monthly Raw Pageviews', '月度原始 PV 访问量')}</label>
                  <span className="tabular font-mono font-bold text-white">{monthlyPv.toLocaleString()}</span>
                </div>
                <input
                  id="pv-range"
                  type="range"
                  min={10000}
                  max={2000000}
                  step={10000}
                  value={monthlyPv}
                  onChange={(e) => setMonthlyPv(Number(e.target.value))}
                  className="w-full accent-[#10F5A0]"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[13px]">
                  <label htmlFor="bot-range" className="font-medium text-[#CFE0E5]">{tr('Observed Bot & Datacenter Share (%)', '其中机房脚本 / 自动化占比')}</label>
                  <span className="tabular font-mono font-bold text-[#FBBF24]">{botPct}%</span>
                </div>
                <input
                  id="bot-range"
                  type="range"
                  min={5}
                  max={85}
                  step={1}
                  value={botPct}
                  onChange={(e) => setBotPct(Number(e.target.value))}
                  className="w-full accent-[#FBBF24]"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[13px]">
                  <label htmlFor="rpm-range" className="font-medium text-[#CFE0E5]">{tr('Estimated Human AdSense RPM ($)', '真人千次展示 RPM ($)')}</label>
                  <span className="tabular font-mono font-bold text-[#22D3EE]">${rpmUsd.toFixed(2)}</span>
                </div>
                <input
                  id="rpm-range"
                  type="range"
                  min={1}
                  max={40}
                  step={0.5}
                  value={rpmUsd}
                  onChange={(e) => setRpmUsd(Number(e.target.value))}
                  className="w-full accent-[#22D3EE]"
                />
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-[12.5px] font-semibold text-[#8FB0BA]">{tr('Select AdGuard Policy Tier', '切换 AdGuard 防护档位')}</div>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(MODE_CONFIG) as GuardMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`rounded-lg border px-3 py-2 text-left text-[12.5px] font-semibold transition-colors ${
                        mode === m
                          ? 'border-[#10F5A0] bg-[#10F5A0]/15 text-[#10F5A0]'
                          : 'border-[#1A2D45] bg-[#06101E] text-[#B4CAD1] hover:text-white'
                      }`}
                    >
                      {MODE_CONFIG[m].label}
                    </button>
                  ))}
                </div>
                <p className="text-[12.5px] text-[#9CB7C0]">{tr(MODE_CONFIG[mode].descEn, MODE_CONFIG[mode].descZh)}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-6">
              <div className="rounded-xl border border-emerald-400/35 bg-[#071A1C] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#10F5A0]">
                  {tr('Clean Human Impressions Kept', '完整放行的真实人类展示')}
                </div>
                <div className="font-display tabular mt-1 text-[1.9rem] font-bold text-white">
                  {calc.protectedImpressions.toLocaleString()}
                </div>
                <div className="mt-1 text-[12px] text-[#9CB7C0]">
                  {tr('100% protected by 300ms Fail-Open', '300ms 超时兜底保证 0 真人流失')}
                </div>
              </div>

              <div className="rounded-xl border border-cyan-400/35 bg-[#061422] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#22D3EE]">
                  {tr('Blocked Pre-Bid Bot Hits', '广告加载前成功拦截的刷量')}
                </div>
                <div className="font-display tabular mt-1 text-[1.9rem] font-bold text-white">
                  {calc.blockedBots.toLocaleString()}
                </div>
                <div className="mt-1 font-mono text-[12px] text-[#9CB7C0]">
                  {MODE_CONFIG[mode].threshold}
                </div>
              </div>

              <div className="rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                  {tr('Remaining Exposed Bot Share', '仍暴露在广告下的残余机房占比')}
                </div>
                <div className="font-display tabular mt-1 text-[1.9rem] font-bold text-white">
                  {calc.ivtExposedPct}%
                </div>
                <div className="mt-1 text-[12px] text-[#9CB7C0]">
                  {calc.ivtExposedImpressions.toLocaleString()} {tr('impressions un-gated', '次潜在无效展示')}
                </div>
              </div>

              <div className="rounded-xl border border-[#172A42] bg-[#06101E] p-4">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[#8FB0BA]">
                  {tr('Preserved Clean Monthly Ad Revenue', '受保护的干净人类预估月收入')}
                </div>
                <div className="font-display tabular mt-1 text-[1.9rem] font-bold text-[#10F5A0]">
                  ${calc.estMonthlyAdRevenue.toLocaleString()}
                </div>
                <div className="mt-1 text-[12px] text-[#9CB7C0]">
                  {tr('Computed strictly from human UV', '严格按真人曝光与 RPM 计算')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-LAYER SCORING TABLE */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.65rem] font-bold text-white">
              {tr('AdSense Invalid Traffic Protection: 3-Layer Website Bot Detection', 'AdSense 无效流量防护与三层网站机器人检测')}
            </h2>
            <p className="mt-1 max-w-[72ch] text-[14.5px] text-[#9CB7C0]">
              {tr(
                'Instead of fragile User-Agent blocklists used by simple tools like Plausible or Umami, PrismUV combines client runtime globals, interaction physics, and edge ASN signals.',
                '不同于简单的 User-Agent 黑名单过滤，PrismUV 把运行环境指纹、鼠标滚动交互与云机房 ASN 网段综合打分。'
              )}
            </p>
          </div>
          <Link href="/vs/plausible" className="inline-flex min-h-[28px] items-center text-[13px] font-semibold text-[#22D3EE] hover:underline">
            {tr('Compare AdGuard vs Plausible & GA4 ->', '查看与 Plausible / GA4 对比 ->')}
          </Link>
        </div>

        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13.5px]">
              <thead className="border-b border-[#1A2D45] bg-[#0B1728] text-[12px] uppercase tracking-wider text-[#8FB0BA]">
                <tr>
                  <th className="px-4 py-3">{tr('Detection Layer', '检测层级')}</th>
                  <th className="px-4 py-3">{tr('Signals Evaluated', '采集的实时信号')}</th>
                  <th className="px-4 py-3 text-[#10F5A0]">{tr('Scoring Budget', '权重与 SLA')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14253B]">
                {layerRows.map((row) => (
                  <tr key={row.layer} className="align-top">
                    <td className="px-4 py-3.5 font-semibold text-white">{row.layer}</td>
                    <td className="px-4 py-3.5 font-mono text-[12px] text-[#B4CAD1]">{row.signals}</td>
                    <td className="px-4 py-3.5 font-semibold text-[#10F5A0]">{row.weight}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SHADOW SIMULATOR + 1-LINE DEPLOY */}
      <section className="panel grid gap-6 overflow-hidden p-6 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="inline-flex items-center gap-2 text-[12.5px] font-bold uppercase tracking-wider text-[#22D3EE]">
            <ShieldAlert className="h-4 w-4" />
            {tr('Zero-Risk Rollout With Shadow Mode', '先用 Shadow 模式零风险灰度验证')}
          </div>
          <h2 className="font-display text-[1.35rem] font-bold text-white">
            {tr('Run Counterfactual What-If Analysis Before Blocking Any Ads', '开启拦截前，先拿真实历史流量做反事实模拟')}
          </h2>
          <p className="text-[14px] leading-relaxed text-[#B4CAD1]">
            {tr(
              'Start in Shadow mode for 3–7 days. PrismUV computes exact human/bot verdicts and shows you what Loose, Balanced, and Strict would block on your actual traffic before toggling enforcement in Site Settings.',
              '新接入站点默认使用 Shadow 观察模式。系统会在后台记录每条请求的真实风控分，你在“AdGuard & IVT”看板可以直接对比切换各档位的真实拦截与误伤预估，再决定何时启用防刷拦截。'
            )}
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/app/sites/new" className="btn-emerald">
              {tr('Enable Free AdGuard Shield', '免费开启 AdGuard 护航')}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/live/lokadrop" className="btn-secondary">
              {tr('Inspect Live IVT Board Sample', '看真实公开站 IVT 数据')}
            </Link>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[12px] font-semibold text-[#10F5A0]">1-Line SDK + Optional AdSense Pre-Bid Check</span>
            <button type="button" onClick={copySnippet} className="btn-secondary px-3 py-1 text-[12px]">
              {copiedCode ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedCode ? tr('Copied ✓', '已复制 ✓') : tr('Copy', '复制代码')}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#030710] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
            {snippet}
          </pre>
        </div>
      </section>

      {deepGuideSlot}

      <PublicFaqSection heading={tr('AdSense IVT & Website Bot Detection FAQ', 'AdSense 防护与机器人识别常见问题')} faqs={faqs} />
    </PublicDarkShell>
  );
}
