'use client';

import React, { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Download, ExternalLink, Search, Share2 } from 'lucide-react';
import { AppShell, type SiteSubNavItem } from '@/components/AppShell';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { LiveTrafficMonitor } from '@/components/LiveTrafficMonitor';
import { LiveWorldPulseMap } from '@/components/LiveWorldPulseMap';
import { AdGuardSimulator } from '@/components/AdGuardSimulator';
import { SessionTimelineDrawer } from '@/components/SessionTimelineDrawer';
import { SocialProofCardModal } from '@/components/SocialProofCardModal';
import { SiteCopilotTab } from '@/components/site/SiteCopilotTab';
import { SiteFunnelsTab } from '@/components/site/SiteFunnelsTab';
import { SiteGeoTab } from '@/components/site/SiteGeoTab';
import { SiteIntegrateTab } from '@/components/site/SiteIntegrateTab';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, csvExportUrl, formatCompact, formatDuration } from '@/lib/api';
import type {
  AdGuardSimulation,
  BreakdownRow,
  CrawlersResponse,
  ErrorsResponse,
  GeoCountryRow,
  PeriodKey,
  QualityResponse,
  SiteConfig,
  SiteOverviewResponse,
  SitePageRow,
  TimeseriesBucket,
  UserProfile,
} from '@/lib/types';

type TabKey = 'overview' | 'geo' | 'copilot' | 'ivt' | 'funnels' | 'health' | 'live' | 'integrate';

const PERIODS: PeriodKey[] = ['24h', 'today', '7d', '30d', '90d'];

const QUICK_DIMS: { key: string; en: string; zh: string }[] = [
  { key: 'source', en: 'Source', zh: '来源' },
  { key: 'channel', en: 'Channel', zh: '渠道' },
  { key: 'ai_ref', en: 'AI Referrals', zh: 'AI 引流' },
  { key: 'utm_source', en: 'UTM', zh: 'UTM' },
];

const MORE_DIMS: { key: string; en: string; zh: string }[] = [
  { key: 'country', en: 'Country', zh: '国家/地区' },
  { key: 'region', en: 'Region', zh: '省/州' },
  { key: 'city', en: 'City', zh: '城市' },
  { key: 'device', en: 'Device', zh: '设备类型' },
  { key: 'browser', en: 'Browser', zh: '浏览器' },
  { key: 'os', en: 'OS', zh: '操作系统' },
  { key: 'screen_size', en: 'Viewport', zh: '屏幕尺寸' },
  { key: 'utm_medium', en: 'UTM Medium', zh: 'UTM Medium' },
  { key: 'utm_campaign', en: 'UTM Campaign', zh: 'UTM 活动' },
  { key: 'entry_page', en: 'Entry Page', zh: '入口落地页' },
  { key: 'exit_page', en: 'Exit Page', zh: '离开页面' },
  { key: 'goal', en: 'Custom Events', zh: '自定义事件' },
  { key: 'outbound', en: 'Outbound Links', zh: '出站外链' },
  { key: 'downloads', en: 'Downloads', zh: '文件下载' },
];

function DeltaBadge({ value, unit = '%' }: { value?: number | null; unit?: string }) {
  if (value == null || Math.abs(value) < 0.05) {
    return <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">— vs prev</span>;
  }
  const positive = value > 0;
  return (
    <span
      className={`tabular font-mono text-[10.5px] font-semibold ${
        positive ? 'text-[var(--spec-human)]' : 'text-[var(--spec-bot)]'
      }`}
    >
      {positive ? `+${value.toFixed(1)}` : value.toFixed(1)}
      {unit} vs prev
    </span>
  );
}

