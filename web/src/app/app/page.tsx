'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowUpDown, ArrowUpRight, Plus, Radar, RefreshCw, Search } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { OpticalPurityBar } from '@/components/OpticalPurityBar';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import { formatAdGuardMode } from '@/lib/localize-ui';

const LiveWorldPulseMap = dynamic(
  () => import('@/components/LiveWorldPulseMap').then((m) => m.LiveWorldPulseMap),
  { ssr: false, loading: () => <div className="panel h-64 animate-pulse bg-[var(--bg-surface)]" /> }
);
import type {
  FleetOverviewResponse,
  FleetSiteRow,
  GeoCountryRow,
  PeriodKey,
  SiteConfig,
  UserProfile,
} from '@/lib/types';

function MiniSparkline({ points }: { points: number[] }) {
  const safe = points.length >= 2 ? points : [0, ...points, 0];
  const max = Math.max(...safe, 1);
  const w = 88;
  const h = 24;
  const d = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * w;
      const y = h - 3 - (v / max) * (h - 6);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} fill="none" stroke="var(--spec-human)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const PERIODS: PeriodKey[] = ['24h', 'today', '7d', '30d', '90d'];
type SortKey = 'clean_uv' | 'gsc_impressions_28d' | 'open_tasks_count' | 'purity_pct' | 'edge_ai_crawls';

