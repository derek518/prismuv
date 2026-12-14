'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Globe2,
  ListChecks,
  Radar,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { useI18n } from '@/components/I18nProvider';
import { LiveWorldPulseMap } from '@/components/LiveWorldPulseMap';
import { trackPublicEvent } from '@/components/PublicDarkShell';
import { formatCompact } from '@/lib/api';
import type { DemoCopilotTask, DemoPayload } from '@/lib/types';

export type DemoTabId = 'overview' | 'actions' | 'search' | 'revenue' | 'adguard';
type DemoPeriod = '24h' | '7d' | '30d';
type AdGuardPolicy = 'shadow' | 'loose' | 'balanced' | 'strict';
type StreamFilter = 'all' | 'clean' | 'crawler' | 'bot';

const VALID_TABS: DemoTabId[] = ['overview', 'actions', 'search', 'revenue', 'adguard'];

export function DemoObservatoryClient() {
  const { tr } = useI18n();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const initialTab: DemoTabId =
    tabParam && (VALID_TABS as string[]).includes(tabParam) ? (tabParam as DemoTabId) : 'overview';

  const [period, setPeriod] = useState<DemoPeriod>('7d');
  const [activeTab, setActiveTab] = useState<DemoTabId>(initialTab);
  const [data, setData] = useState<DemoPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');
  const [prismSplit, setPrismSplit] = useState(true);

  const [mapOpen, setMapOpen] = useState(false);
  const [appliedTaskIds, setAppliedTaskIds] = useState<string[]>(['demo-task-p2-rpv']);
  const [expandedTaskId, setExpandedTaskId] = useState<string>('demo-task-p0-gsc');
  const [copiedKey, setCopiedKey] = useState('');
  const [gscFilter, setGscFilter] = useState<'all' | 'strike_zone' | 'low_ctr' | 'winning'>('all');
  const [adguardPolicy, setAdguardPolicy] = useState<AdGuardPolicy>('balanced');
  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');

  useEffect(() => {
    if (tabParam && (VALID_TABS as string[]).includes(tabParam)) {
      setActiveTab(tabParam as DemoTabId);
    }
  }, [tabParam]);

  useEffect(() => {
    let cancelled = false;
    const isInitial = data === null;
    if (isInitial) setLoading(true);
    else setRefreshing(true);

    fetch(`/v1/public/demo?period=${encodeURIComponent(period)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((payload: DemoPayload) => {
        if (!cancelled) {
          setData(payload);
          setErr('');
          if (payload.copilot_tasks) {
            setAppliedTaskIds(
              payload.copilot_tasks.filter((t) => t.status === 'applied').map((t) => t.id)
            );
          }
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : tr('Failed to load demo data', '演示数据加载失败'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        setMapOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const copySnippet = (id: string, txt: string) => {
    navigator.clipboard?.writeText(txt);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const toggleDemoTaskApplied = (task: DemoCopilotTask) => {
    setAppliedTaskIds((prev) =>
      prev.includes(task.id) ? prev.filter((id) => id !== task.id) : [...prev, task.id]
    );
    trackPublicEvent('demo_task_toggled', { task_id: task.id });
  };

  const tabs: { id: DemoTabId; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: tr('Overview', '今日概览'), icon: <Activity className="h-4 w-4" /> },
    { id: 'actions', label: tr('Growth Actions', '本周增长行动'), icon: <ListChecks className="h-4 w-4" /> },
    { id: 'search', label: tr('Search & AI', '搜索与 AI 曝光'), icon: <Search className="h-4 w-4" /> },
    { id: 'revenue', label: tr('Funnel & Revenue', '漏斗与营收'), icon: <DollarSign className="h-4 w-4" /> },
    { id: 'adguard', label: tr('AdGuard & Stream', '防护与实时流'), icon: <ShieldCheck className="h-4 w-4" /> },
  ];

  const summary = data?.summary;
  const blockedBots = summary?.blocked_bots ?? (summary ? summary.bot_pv + summary.suspect_pv : 0);
  const countries = data?.breakdowns?.countries ?? data?.geo ?? [];
  const tasks = data?.copilot_tasks ?? [];
  const filteredGsc = useMemo(() => {
    const rows = data?.gsc_queries ?? [];
    if (gscFilter === 'all') return rows;
    return rows.filter((r) => r.opportunity_tier === gscFilter);
  }, [data?.gsc_queries, gscFilter]);

  const filteredStream = useMemo(() => {
    const rows = data?.live_stream ?? [];
    if (streamFilter === 'all') return rows;
    if (streamFilter === 'bot') return rows.filter((r) => r.verdict === 'bot' || r.verdict === 'suspect');
    return rows.filter((r) => r.verdict === streamFilter);
  }, [data?.live_stream, streamFilter]);

  const activeAdguardStats = data?.adguard_detail?.[adguardPolicy];

  return (
    <div className="space-y-6">
      {/* Intro & Live Sandbox Bar */}
      <section className="rounded-2xl border border-[#17304D] bg-[#081224] p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[12px] font-semibold text-[#10F5A0]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{tr('Interactive 24h / 7d / 30d Telemetry · Sample Fleet: acme-tools.example', '免登录交互沙盒 · 真实样本站数据：acme-tools.example')}</span>
            </div>
            <h2 className="font-display text-[clamp(1.35rem,2.4vw,1.85rem)] font-bold leading-tight text-white">
              {tr(
                'Switch Windows, Simulate AdGuard Policies & Apply Copilot Tasks',
                '无需注册，实时切换 5 维站长增长观测台'
              )}
            </h2>
            <p className="max-w-3xl text-[14px] leading-relaxed text-[#A9C3CA]">
              {tr(
                'Switch time windows (24h / 7d / 30d), toggle AdGuard IVT policies, inspect verified vs. spoofed AI crawlers, and apply Growth Copilot actions interactively.',
                '自由切换 24h / 7d / 30d 周期、反事实推演 AdGuard 拦截力度、核验真假 AI 爬虫 ASN 并试操作副驾优化工单。'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label={tr('Select demo period', '选择演示时间周期')}
              className="inline-flex rounded-lg border border-[#1E3B5A] bg-[#050C18] p-1 text-[12.5px]"
            >
              {(['24h', '7d', '30d'] as DemoPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setPeriod(p);
                    trackPublicEvent('demo_period_changed', { period: p });
                  }}
                  className={`min-h-[34px] rounded-md px-3 font-mono font-semibold transition-colors ${
                    period === p
                      ? 'bg-[#10F5A0] text-[#031510]'
                      : 'text-[#A4C1CA] hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMapOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-white/10"
            >
              <Globe2 className="h-4 w-4 text-[#38BDF8]" />
              <span>{tr('World Map', '世界热力图')}</span>
              <kbd className="hidden rounded border border-white/20 bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-[#A9C3CA] sm:inline">
                M
              </kbd>
            </button>

            <Link
              href="/login?mode=signup&next=/app/sites/new"
              onClick={() => trackPublicEvent('demo_cta_clicked', { surface: 'top_bar' })}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#10F5A0] px-4 py-1.5 text-[13px] font-bold text-[#031510] hover:opacity-90"
            >
              <span>{tr('Connect Your Site Free', '免费接入我的网站')}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 5-Tab Workspace Navigation */}
        <div
          role="tablist"
          aria-label={tr('Demo workspace sections', '演示观测台模块切换')}
          className="mt-5 flex gap-1.5 overflow-x-auto border-t border-[#14253B] pt-4 pb-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  trackPublicEvent('demo_tab_switched', { tab: tab.id });
                }}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  active
                    ? 'border-[#10F5A0]/60 bg-[#10F5A0]/15 text-[#10F5A0]'
                    : 'border-transparent bg-white/5 text-[#A9C3CA] hover:border-white/15 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
          {refreshing && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 px-2 font-mono text-[11.5px] text-[#38BDF8]">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              {tr('Updating...', '切换中...')}
            </span>
          )}
        </div>
      </section>

      {err && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-200">
          {err}
        </div>
      )}

      {loading && !data ? (
        <div className="grid min-h-[680px] content-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-xl border border-[#14253B] bg-[#081224]" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[#17304D] bg-[#081224] p-4">
                  <div className="text-[12px] font-medium text-[#8FB0BA]">{tr('Clean Human UV', '纯净人类独立访客')}</div>
                  <div className="font-display tabular mt-1.5 text-[1.75rem] font-bold text-[#10F5A0]">
                    <AnimatedNumber value={summary?.clean_uv ?? 0} format="compact" />
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] text-emerald-300">
                    +{summary?.delta_uv_pct ?? 14.8}% vs prior {period} · {summary?.conversion_rate ?? 0}% goal CVR
                  </div>
                </div>

                <div className="rounded-xl border border-[#17304D] bg-[#081224] p-4">
                  <div className="text-[12px] font-medium text-[#8FB0BA]">{tr('Optical Traffic Purity', '全站光学流量纯度')}</div>
                  <div className="font-display tabular mt-1.5 text-[1.75rem] font-bold text-white">
                    {summary?.purity_pct.toFixed(1)}%
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] text-[#9EBAC2]">
                    {formatCompact(summary?.raw_pv ?? 0)} raw PV → {formatCompact(summary?.clean_pv ?? 0)} human
                  </div>
                </div>

                <div className="rounded-xl border border-[#17304D] bg-[#081224] p-4">
                  <div className="text-[12px] font-medium text-[#8FB0BA]">{tr('IVT Bots Shielded', '已拦截无效机房/脚本量')}</div>
                  <div className="font-display tabular mt-1.5 text-[1.75rem] font-bold text-[#FB7185]">
                    <AnimatedNumber value={blockedBots} format="compact" />
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] text-rose-300">
                    {formatCompact(summary?.edge_ai_crawls ?? 0)} {tr('AI edge crawls isolated', '次官方 AI 爬虫独立识别')}
                  </div>
                </div>

                <div className="rounded-xl border border-[#17304D] bg-[#081224] p-4">
                  <div className="text-[12px] font-medium text-[#8FB0BA]">{tr('Verified Net & RPV', '验证净营收与单访客产值')}</div>
                  <div className="font-display tabular mt-1.5 text-[1.75rem] font-bold text-[#38BDF8]">
                    ${formatCompact(Math.round(summary?.verified_revenue_usd ?? 0))}
                  </div>
                  <div className="mt-1 font-mono text-[11.5px] text-sky-300">
                    RPV ${(summary?.rpv_usd ?? 0).toFixed(4)} · +{summary?.delta_rev_pct ?? 21.3}% {period}
                  </div>
                </div>
              </div>

              {/* DualTrackPrismChart */}
              <div className="rounded-2xl border border-[#17304D] bg-[#081224] p-4 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#14253B] pb-4">
                  <div>
                    <h2 className="font-display text-[1.2rem] font-bold text-white">
                      {tr('Raw Inflation vs. 4-Band Optical Decomposition', '原始膨胀流量 vs. 四维光学剥离趋势')}
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#9EBAC2]">
                      {tr('Release pins v2.4.1 & v2.4.2 annotate Safari fix and HEIC batch worker impact.', '支持叠加代码发版标记（v2.4.1 / v2.4.2），直接定位故障恢复与转化拐点。')}
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-[#1E3B5A] bg-[#050C18] p-1 text-[12px]">
                    <button
                      type="button"
                      onClick={() => setPrismSplit(false)}
                      className={`min-h-[34px] rounded-md px-3 font-semibold ${!prismSplit ? 'bg-white text-[#041310]' : 'text-[#A4C1CA]'}`}
                    >
                      {tr('Legacy Raw', '未去噪混杂')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrismSplit(true)}
                      className={`min-h-[34px] rounded-md px-3 font-semibold ${prismSplit ? 'bg-[#10F5A0] text-[#041310]' : 'text-[#A4C1CA]'}`}
                    >
                      {tr('4-Band Split', '四维去噪')}
                    </button>
                  </div>
                </div>
                <DualTrackPrismChart
                  buckets={data.timeseries}
                  releases={data.releases}
                  forcePrismSplit={prismSplit}
                  height={290}
                />
              </div>

              {/* Pages + Channel & Countries Split */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-7">
                  <h3 className="font-display text-[1.05rem] font-bold text-white">
                    {tr('Top Performing Pages (Verified Human UV & RPV)', '高转化核心着陆页（仅计真实人类）')}
                  </h3>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[480px] text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-[#14253B] text-[11.5px] uppercase text-[#8FB0BA]">
                          <th className="py-2 pr-3">{tr('Path', '页面路径')}</th>
                          <th className="py-2 px-2 text-right">{tr('Human UV', '人类 UV')}</th>
                          <th className="py-2 px-2 text-right">{tr('Goal CVR', '转化率')}</th>
                          <th className="py-2 pl-2 text-right">RPV</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#112034] tabular font-mono text-[12.5px]">
                        {(data.pages ?? []).map((p) => (
                          <tr key={p.path} className="hover:bg-white/[0.03]">
                            <td className="py-2.5 pr-3 text-[#E6F4F1]">{p.path}</td>
                            <td className="py-2.5 px-2 text-right text-[#10F5A0]">{formatCompact(p.clean_uv)}</td>
                            <td className="py-2.5 px-2 text-right text-white">{p.conversion_rate.toFixed(1)}%</td>
                            <td className="py-2.5 pl-2 text-right text-[#38BDF8]">${p.rpv_usd.toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="min-w-0 space-y-5 rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-5">
                  <div>
                    <h3 className="font-display text-[1.05rem] font-bold text-white">
                      {tr('Acquisition Channels', '真实获客渠道结构')}
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {(data.breakdowns?.channels ?? []).map((ch) => (
                        <div key={ch.channel} className="space-y-1">
                          <div className="flex items-center justify-between text-[12.5px]">
                            <span className="text-[#DCECED]">{ch.channel}</span>
                            <span className="tabular font-mono text-[#A9C3CA]">
                              {formatCompact(ch.clean_uv)} ({ch.pct}%) · {ch.conversion_rate}% CVR
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#0F2138]">
                            <div
                              className={`h-full rounded-full ${
                                ch.channel.includes('AI') ? 'bg-[#38BDF8]' : 'bg-[#10F5A0]'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(4, ch.pct))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[#14253B] pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-semibold text-white">
                        {tr('Top Geographies', '核心国家分布')}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setMapOpen(true)}
                        className="inline-flex min-h-[24px] items-center text-[12px] font-semibold text-[#38BDF8] hover:underline"
                      >
                        {tr('Open interactive map →', '打开全球热力图 →')}
                      </button>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px]">
                      {countries.slice(0, 6).map((c) => (
                        <div
                          key={c.country}
                          className="flex items-center justify-between rounded-lg border border-[#14253B] bg-[#060E1C] px-2.5 py-1.5"
                        >
                          <span className="font-mono font-semibold text-white">{c.country}</span>
                          <span className="tabular font-mono text-[#10F5A0]">{formatCompact(c.clean_uv)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GROWTH ACTIONS */}
          {activeTab === 'actions' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#17304D] bg-[#081224] p-4">
                <div>
                  <h2 className="font-display text-[1.15rem] font-bold text-white">
                    {tr('Prioritized Weekly Growth Copilot Queue (Try Marking Applied)', '高确定性增长副驾工单队列（可交互点击体验）')}
                  </h2>
                  <p className="text-[13px] text-[#9EBAC2]">
                    {tr(
                      'Every ticket pairs GSC rank gaps, AI crawler misses, or IVT leaks with ready-to-copy implementation snippets.',
                      '将 GSC 排名词缺口、AI 爬虫漏索引与 AdSense 刷量直接翻译为可复制的零猜测改动清单。'
                    )}
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-[12px] font-semibold text-[#10F5A0]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {appliedTaskIds.length} / {tasks.length} {tr('Applied in Sandbox', '已演示标记执行')}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {tasks.map((task) => {
                  const isApplied = appliedTaskIds.includes(task.id);
                  const isExpanded = expandedTaskId === task.id;
                  return (
                    <div
                      key={task.id}
                      className={`rounded-xl border p-4 sm:p-5 transition-colors ${
                        isApplied
                          ? 'border-emerald-500/35 bg-[#07191A]'
                          : 'border-[#17304D] bg-[#081224]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                            <span
                              className={`rounded px-2 py-0.5 font-bold ${
                                task.priority === 'P0'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : task.priority === 'P1'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-sky-500/20 text-sky-300'
                              }`}
                            >
                              {task.priority}
                            </span>
                            <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-[#C8DDE0]">
                              {task.target_path}
                            </span>
                            <span className="text-[#10F5A0]">{task.expected_impact}</span>
                          </div>
                          <h3 className="text-[15.5px] font-bold text-white">{task.title}</h3>
                          <p className="text-[13.5px] leading-relaxed text-[#A9C3CA]">{task.summary}</p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedTaskId(isExpanded ? '' : task.id)}
                            className="min-h-[38px] rounded-lg border border-white/15 bg-white/5 px-3 text-[12.5px] font-semibold text-white hover:bg-white/10"
                          >
                            {isExpanded ? tr('Hide Snippet', '收起指引') : tr('Inspect Steps & Code', '查看步骤与代码')}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDemoTaskApplied(task)}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-bold transition-colors ${
                              isApplied
                                ? 'border border-[#10F5A0] bg-[#10F5A0]/15 text-[#10F5A0]'
                                : 'bg-[#10F5A0] text-[#031510] hover:opacity-90'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{isApplied ? tr('Applied ✓', '已标记完成 ✓') : tr('Mark Applied', '模拟标记已改')}</span>
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 space-y-3 border-t border-[#14253B] pt-4">
                          <ol className="list-inside list-decimal space-y-1 text-[13px] text-[#DCECED]">
                            {task.steps.map((s) => (
                              <li key={s}>{s}</li>
                            ))}
                          </ol>
                          <div className="flex items-start justify-between gap-3 rounded-lg border border-[#1B314C] bg-[#040914] p-3">
                            <pre
                              tabIndex={0}
                              className="min-w-0 flex-1 overflow-x-auto font-mono text-[12px] text-[#10F5A0]"
                            >
                              {task.copy_snippet}
                            </pre>
                            <button
                              type="button"
                              onClick={() => copySnippet(task.id, task.copy_snippet)}
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded border border-white/15 bg-white/10 px-2.5 text-[12px] font-semibold text-white hover:bg-white/15"
                            >
                              {copiedKey === task.id ? <Check className="h-3.5 w-3.5 text-[#10F5A0]" /> : <Copy className="h-3.5 w-3.5" />}
                              <span>{copiedKey === task.id ? tr('Copied', '已复制') : tr('Copy', '复制')}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: SEARCH & AI */}
          {activeTab === 'search' && (
            <div className="space-y-6">
              {/* GSC Opportunity Table */}
              <div className="rounded-2xl border border-[#17304D] bg-[#081224] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14253B] pb-4">
                  <div>
                    <h2 className="font-display text-[1.15rem] font-bold text-white">
                      {tr('Google Search Console Opportunity Tiers', 'Google 搜索词机会分层（已关联站内转化）')}
                    </h2>
                    <p className="text-[12.5px] text-[#9EBAC2]">
                      {tr('Identify #4–#15 strike-zone queries and high-impression low-CTR pages worth immediate title/FAQ updates.', '直观锁定排名 #4–#15 冲刺词与高曝光低点击页面，精准提升自然点击。')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[12px]">
                    {(
                      [
                        ['all', tr('All Queries', '全部')],
                        ['strike_zone', tr('Strike Zone (#4-15)', '冲刺词 #4-15')],
                        ['low_ctr', tr('Low CTR', '高曝光低CTR')],
                        ['winning', tr('Top 3 Winning', '前三领先词')],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setGscFilter(k)}
                        className={`min-h-[34px] rounded-lg px-3 font-semibold ${
                          gscFilter === k
                            ? 'bg-[#10F5A0] text-[#031510]'
                            : 'border border-white/10 bg-white/5 text-[#A9C3CA] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[540px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#14253B] text-[11.5px] uppercase text-[#8FB0BA]">
                        <th className="py-2 pr-3">{tr('Query', '搜索关键词')}</th>
                        <th className="py-2 px-2">{tr('Target Page', '着陆页')}</th>
                        <th className="py-2 px-2 text-right">{tr('Impr.', '展示')}</th>
                        <th className="py-2 px-2 text-right">{tr('Clicks', '点击')}</th>
                        <th className="py-2 px-2 text-right">CTR</th>
                        <th className="py-2 pl-2 text-right">{tr('Avg Pos', '排名')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#112034] tabular font-mono text-[12.5px]">
                      {filteredGsc.map((row) => (
                        <tr key={row.query} className="hover:bg-white/[0.03]">
                          <td className="py-2.5 pr-3 font-sans font-semibold text-white">{row.query}</td>
                          <td className="py-2.5 px-2 text-[#A9C3CA]">{row.page}</td>
                          <td className="py-2.5 px-2 text-right text-[#E6F4F1]">{formatCompact(row.impressions)}</td>
                          <td className="py-2.5 px-2 text-right text-[#10F5A0]">{formatCompact(row.clicks)}</td>
                          <td className="py-2.5 px-2 text-right text-amber-300">{row.ctr_pct.toFixed(1)}%</td>
                          <td className="py-2.5 pl-2 text-right text-[#38BDF8]">#{row.position.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* AI Edge Crawlers + Answer Citations */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5">
                  <div className="flex items-center gap-2">
                    <Radar className="h-5 w-5 text-[#38BDF8]" />
                    <h3 className="font-display text-[1.05rem] font-bold text-white">
                      {tr('AI Crawler Edge Telemetry & Imposter Trap', '大模型边缘爬虫与假冒 UA ASN 核验')}
                    </h3>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {(data.ai_visibility?.crawlers ?? []).map((c) => (
                      <div
                        key={c.crawler}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#14253B] bg-[#060E1C] p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Bot className={`h-4 w-4 ${c.verified ? 'text-[#38BDF8]' : 'text-[#FB7185]'}`} />
                            <span className="font-mono text-[13px] font-bold text-white">{c.crawler}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                                c.verified
                                  ? 'bg-emerald-500/15 text-[#10F5A0]'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {c.verified ? tr('Verified Official ASN', '官方 ASN 已核验') : tr('Spoof Blocked', '假冒爬虫已拦截')}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11.5px] text-[#8FB0BA]">
                            {tr('Top target:', '高频抓取路径:')} {c.top_path}
                          </div>
                        </div>
                        <div className="tabular font-mono text-[15px] font-bold text-white">
                          {formatCompact(c.hits)} <span className="text-[11px] font-normal text-[#8FB0BA]">hits</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[1.05rem] font-bold text-white">
                      {tr('AI Answer Engine Citation Probes', 'AI 搜索引擎回答引用监测')}
                    </h3>
                    <Link href="/geo-audit" className="text-[12px] font-semibold text-[#10F5A0] hover:underline">
                      {tr('Audit any URL →', '免费诊断任意网址 →')}
                    </Link>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {(data.ai_visibility?.citations ?? []).map((probe) => (
                      <div
                        key={probe.prompt}
                        className="rounded-xl border border-[#14253B] bg-[#060E1C] p-3 text-[12.5px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#38BDF8]">{probe.engine}</span>
                          {probe.cited ? (
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#10F5A0]">
                              {tr(`Cited #${probe.rank ?? 1}`, `已被引用 · 第 ${probe.rank ?? 1} 位`)}
                            </span>
                          ) : (
                            <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
                              {tr(`Missed (Top: ${probe.competitor})`, `暂未引用（竞品 ${probe.competitor} 领先）`)}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 font-medium text-white">“{probe.prompt}”</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: FUNNEL & REVENUE */}
          {activeTab === 'revenue' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-[#10F5A0]" />
                  <h2 className="font-display text-[1.1rem] font-bold text-white">
                    {tr('4-Step Human Conversion Funnel', '真实人类四步转化漏斗')}
                  </h2>
                </div>
                <p className="mt-1 text-[12.5px] text-[#9EBAC2]">
                  {tr('Bots are stripped at Step 1 so drop-off percentages reflect actual user UX.', '在第一步即彻底剥离机房爬虫，每步流失率精准对应产品体验真实瓶颈。')}
                </p>

                <div className="mt-5 space-y-4">
                  {(data.funnel ?? []).map((st, idx) => (
                    <div key={st.event} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="font-semibold text-white">
                          {idx + 1}. {st.step}
                        </span>
                        <span className="tabular font-mono text-[#10F5A0]">
                          {formatCompact(st.visitors)} ({st.pct_of_top}%)
                        </span>
                      </div>
                      <div className="h-3 overflow-hidden rounded-full bg-[#0F2138]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#10F5A0] to-[#38BDF8]"
                          style={{ width: `${Math.max(4, st.pct_of_top)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-[#17304D] bg-[#081224] p-5 lg:col-span-7">
                <h2 className="font-display text-[1.1rem] font-bold text-white">
                  {tr('Verified Creem & Stripe RPV Attribution by Source', 'Creem / Stripe 真实回款归因与渠道 RPV')}
                </h2>
                <p className="mt-1 text-[12.5px] text-[#9EBAC2]">
                  {tr('See which channels bring paying users vs. vanity clicks — note AI search RPV outperforming baseline.', '对比各获客来源的真实到账净营收与单访客产值（AI 搜索来源 RPV 显著领先）。')}
                </p>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[500px] text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-[#14253B] text-[11.5px] uppercase text-[#8FB0BA]">
                        <th className="py-2 pr-3">{tr('Source / Channel', '来源渠道')}</th>
                        <th className="py-2 px-2">{tr('Gateway', '支付网关')}</th>
                        <th className="py-2 px-2 text-right">{tr('Human UV', '人类 UV')}</th>
                        <th className="py-2 px-2 text-right">{tr('Orders', '订单')}</th>
                        <th className="py-2 px-2 text-right">{tr('Net USD', '净营收')}</th>
                        <th className="py-2 pl-2 text-right">RPV</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#112034] tabular font-mono text-[12.5px]">
                      {(data.revenue_by_source ?? []).map((rev) => (
                        <tr key={rev.source} className="hover:bg-white/[0.03]">
                          <td className="py-2.5 pr-3 font-sans font-semibold text-white">{rev.source}</td>
                          <td className="py-2.5 px-2 uppercase text-[#8FB0BA]">{rev.provider}</td>
                          <td className="py-2.5 px-2 text-right text-[#E6F4F1]">{formatCompact(rev.clean_uv)}</td>
                          <td className="py-2.5 px-2 text-right text-white">{formatCompact(rev.orders)}</td>
                          <td className="py-2.5 px-2 text-right text-[#10F5A0]">${rev.net_usd.toFixed(2)}</td>
                          <td className="py-2.5 pl-2 text-right font-bold text-[#38BDF8]">${rev.rpv_usd.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ADGUARD & LIVE STREAM */}
          {activeTab === 'adguard' && (
            <div className="space-y-6">
              {/* Interactive 4-Mode AdGuard Policy Simulator */}
              <div className="rounded-2xl border border-[#17304D] bg-[#081224] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14253B] pb-4">
                  <div>
                    <h2 className="font-display text-[1.15rem] font-bold text-white">
                      {tr('Fail-Open AdGuard Policy Counterfactual Simulator', 'Fail-Open AdGuard 策略反事实模拟器（点击切换挡位）')}
                    </h2>
                    <p className="text-[12.5px] text-[#9EBAC2]">
                      {tr('Inspect how Shadow / Loose / Balanced / Strict thresholds trade off blocked IVT bots vs. human false positives within a 300ms timeout.', '毫秒级对比四档拦截策略对无效点击清除率、预估挽回 AdSense 营收与人类误杀率的影响。')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[12px]">
                    {(['shadow', 'loose', 'balanced', 'strict'] as AdGuardPolicy[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setAdguardPolicy(mode);
                          trackPublicEvent('demo_adguard_mode_changed', { mode });
                        }}
                        className={`min-h-[36px] rounded-lg px-3 font-mono font-semibold capitalize transition-colors ${
                          adguardPolicy === mode
                            ? 'bg-[#10F5A0] text-[#031510]'
                            : 'border border-white/10 bg-white/5 text-[#A9C3CA] hover:text-white'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {activeAdguardStats && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-xl border border-[#14253B] bg-[#060E1C] p-4">
                      <div className="text-[12px] text-[#8FB0BA]">{tr('Selected Policy Mode', '当前模拟档位')}</div>
                      <div className="mt-1 font-mono text-[15px] font-bold text-white">{activeAdguardStats.label}</div>
                    </div>
                    <div className="rounded-xl border border-[#14253B] bg-[#060E1C] p-4">
                      <div className="text-[12px] text-[#8FB0BA]">{tr('IVT Blocked Before AdSense', '在 AdSense 加载前拦截刷量')}</div>
                      <div className="font-display tabular mt-1 text-[1.5rem] font-bold text-[#FB7185]">
                        {formatCompact(activeAdguardStats.blocked_ivt)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#14253B] bg-[#060E1C] p-4">
                      <div className="text-[12px] text-[#8FB0BA]">{tr('Est. AdSense Value Shielded', '预估避免无效扣减收益')}</div>
                      <div className="font-display tabular mt-1 text-[1.5rem] font-bold text-[#10F5A0]">
                        ${activeAdguardStats.est_adsense_saved_usd.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#14253B] bg-[#060E1C] p-4">
                      <div className="text-[12px] text-[#8FB0BA]">{tr('Human False Positive Risk', '正常人类误拦截率')}</div>
                      <div className="font-display tabular mt-1 text-[1.5rem] font-bold text-[#38BDF8]">
                        {activeAdguardStats.false_positive_pct.toFixed(2)}%
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Filterable Live Stream Viewer */}
              <div className="rounded-2xl border border-[#17304D] bg-[#081224] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#14253B] pb-4">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5 text-[#10F5A0]" />
                    <h3 className="font-display text-[1.1rem] font-bold text-white">
                      {tr('Live Optical Verdict Stream', '实时光学分拣判决流（最近 10 条样本事件）')}
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[12px]">
                    {(
                      [
                        ['all', tr('All Events', '全部事件')],
                        ['clean', tr('Human Clean', '真实人类')],
                        ['crawler', tr('Verified AI Crawler', '官方 AI 爬虫')],
                        ['bot', tr('IVT / Spoof Blocked', '已拦截刷量')],
                      ] as const
                    ).map(([f, label]) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setStreamFilter(f)}
                        className={`min-h-[34px] rounded-lg px-3 font-semibold ${
                          streamFilter === f
                            ? 'bg-[#10F5A0] text-[#031510]'
                            : 'border border-white/10 bg-white/5 text-[#A9C3CA] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#14253B] text-[11px] uppercase text-[#8FB0BA]">
                        <th className="py-2 pr-2">{tr('Time', '时间')}</th>
                        <th className="py-2 px-2">{tr('Verdict', '判定')}</th>
                        <th className="py-2 px-2">{tr('Path', '路径')}</th>
                        <th className="py-2 px-2">{tr('Origin / ASN', '来源 / 网络归属')}</th>
                        <th className="py-2 pl-2">{tr('AdGuard Action', '防护动作')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#112034] font-mono">
                      {filteredStream.map((ev) => (
                        <tr key={ev.id} className="hover:bg-white/[0.03]">
                          <td className="py-2.5 pr-2 text-[#8FB0BA]">{ev.ts_label}</td>
                          <td className="py-2.5 px-2">
                            <span
                              className={`inline-flex rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                                ev.verdict === 'clean'
                                  ? 'bg-emerald-500/15 text-[#10F5A0]'
                                  : ev.verdict === 'crawler'
                                  ? 'bg-sky-500/15 text-[#38BDF8]'
                                  : 'bg-rose-500/20 text-[#FB7185]'
                              }`}
                            >
                              {ev.verdict} ({ev.bot_score})
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-white">{ev.path}</td>
                          <td className="py-2.5 px-2 text-[#C8DDE0]">
                            {ev.country} · {ev.crawler_name || ev.source} · {ev.asn_org}
                          </td>
                          <td className="py-2.5 pl-2 text-[#A9C3CA]">{ev.adguard_action}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Full-Screen Interactive World Map Modal (Hotkey: M) */}
      {mapOpen && data && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tr('Global Optical Pulse Map', '全球光学脉搏热力图')}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setMapOpen(false)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#1C3858] bg-[#060E1C] p-4 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="text-[13px] font-semibold text-[#10F5A0]">
                {tr('Press Esc or click outside to close', '按 Esc 或点击空白处关闭地图')}
              </div>
              <button
                type="button"
                aria-label={tr('Close world map modal', '关闭地图弹窗')}
                onClick={() => setMapOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <LiveWorldPulseMap
              countries={countries}
              title={tr('Global Optical Pulse Map — Sample Portfolio', '全球光学流量与爬虫脉冲图 — 样本演示')}
              headingAs="h2"
            />
          </div>
        </div>
      )}
    </div>
  );
}