export default function SiteObservatoryPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  const { siteId } = use(params);
  const router = useRouter();
  const { tr } = useI18n();

  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [tab, setTab] = useState<TabKey>('overview');
  const [dim, setDim] = useState<string>('source');
  const [techDim, setTechDim] = useState<'device' | 'browser' | 'os'>('device');
  const [pageFilter, setPageFilter] = useState('');

  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [site, setSite] = useState<SiteConfig | null>(null);
  const [overview, setOverview] = useState<SiteOverviewResponse | null>(null);
  const [timeseries, setTimeseries] = useState<TimeseriesBucket[]>([]);
  const [releases, setReleases] = useState<{ release_tag: string; deployed_at: string }[]>([]);
  const [geo, setGeo] = useState<GeoCountryRow[]>([]);
  const [pages, setPages] = useState<SitePageRow[]>([]);
  const [breakdown, setBreakdown] = useState<BreakdownRow[]>([]);
  const [techRows, setTechRows] = useState<BreakdownRow[]>([]);
  const [quality, setQuality] = useState<QualityResponse | null>(null);
  const [sim, setSim] = useState<AdGuardSimulation | null>(null);
  const [crawlers, setCrawlers] = useState<CrawlersResponse | null>(null);
  const [errors, setErrors] = useState<ErrorsResponse | null>(null);
  const [copilotOpenCount, setCopilotOpenCount] = useState<number>(0);

  const [proofOpen, setProofOpen] = useState(false);
  const [drawerSession, setDrawerSession] = useState<string | null>(null);

  useEffect(() => {
    try {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'dimensions') {
        setTab('overview');
      } else if (qTab && ['overview', 'geo', 'copilot', 'ivt', 'funnels', 'health', 'live', 'integrate'].includes(qTab)) {
        setTab(qTab as TabKey);
      }
    } catch {}
  }, []);

  const selectTab = (next: TabKey) => {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    } catch {}
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
      apiFetch<{ site: SiteConfig }>(`/v1/sites/${siteId}`),
      apiFetch<SiteOverviewResponse>(`/v1/sites/${siteId}/overview?period=${period}`),
      apiFetch<{ buckets: TimeseriesBucket[]; releases: { release_tag: string; deployed_at: string }[] }>(
        `/v1/sites/${siteId}/timeseries?period=${period}`
      ),
      apiFetch<{ countries: GeoCountryRow[] }>(`/v1/sites/${siteId}/geo?period=${period}`),
      apiFetch<{ pages: SitePageRow[] }>(`/v1/sites/${siteId}/pages?period=${period}&limit=40`),
      apiFetch<QualityResponse>(`/v1/sites/${siteId}/quality?period=${period}`),
      apiFetch<AdGuardSimulation>(`/v1/sites/${siteId}/adguard/simulate?period=${period}`),
      apiFetch<CrawlersResponse>(`/v1/sites/${siteId}/crawlers?period=${period}`),
      apiFetch<ErrorsResponse>(`/v1/sites/${siteId}/errors?period=${period}`),
      apiFetch<{ summary?: { open?: number } }>(`/v1/sites/${siteId}/copilot/tasks?status=open`).catch(() => ({ summary: { open: 0 } })),
    ])
      .then(
        ([
          meRes,
          sitesRes,
          siteRes,
          ovRes,
          tsRes,
          geoRes,
          pgRes,
          qRes,
          simRes,
          crRes,
          errRes,
          copRes,
        ]) => {
          if (!active) return;
          setUser(meRes.user);
          setSites(sitesRes.sites);
          setSite(siteRes.site);
          setOverview(ovRes);
          setTimeseries(tsRes.buckets || []);
          setReleases(tsRes.releases || []);
          setGeo(geoRes.countries || []);
          setPages(pgRes.pages || []);
          setQuality(qRes);
          setSim(simRes);
          setCrawlers(crRes);
          setErrors(errRes);
          setCopilotOpenCount(Number(copRes?.summary?.open || 0));
        }
      )
      .catch((e: Error) => {
        if (e.message === 'UNAUTHORIZED') router.replace('/login');
      });

    return () => {
      active = false;
    };
  }, [siteId, period, router]);

  useEffect(() => {
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${dim}&limit=15`)
      .then((res) => setBreakdown(res.items || []))
      .catch(() => {});
  }, [siteId, period, dim]);

  useEffect(() => {
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${techDim}&limit=8`)
      .then((res) => setTechRows(res.items || []))
      .catch(() => {});
  }, [siteId, period, techDim]);

  const filteredPages = useMemo(() => {
    const q = pageFilter.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter((p) => p.path.toLowerCase().includes(q));
  }, [pages, pageFilter]);

  const patchErrorStatus = async (errorId: number, status: 'open' | 'resolved' | 'ignored') => {
    await apiFetch(`/v1/sites/${siteId}/errors/${errorId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setErrors((prev) =>
      prev
        ? {
            ...prev,
            errors: prev.errors.map((e) => (e.id === errorId ? { ...e, status } : e)),
          }
        : prev
    );
  };

  const siteSubNav: SiteSubNavItem[] = [
    { key: 'overview', label: tr('Overview', '核心总览'), active: tab === 'overview', onClick: () => selectTab('overview') },
    { key: 'geo', label: tr('Search & GEO', '搜索词与 GEO'), active: tab === 'geo', onClick: () => selectTab('geo') },
    {
      key: 'copilot',
      label: tr('Growth Copilot', '增长副驾'),
      active: tab === 'copilot',
      onClick: () => selectTab('copilot'),
      badge: copilotOpenCount > 0 ? copilotOpenCount : undefined,
    },
    { key: 'ivt', label: tr('AdGuard & IVT', '广告防作弊'), active: tab === 'ivt', onClick: () => selectTab('ivt') },
    { key: 'funnels', label: tr('Funnels & Goals', '转化漏斗与目标'), active: tab === 'funnels', onClick: () => selectTab('funnels') },
    {
      key: 'health',
      label: tr('Errors & Vitals', '报错与性能'),
      active: tab === 'health',
      onClick: () => selectTab('health'),
      badge: overview?.open_js_errors ? overview.open_js_errors : undefined,
    },
    { key: 'live', label: tr('Live Stream', '30m 实时流'), active: tab === 'live', onClick: () => selectTab('live') },
    { key: 'integrate', label: tr('Install & Export', '接码与导出'), active: tab === 'integrate', onClick: () => selectTab('integrate') },
  ];

  const actions = (
    <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-0.5">
      <div className="inline-flex shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`min-h-[32px] rounded-md px-2.5 py-1 font-medium transition-colors ${
              period === p ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setProofOpen(true)} className="btn-secondary shrink-0 whitespace-nowrap text-[12px]">
        <Share2 className="h-3.5 w-3.5" />
        {tr('Proof Card', '分享证书卡')}
      </button>
      {site?.public_share_enabled && site.public_share_slug && (
        <Link href={`/live/${site.public_share_slug}`} className="btn-secondary shrink-0 whitespace-nowrap text-[12px]">
          <ExternalLink className="h-3.5 w-3.5" />
          {tr('Live Board', '公开页')}
        </Link>
      )}
    </div>
  );

  const maxDimUv = Math.max(1, ...breakdown.map((r) => r.clean_uv));
  const maxTechUv = Math.max(1, ...techRows.map((r) => r.clean_uv));
  const totalTechUv = Math.max(1, techRows.reduce((acc, r) => acc + r.clean_uv, 0));

  return (
    <AppShell
      user={user}
      sites={sites}
      activeSiteId={siteId}
      siteSubNav={siteSubNav}
      title={site?.name || siteId}
      subtitle={site ? `ID: ${site.site_id} · ${site.domains.join(' · ')} · AdGuard: ${site.adguard_mode}` : tr('Loading telemetry...', '加载监控中...')}
      actions={actions}
    >
      <div className="space-y-6">
        {/* VIEW 1: OVERVIEW (Default Plausible-Style Dashboard) */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {/* Compact 6-KPI Hairline Strip */}
            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Verified Human UV', '真实人类 UV')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
                  <AnimatedNumber value={overview?.clean_uv ?? 0} />
                </div>
                <div className="mt-0.5">
                  <DeltaBadge value={overview?.delta_clean_uv_pct} />
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Optical Purity', '流量纯净度')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold">
                  <AnimatedNumber value={overview?.purity_pct ?? 100} format="percent" />
                </div>
                <div className="mt-0.5">
                  <DeltaBadge value={overview?.delta_purity_pts} unit="pt" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Conversion Rate', '核心转化率')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold">
                  <AnimatedNumber value={overview?.conversion_rate ?? 0} format="percent" />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  {(overview?.revenue_usd ?? 0) > 0 ? (
                    <span className="font-mono text-[10.5px] font-semibold text-[var(--spec-human)]">
                      ${(overview?.revenue_usd ?? 0).toFixed(0)} · ${(overview?.rpv_usd ?? 0).toFixed(2)}/v
                    </span>
                  ) : (
                    <DeltaBadge value={overview?.delta_conversion_pts} unit="pt" />
                  )}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Avg Dwell', '平均停留')}</div>
                <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold">
                  {formatDuration(overview?.avg_duration_ms ?? 0)}
                </div>
                <div className="mt-0.5">
                  <DeltaBadge value={overview?.delta_avg_duration_pct} />
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('AI Edge Crawls', 'AI 边缘抓取')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
                  <AnimatedNumber value={overview?.edge_ai_crawls ?? 0} />
                </div>
                <div className="mt-0.5">
                  <DeltaBadge value={overview?.delta_ai_crawls_pct} />
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Open JS Errors', '未解决报错')}</div>
                <div
                  className="font-display mt-0.5 text-[1.45rem] font-bold"
                  style={{ color: (overview?.open_js_errors ?? 0) > 0 ? 'var(--spec-bot)' : 'var(--ink-primary)' }}
                >
                  <AnimatedNumber value={overview?.open_js_errors ?? 0} format="raw" />
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {(overview?.payments_count ?? 0) > 0
                    ? `${overview?.payments_count} verified tx`
                    : tr('release sentry', '绑定发版监测')}
                </div>
              </div>
            </div>

            {/* Spectrum Timeseries Chart */}
            <div className="panel p-4 sm:p-5">
              <DualTrackPrismChart buckets={timeseries} releases={releases} height={215} />
            </div>

            {/* Plausible-Style 2x2 Analytics Grid */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Top Left: Top Pages */}
              <div className="panel flex flex-col overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
                  <h2 className="text-[15px] font-semibold">{tr('Top Verified Pages', '热门页面与转化率')}</h2>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 text-[12px]">
                      <Search className="h-3 w-3 text-[var(--ink-muted)]" />
                      <input
                        aria-label={tr('Filter page path', '筛选页面路径')}
                        value={pageFilter}
                        onChange={(e) => setPageFilter(e.target.value)}
                        placeholder={tr('Filter...', '筛选...')}
                        className="w-24 bg-transparent outline-none"
                      />
                    </div>
                    <a href={csvExportUrl(siteId, 'pages', period)} className="btn-secondary text-[12px]">
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </a>
                  </div>
                </div>
                <div className="flex-1 overflow-x-auto">
                  {filteredPages.length === 0 ? (
                    <div className="p-8 text-center text-[13px] text-[var(--ink-muted)]">
                      {tr('No verified page visits in this window yet.', '当前时间窗口暂无页面访问数据。')}
                    </div>
                  ) : (
                    <table className="w-full text-left text-[13px]">
                      <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                        <tr>
                          <th className="px-4 py-2">{tr('Path', '页面路径')}</th>
                          <th className="px-3 py-2 text-right">{tr('UV', '人类 UV')}</th>
                          <th className="px-3 py-2 text-right">{tr('Conv', '转化')}</th>
                          <th className="px-3 py-2 text-right">{tr('Dwell', '停留')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {filteredPages.slice(0, 10).map((p) => (
                          <tr key={p.path}>
                            <td className="max-w-[220px] truncate px-4 py-2 font-mono text-[12px]">{p.path}</td>
                            <td className="tabular px-3 py-2 text-right font-semibold text-[var(--spec-human)]">
                              {formatCompact(p.clean_uv)}
                            </td>
                            <td className="tabular px-3 py-2 text-right font-semibold">{p.conversion_rate}%</td>
                            <td className="tabular px-3 py-2 text-right text-[var(--ink-secondary)]">
                              {formatDuration(p.avg_duration_ms)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Top Right: Acquisition & Dimensions (4 quick pills + dropdown selector) */}
              <div className="panel flex flex-col overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1">
                    {QUICK_DIMS.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        onClick={() => setDim(d.key)}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                          dim === d.key
                            ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                            : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                        }`}
                      >
                        {tr(d.en, d.zh)}
                      </button>
                    ))}
                    <select
                      aria-label={tr('More dimensions', '更多维度')}
                      value={MORE_DIMS.some((m) => m.key === dim) ? dim : ''}
                      onChange={(e) => {
                        if (e.target.value) setDim(e.target.value);
                      }}
                      className={`rounded-md border border-[var(--border-hairline)] px-2 py-1 text-[12px] font-medium outline-none ${
                        MORE_DIMS.some((m) => m.key === dim)
                          ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                          : 'bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <option value="">{tr('More dims...', '更多维度...')}</option>
                      {MORE_DIMS.map((d) => (
                        <option key={d.key} value={d.key}>
                          {tr(d.en, d.zh)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <a href={csvExportUrl(siteId, 'sources', period)} className="btn-secondary shrink-0 text-[12px]">
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </a>
                </div>
                <div className="flex-1 overflow-x-auto">
                  {breakdown.length === 0 ? (
                    <div className="p-8 text-center text-[13px] text-[var(--ink-muted)]">
                      {tr('No breakdown items recorded in this window.', '当前维度暂无流量数据。')}
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                      {breakdown.slice(0, 10).map((row) => {
                        const pct = Math.max(4, Math.round((row.clean_uv / maxDimUv) * 100));
                        return (
                          <div key={row.key} className="relative px-4 py-2.5">
                            <div
                              className="pointer-events-none absolute inset-y-1 left-2 rounded bg-[var(--spec-human-soft)] opacity-45"
                              style={{ width: `calc(${pct}% - 16px)` }}
                            />
                            <div className="relative flex items-center justify-between gap-3">
                              <span className="truncate font-mono text-[12px] font-medium text-[var(--ink-primary)]">
                                {row.key}
                              </span>
                              <span className="tabular shrink-0 font-mono text-[12px]">
                                <span className="font-semibold text-[var(--spec-human)]">{formatCompact(row.clean_uv)} UV</span>
                                <span className="ml-2 text-[var(--ink-muted)]">{row.conversion_rate}%</span>
                                {row.revenue_usd > 0 && (
                                  <span className="ml-2 text-[var(--ink-primary)]">
                                    ${row.revenue_usd.toFixed(0)}
                                    {(row.rpv_usd ?? 0) > 0 ? ` ($${row.rpv_usd!.toFixed(2)}/v)` : ''}
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Left: Global Pulse Map */}
              <LiveWorldPulseMap countries={geo} compact />

              {/* Bottom Right: Devices / Browser / OS & Quick Navigation */}
              <div className="panel flex flex-col justify-between overflow-hidden">
                <div>
                  <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
                    <h2 className="text-[15px] font-semibold">{tr('Devices & Client Stack', '设备、浏览器与系统环境')}</h2>
                    <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[11.5px]">
                      {(
                        [
                          ['device', tr('Device', '设备')],
                          ['browser', tr('Browser', '浏览器')],
                          ['os', tr('OS', '系统')],
                        ] as const
                      ).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setTechDim(k)}
                          className={`rounded px-2 py-0.5 font-medium ${
                            techDim === k ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {techRows.length === 0 ? (
                      <div className="p-8 text-center text-[13px] text-[var(--ink-muted)]">
                        {tr('No client telemetry captured yet.', '暂无客户端设备统计。')}
                      </div>
                    ) : (
                      techRows.slice(0, 6).map((r) => {
                        const share = Math.round((r.clean_uv / totalTechUv) * 100);
                        const barW = Math.max(4, Math.round((r.clean_uv / maxTechUv) * 100));
                        return (
                          <div key={r.key} className="space-y-1 px-5 py-2.5">
                            <div className="flex items-center justify-between text-[12.5px]">
                              <span className="font-medium text-[var(--ink-primary)]">{r.key}</span>
                              <span className="tabular font-mono text-[var(--ink-secondary)]">
                                {formatCompact(r.clean_uv)} UV · {share}%
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-inset)]">
                              <div className="h-full rounded-full bg-[var(--spec-crawler)]" style={{ width: `${barW}%` }} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] px-5 py-3 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => selectTab('geo')}
                    className="inline-flex items-center gap-1.5 font-semibold text-[var(--spec-human)] hover:underline"
                  >
                    {tr('Open Search Keywords, GSC & GEO Audit', '查看 Google 搜索词、CPC 与 GEO 体检')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectTab('ivt')}
                    className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    {tr('Inspect AdGuard Rules ->', '查看反爬拦截 ->')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: SEARCH & GEO (Directly Above the Fold!) */}
        {tab === 'geo' && site && (
          <SiteGeoTab site={site} period={period} crawlers={crawlers} />
        )}

        {/* VIEW 3: GROWTH COPILOT */}
        {tab === 'copilot' && site && (
          <SiteCopilotTab site={site} onTasksChanged={setCopilotOpenCount} />
        )}

        {/* VIEW 3: ADGUARD & IVT SHIELD (Directly Above the Fold) */}
        {tab === 'ivt' && (
          <div className="space-y-6">
            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-4">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Optical Purity', '流量纯净度')}</div>
                <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold text-[var(--spec-human)]">
                  {overview?.purity_pct ?? 100}%
                </div>
              </div>
              <div className="p-4">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Clean Human Hits', '干净人类 PV')}</div>
                <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold">
                  {formatCompact(quality?.verdicts.clean ?? overview?.clean_pv ?? 0)}
                </div>
              </div>
              <div className="p-4">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Suspect Proxies', '灰产可疑代理')}</div>
                <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold text-[var(--spec-suspect)]">
                  {formatCompact(quality?.verdicts.suspect ?? overview?.suspect_pv ?? 0)}
                </div>
              </div>
              <div className="p-4">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Confirmed Bots', '确认拦截机器')}</div>
                <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold text-[var(--spec-bot)]">
                  {formatCompact(quality?.verdicts.bot ?? overview?.bot_pv ?? 0)}
                </div>
              </div>
            </div>

            {site && sim && (
              <AdGuardSimulator
                siteId={site.site_id}
                currentMode={site.adguard_mode}
                simulation={sim}
                onModeSaved={(mode) => setSite((prev) => (prev ? { ...prev, adguard_mode: mode } : prev))}
              />
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="panel space-y-3 p-5">
                <h2 className="text-[15.5px] font-semibold">{tr('Bot Score Distribution', '风险评分分布直方图')}</h2>
                {(quality?.histogram || []).map((h) => {
                  const maxH = Math.max(1, ...(quality?.histogram || []).map((x) => x.count));
                  return (
                    <div key={h.band} className="space-y-1 text-[12.5px]">
                      <div className="flex justify-between">
                        <span className="font-mono font-medium">{h.band} pts</span>
                        <span className="tabular font-semibold">{h.count}</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                        <div
                          className="h-full rounded-full bg-[var(--spec-bot)]"
                          style={{ width: `${Math.round((h.count / maxH) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="panel space-y-3 p-5">
                <h2 className="text-[15.5px] font-semibold">{tr('Triggered IVT Signals', '命中的机器识别特征')}</h2>
                {(quality?.signals || []).length === 0 ? (
                  <div className="py-6 text-[13px] text-[var(--ink-muted)]">{tr('No risk signals triggered.', '暂无高风险信号触发。')}</div>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                    {(quality?.signals || []).map((s) => (
                      <div key={s.bit} className="flex items-center justify-between py-2">
                        <span>{s.label}</span>
                        <span className="tabular font-mono font-semibold text-[var(--spec-suspect)]">{s.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
                <h2 className="text-[15.5px] font-semibold">
                  {tr('Suspicious & Blocked Sessions (Click row to audit)', '高风险可疑会话列表（点击回溯详情）')}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">Session</th>
                      <th className="px-4 py-2.5">{tr('Entry Path', '入口页面')}</th>
                      <th className="px-4 py-2.5">{tr('Signals', '风险特征')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Score', '评分')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {(quality?.suspicious_sessions || []).map((s) => (
                      <tr
                        key={s.session_id}
                        onClick={() => setDrawerSession(s.session_id)}
                        className="cursor-pointer transition-colors hover:bg-[var(--bg-inset)]"
                      >
                        <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--spec-crawler)]">{s.session_id}</td>
                        <td className="px-4 py-2.5 font-mono text-[12px]">{s.entry_page} · {s.country}</td>
                        <td className="px-4 py-2.5 text-[12px] text-[var(--ink-secondary)]">{s.flags.join(', ')}</td>
                        <td className="tabular px-4 py-2.5 text-right font-mono font-bold text-[var(--spec-bot)]">{s.bot_score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: FUNNELS & GOALS */}
        {tab === 'funnels' && <SiteFunnelsTab siteId={siteId} period={period} />}

        {/* VIEW 5: ERRORS & WEB VITALS */}
        {tab === 'health' && (
          <div className="space-y-6">
            <div className="panel grid grid-cols-3 divide-x divide-[var(--border-hairline)]">
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">LCP P75</div>
                <div className="font-display tabular mt-1 text-[1.6rem] font-bold text-[var(--spec-human)]">
                  {errors?.vitals.lcp_p75 != null ? `${errors.vitals.lcp_p75} ms` : '—'}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">INP P75</div>
                <div className="font-display tabular mt-1 text-[1.6rem] font-bold text-[var(--spec-crawler)]">
                  {errors?.vitals.inp_p75 != null ? `${errors.vitals.inp_p75} ms` : '—'}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">CLS P75</div>
                <div className="font-display tabular mt-1 text-[1.6rem] font-bold">
                  {errors?.vitals.cls_p75 != null ? errors.vitals.cls_p75 : '—'}
                </div>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
                <h2 className="text-[15.5px] font-semibold">{tr('Release-Grouped JS Exception Sentry', '按发版聚类的前端 JS 异常捕获')}</h2>
                <a href={csvExportUrl(siteId, 'errors', period)} className="btn-secondary text-[12px]">
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </a>
              </div>
              <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                {(errors?.errors || []).length === 0 ? (
                  <div className="p-6 text-center text-[var(--ink-muted)]">{tr('Zero runtime JS errors captured.', '零前端运行报错，代码健壮度极佳。')}</div>
                ) : (
                  (errors?.errors || []).map((errItem) => (
                    <div key={errItem.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px]">{errItem.release_tag}</span>
                          <span className="font-mono text-[12px] text-[var(--ink-muted)]">{errItem.path}</span>
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              errItem.status === 'open'
                                ? 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
                                : 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                            }`}
                          >
                            {errItem.status}
                          </span>
                        </div>
                        <div className="mt-1 truncate font-mono text-[12.5px] font-medium">{errItem.message}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular font-mono text-[12px] font-semibold">{errItem.occurrences}x</span>
                        {errItem.status !== 'resolved' ? (
                          <button type="button" onClick={() => patchErrorStatus(errItem.id, 'resolved')} className="btn-secondary text-[12px]">
                            {tr('Resolve', '标记修复')}
                          </button>
                        ) : (
                          <button type="button" onClick={() => patchErrorStatus(errItem.id, 'open')} className="btn-secondary text-[12px]">
                            {tr('Reopen', '重新打开')}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 6: LIVE 30M STREAM */}
        {tab === 'live' && (
          <LiveTrafficMonitor siteId={siteId} onSelectSession={setDrawerSession} />
        )}

        {/* VIEW 7: INSTALL & EXPORT */}
        {tab === 'integrate' && site && (
          <SiteIntegrateTab site={site} onSiteUpdated={(s) => setSite(s)} />
        )}
      </div>

      <SessionTimelineDrawer
        siteId={siteId}
        sessionId={drawerSession}
        onClose={() => setDrawerSession(null)}
      />

      {site && overview && (
        <SocialProofCardModal
          open={proofOpen}
          onClose={() => setProofOpen(false)}
          siteName={site.name}
          domain={site.domains[0] || site.site_id}
          period={period}
          cleanUv={overview.clean_uv}
          purityPct={overview.purity_pct}
          aiCrawls={overview.edge_ai_crawls}
          conversionRate={overview.conversion_rate}
        />
      )}
    </AppShell>
  );
}