export default function FleetOverviewPage() {
  const router = useRouter();
  const { lang, tr } = useI18n();
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [fleet, setFleet] = useState<FleetOverviewResponse | null>(null);
  const [geo, setGeo] = useState<GeoCountryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');

  const [siteQuery, setSiteQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortKey>('clean_uv');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const fetchAll = useCallback(
    async (activeFlag: () => boolean) => {
      setLoading(true);
      setLoadErr('');
      const results = await Promise.allSettled([
        apiFetch<{ user: UserProfile }>('/auth/me'),
        apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
        apiFetch<FleetOverviewResponse>(`/v1/fleet/overview?period=${period}`),
        apiFetch<{ countries: GeoCountryRow[] }>(`/v1/fleet/geo?period=${period}`),
      ]);
      if (!activeFlag()) return;

      for (const r of results) {
        if (r.status === 'rejected' && r.reason instanceof Error && r.reason.message === 'UNAUTHORIZED') {
          router.replace('/login');
          return;
        }
      }

      const [meRes, sitesRes, fleetRes, geoRes] = results;
      if (meRes.status === 'fulfilled') setUser(meRes.value.user);
      if (sitesRes.status === 'fulfilled') setSites(sitesRes.value.sites);
      if (fleetRes.status === 'fulfilled') {
        setFleet(fleetRes.value);
      } else {
        setLoadErr(
          fleetRes.reason instanceof Error
            ? fleetRes.reason.message
            : tr('Failed to load fleet metrics.', '拉取站点矩阵指标失败。')
        );
      }
      if (geoRes.status === 'fulfilled') setGeo(geoRes.value.countries || []);
      setLoading(false);
    },
    [period, router, tr]
  );

  useEffect(() => {
    let active = true;
    fetchAll(() => active);
    return () => {
      active = false;
    };
  }, [fetchAll]);

  const groupTags = useMemo(() => {
    const tags = new Set<string>();
    for (const s of fleet?.sites || sites) {
      if (s.group_tag) tags.add(s.group_tag);
    }
    return Array.from(tags);
  }, [fleet, sites]);

  const visibleSites = useMemo(() => {
    const list: FleetSiteRow[] = [...(fleet?.sites || [])];
    const q = siteQuery.trim().toLowerCase();
    const filtered = list.filter((s) => {
      if (groupFilter !== 'all' && s.group_tag !== groupFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.site_id.toLowerCase().includes(q) ||
        s.domains.some((d) => d.toLowerCase().includes(q))
      );
    });
    filtered.sort((a, b) => {
      const va = Number(a[sortBy] ?? 0);
      const vb = Number(b[sortBy] ?? 0);
      return sortDir === 'desc' ? vb - va : va - vb;
    });
    return filtered;
  }, [fleet, siteQuery, groupFilter, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const actions = (
    <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
      <div className="inline-flex shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`min-h-[34px] rounded-md px-2.5 py-1 font-medium transition-colors ${
              period === p
                ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <Link href="/app/sites/new" className="btn-primary shrink-0 whitespace-nowrap text-[12.5px]">
        <Plus className="h-3.5 w-3.5" />
        {tr('Add Site', '新增站点')}
      </Link>
    </div>
  );

  return (
    <AppShell
      user={user}
      sites={sites}
      title={tr('Fleet Command Matrix', '站点矩阵指挥中心')}
      subtitle={tr(
        'Real-time optical purity, human conversions, AI crawler volume, and JS error telemetry across every domain.',
        '实时汇总矩阵下所有站点的真实人类访客、纯度比、AI 爬虫收录量与前端崩溃告警。'
      )}
      actions={actions}
    >
      <div className="space-y-6">
        {loadErr && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-[var(--spec-bot-soft)] px-4 py-3 text-[13px] text-[var(--spec-bot)]">
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {loadErr}
            </span>
            <button
              type="button"
              onClick={() => fetchAll(() => true)}
              className="btn-secondary shrink-0 text-[12px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tr('Retry', '重试加载')}
            </button>
          </div>
        )}

        {/* Skeleton on initial cold load so 0s never flash */}
        {loading && !fleet ? (
          <div className="animate-pulse space-y-6" aria-busy="true" aria-label={tr('Loading fleet dashboard', '正在加载矩阵总览')}>
            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2 p-4 sm:p-5">
                  <div className="h-3 w-20 rounded bg-[var(--bg-inset)]" />
                  <div className="h-7 w-24 rounded bg-[var(--bg-inset)]" />
                </div>
              ))}
            </div>
            <div className="panel h-64 bg-[var(--bg-surface)]" />
          </div>
        ) : !loading && sites.length === 0 && (fleet?.sites.length ?? 0) === 0 ? (
          /* Onboarding Empty State */
          <div className="panel space-y-4 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--spec-human-soft)] text-[var(--spec-human)]">
              <Radar className="h-6 w-6" />
            </div>
            <h2 className="font-display text-[1.4rem] font-bold text-[var(--ink-primary)]">
              {tr('Connect Your First Property', '接入你的第一个独立站 / 工具站')}
            </h2>
            <p className="mx-auto max-w-lg text-[14px] leading-relaxed text-[var(--ink-secondary)]">
              {tr(
                'Add one 3.9 KB cookieless script to start separating Clean Human UV from datacenter bots, auditing ChatGPT Search & Google AIO readiness, and shielding Google AdSense.',
                '只需加入一行 3.9 KB 免 Cookie 脚本，即可实时区分真实人类与机房刷量、监控 OAI-SearchBot 抓取并护航 AdSense。'
              )}
            </p>
            <div className="pt-2">
              <Link href="/app/sites/new" className="btn-primary">
                <Plus className="h-4 w-4" />
                {tr('Add & Instrument First Site', '立即创建并接码')}
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Hairline 5-KPI Morning Cockpit Strip */}
            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
              <div className="p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                  {tr('Verified Human UV', '真实人类 UV')}
                </div>
                <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-human)]">
                  <AnimatedNumber value={fleet?.totals.clean_uv ?? 0} />
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                  {fleet?.totals.sites_count ?? sites.length} {tr('active sites', '个在监站点')}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                  {tr('Google 28d Exposure', 'Google 28天总曝光')}
                </div>
                <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-crawler)]">
                  <AnimatedNumber value={fleet?.totals.gsc_impressions_28d ?? 0} />
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                  {formatCompact(fleet?.totals.gsc_clicks_28d ?? 0)} {tr('real clicks', '次真实点击')}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                  {tr('Pending Growth Actions', '本周待办行动')}
                </div>
                <div
                  className="font-display mt-1 text-[1.8rem] font-bold"
                  style={{
                    color: (fleet?.totals.open_tasks_count ?? 0) > 0 ? 'var(--spec-suspect)' : 'var(--spec-human)',
                  }}
                >
                  <AnimatedNumber value={fleet?.totals.open_tasks_count ?? 0} format="raw" />
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                  {(fleet?.totals.open_tasks_count ?? 0) > 0
                    ? tr('Pages ready to optimize', '项高优提流改造')
                    : tr('All clear this week', '本周待办已清零')}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                  {tr('AI & Search Crawls', 'AI 边缘抓取')}
                </div>
                <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-crawler)]">
                  <AnimatedNumber value={fleet?.totals.edge_ai_crawls ?? 0} />
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                  {tr('ChatGPT / Claude / Googlebot', '大模型与搜索爬虫')}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                  {tr('Optical Purity', '流量纯净度')}
                </div>
                <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--ink-primary)]">
                  <AnimatedNumber value={fleet?.totals.purity_pct ?? 100} format="percent" />
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: (fleet?.totals.open_js_errors ?? 0) > 0 ? 'var(--spec-bot)' : 'var(--ink-muted)' }}>
                  {(fleet?.totals.open_js_errors ?? 0) > 0
                    ? `${fleet?.totals.open_js_errors} ${tr('open JS errors', '个未修前端报错')}`
                    : tr('Zero JS crashes', '零前端运行崩溃')}
                </div>
              </div>
            </div>

            {/* Sites Matrix Table FIRST (Morning Cockpit Priority) */}
            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
                <div>
                  <h2 className="text-[15.5px] font-semibold text-[var(--ink-primary)]">
                    {tr('Portfolio Growth & Traffic Cockpit', '站点增长与流量每日驾驶舱')}
                  </h2>
                  <span className="text-[12px] text-[var(--ink-muted)]">
                    {loading
                      ? tr('Refreshing...', '加载中...')
                      : tr(
                          `Showing ${visibleSites.length}/${fleet?.sites.length ?? 0} sites · Click any pending task to jump directly to fixes`,
                          `共 ${visibleSites.length}/${fleet?.sites.length ?? 0} 个站点 · 点击「本周待办」可直接跳转具体修改文案`
                        )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {groupTags.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[11.5px]">
                      <button
                        type="button"
                        onClick={() => setGroupFilter('all')}
                        className={`rounded px-2 py-1 font-medium ${
                          groupFilter === 'all' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                        }`}
                      >
                        {tr('All', '全部分组')}
                      </button>
                      {groupTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setGroupFilter(tag)}
                          className={`rounded px-2 py-1 font-medium ${
                            groupFilter === tag ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[12px]">
                    <Search className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      aria-label={tr('Filter sites by name or domain', '按站点名或域名筛选')}
                      value={siteQuery}
                      onChange={(e) => setSiteQuery(e.target.value)}
                      placeholder={tr('Filter site or domain...', '搜索站点或域名...')}
                      className="w-36 bg-transparent outline-none sm:w-44"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">{tr('Site & Domain', '站点与域名')}</th>
                      <th className="px-3 py-2.5">{tr('7d Trend', '7日走势')}</th>
                      <th className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('clean_uv')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)]"
                        >
                          <span>{tr('Human UV', '人类 UV')}</span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('gsc_impressions_28d')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)]"
                        >
                          <span>{tr('Google 28d', 'Google 28天')}</span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('open_tasks_count')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)]"
                        >
                          <span>{tr('Next Action', '本周待办')}</span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('purity_pct')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)]"
                        >
                          <span>{tr('Purity & Shield', '纯净度与防护')}</span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('edge_ai_crawls')}
                          className="inline-flex items-center gap-1 hover:text-[var(--ink-primary)]"
                        >
                          <span>{tr('AI Crawls', 'AI 抓取')}</span>
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {visibleSites.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-[var(--ink-muted)]">
                          {tr('No sites match the current search or group filter.', '没有符合当前搜索或分组条件的站点。')}
                        </td>
                      </tr>
                    ) : (
                      visibleSites.map((site) => {
                        const crawlerPv = site.crawler_pv ?? 0;
                        const suspectPv = site.suspect_pv ?? 0;
                        const fallbackBot = Math.max(0, site.raw_pv - site.clean_pv - crawlerPv - suspectPv);
                        const botPv = site.bot_pv ?? fallbackBot;
                        const openTasks = site.open_tasks_count ?? 0;
                        const p0Tasks = site.p0_tasks_count ?? 0;
                        return (
                          <tr
                            key={site.site_id}
                            className="transition-colors hover:bg-[var(--bg-inset)]/60"
                          >
                            <td className="px-4 py-3">
                              <Link
                                href={`/app/sites/${site.site_id}`}
                                className="group inline-flex flex-col hover:underline"
                              >
                                <span className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)] group-hover:text-[var(--spec-human)]">
                                  <span>{site.name}</span>
                                  <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-muted)] group-hover:text-[var(--spec-human)]" />
                                </span>
                                <span className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                                  {site.domains[0] || site.site_id}
                                  {site.group_tag && site.group_tag !== 'Default' ? ` · ${site.group_tag}` : ''}
                                </span>
                              </Link>
                            </td>
                            <td className="px-3 py-3">
                              <MiniSparkline points={site.sparkline || []} />
                            </td>
                            <td className="tabular px-3 py-3 text-right">
                              <div className="font-semibold text-[var(--spec-human)]">{formatCompact(site.clean_uv)}</div>
                              <div className="text-[11px] text-[var(--ink-muted)]">{site.conversion_rate}% {tr('conv', '转化')}</div>
                            </td>
                            <td className="tabular px-3 py-3 text-right">
                              {site.gsc_connected ? (
                                <Link href={`/app/sites/${site.site_id}?tab=keywords`} className="hover:underline">
                                  <div className="font-mono font-semibold text-[var(--spec-crawler)]">
                                    {formatCompact(site.gsc_impressions_28d ?? 0)}
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-muted)]">
                                    {formatCompact(site.gsc_clicks_28d ?? 0)} {tr('clicks', '点击')} · {site.gsc_top10_queries ?? 0} {tr('Top10', '首页')}
                                  </div>
                                </Link>
                              ) : (
                                <Link
                                  href={`/app/sites/${site.site_id}?tab=keywords`}
                                  className="text-[11.5px] text-[var(--ink-muted)] hover:text-[var(--spec-crawler)] hover:underline"
                                >
                                  {tr('Connect GSC →', '接 GSC →')}
                                </Link>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              {openTasks > 0 ? (
                                <Link
                                  href={`/app/sites/${site.site_id}?tab=actions`}
                                  className="group inline-flex max-w-[200px] flex-col gap-0.5"
                                >
                                  <span
                                    className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                      p0Tasks > 0
                                        ? 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
                                        : 'bg-[var(--spec-suspect-soft)] text-[var(--spec-suspect)]'
                                    }`}
                                  >
                                    {openTasks} {tr('to fix', '项待改')} →
                                  </span>
                                  {site.top_task_path && (
                                    <span className="truncate font-mono text-[10.5px] text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]">
                                      {site.top_task_path}
                                    </span>
                                  )}
                                </Link>
                              ) : (
                                <span className="inline-flex rounded-full bg-[var(--spec-human-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--spec-human)]">
                                  {tr('All clear', '已清零')}
                                </span>
                              )}
                            </td>
                            <td className="min-w-[155px] px-3 py-3">
                              <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                                <span className="tabular font-semibold text-[var(--ink-primary)]">{site.purity_pct}%</span>
                                <span className="text-[var(--ink-muted)]">{formatAdGuardMode(site.adguard_mode, lang)}</span>
                              </div>
                              <OpticalPurityBar clean={site.clean_pv} crawler={crawlerPv} suspect={suspectPv} bot={botPv} />
                            </td>
                            <td className="tabular px-4 py-3 text-right">
                              <div className="font-medium text-[var(--spec-crawler)]">{formatCompact(site.edge_ai_crawls)}</div>
                              <div className="text-[11px] text-[var(--ink-muted)]">{formatRelativeTime(site.last_event_at, lang)}</div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Fleet World Pulse Radar */}
            <LiveWorldPulseMap
              countries={geo}
              title={tr('Portfolio Global Pulse Map', '全矩阵全球光学流向图')}
              compact
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
