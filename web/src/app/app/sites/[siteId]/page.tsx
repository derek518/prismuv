'use client';

import React, { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, ExternalLink, Search, Share2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { LiveTrafficMonitor } from '@/components/LiveTrafficMonitor';
import { LiveWorldPulseMap } from '@/components/LiveWorldPulseMap';
import { AdGuardSimulator } from '@/components/AdGuardSimulator';
import { SessionTimelineDrawer } from '@/components/SessionTimelineDrawer';
import { SocialProofCardModal } from '@/components/SocialProofCardModal';
import { SiteFunnelsTab } from '@/components/site/SiteFunnelsTab';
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

type TabKey = 'live' | 'dimensions' | 'funnels' | 'ivt' | 'geo' | 'health' | 'integrate';

const PERIODS: PeriodKey[] = ['24h', 'today', '7d', '30d', '90d'];

const DIMENSIONS: { key: string; en: string; zh: string }[] = [
  { key: 'source', en: 'Source', zh: '来源域名' },
  { key: 'channel', en: 'Channel Group', zh: '流量渠道' },
  { key: 'ai_ref', en: 'AI Citation Source', zh: 'AI 引流引擎' },
  { key: 'country', en: 'Country', zh: '国家/地区' },
  { key: 'region', en: 'Region', zh: '省/州' },
  { key: 'city', en: 'City', zh: '城市' },
  { key: 'device', en: 'Device Type', zh: '设备类型' },
  { key: 'browser', en: 'Browser', zh: '浏览器' },
  { key: 'os', en: 'Operating System', zh: '操作系统' },
  { key: 'screen_size', en: 'Viewport Size', zh: '屏幕尺寸' },
  { key: 'utm_source', en: 'UTM Source', zh: 'UTM Source' },
  { key: 'utm_medium', en: 'UTM Medium', zh: 'UTM Medium' },
  { key: 'utm_campaign', en: 'UTM Campaign', zh: 'UTM 活动' },
  { key: 'entry_page', en: 'Entry Page', zh: '着陆入口页' },
  { key: 'exit_page', en: 'Exit Page', zh: '跳出离开页' },
  { key: 'goal', en: 'Events / Goals', zh: '自定义事件' },
  { key: 'outbound', en: 'Outbound Links', zh: '出站外链' },
  { key: 'downloads', en: 'File Downloads', zh: '文件下载' },
];

export default function SiteObservatoryPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  const { siteId } = use(params);
  const router = useRouter();
  const { tr } = useI18n();

  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [tab, setTab] = useState<TabKey>('live');
  const [dim, setDim] = useState<string>('source');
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
  const [quality, setQuality] = useState<QualityResponse | null>(null);
  const [sim, setSim] = useState<AdGuardSimulation | null>(null);
  const [crawlers, setCrawlers] = useState<CrawlersResponse | null>(null);
  const [errors, setErrors] = useState<ErrorsResponse | null>(null);

  const [proofOpen, setProofOpen] = useState(false);
  const [drawerSession, setDrawerSession] = useState<string | null>(null);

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
      apiFetch<{ pages: SitePageRow[] }>(`/v1/sites/${siteId}/pages?period=${period}&limit=60`),
      apiFetch<QualityResponse>(`/v1/sites/${siteId}/quality?period=${period}`),
      apiFetch<AdGuardSimulation>(`/v1/sites/${siteId}/adguard/simulate?period=${period}`),
      apiFetch<CrawlersResponse>(`/v1/sites/${siteId}/crawlers?period=${period}`),
      apiFetch<ErrorsResponse>(`/v1/sites/${siteId}/errors?period=${period}`),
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
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${dim}&limit=30`)
      .then((res) => setBreakdown(res.items || []))
      .catch(() => {});
  }, [siteId, period, dim]);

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

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'live', label: tr('Live Pulse', '实时脉冲') },
    { key: 'dimensions', label: tr('Pages & Dimensions', '页面与多维分析') },
    { key: 'funnels', label: tr('Funnels & Goals', '转化漏斗与目标') },
    { key: 'ivt', label: tr('IVT Shield & AdGuard', '反爬与 AdGuard') },
    { key: 'geo', label: tr('AI & GEO Radar', 'AI 与 GEO 雷达') },
    { key: 'health', label: tr('Runtime Health', '崩溃与性能 Vitals') },
    { key: 'integrate', label: tr('Integrate, Test & AI', '接码、自检与 AI') },
  ];

  const actions = (
    <>
      <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              period === p ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setProofOpen(true)} className="btn-secondary text-[12px]">
        <Share2 className="h-3.5 w-3.5" />
        {tr('Proof Card', '分享证书卡')}
      </button>
      {site?.public_share_enabled && site.public_share_slug && (
        <Link href={`/live/${site.public_share_slug}`} className="btn-secondary text-[12px]">
          <ExternalLink className="h-3.5 w-3.5" />
          {tr('Live Board', '公开页')}
        </Link>
      )}
    </>
  );

  return (
    <AppShell
      user={user}
      sites={sites}
      activeSiteId={siteId}
      title={site?.name || siteId}
      subtitle={site ? `${site.domains.join(' · ')} · AdGuard: ${site.adguard_mode}` : tr('Loading telemetry...', '加载监控中...')}
      actions={actions}
    >
      <div className="space-y-6">
        {/* Persistent Hairline KPI Strip */}
        <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
          <div className="p-4">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Verified Human UV', '真实人类 UV')}</div>
            <div className="font-display mt-0.5 text-[1.55rem] font-bold text-[var(--spec-human)]">
              <AnimatedNumber value={overview?.clean_uv ?? 0} />
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Optical Purity', '流量纯净度')}</div>
            <div className="font-display mt-0.5 text-[1.55rem] font-bold">
              <AnimatedNumber value={overview?.purity_pct ?? 100} format="percent" />
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Conversion Rate', '核心转化率')}</div>
            <div className="font-display mt-0.5 text-[1.55rem] font-bold">
              <AnimatedNumber value={overview?.conversion_rate ?? 0} format="percent" />
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Avg Dwell', '平均停留')}</div>
            <div className="font-display tabular mt-0.5 text-[1.55rem] font-bold">
              {formatDuration(overview?.avg_duration_ms ?? 0)}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('AI Edge Crawls', 'AI 边缘抓取')}</div>
            <div className="font-display mt-0.5 text-[1.55rem] font-bold text-[var(--spec-crawler)]">
              <AnimatedNumber value={overview?.edge_ai_crawls ?? 0} />
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Open JS Errors', '未解决报错')}</div>
            <div
              className="font-display mt-0.5 text-[1.55rem] font-bold"
              style={{ color: (overview?.open_js_errors ?? 0) > 0 ? 'var(--spec-bot)' : 'var(--ink-primary)' }}
            >
              <AnimatedNumber value={overview?.open_js_errors ?? 0} format="raw" />
            </div>
          </div>
        </div>

        {/* Spectrum Timeseries Chart */}
        <div className="panel p-5">
          <DualTrackPrismChart buckets={timeseries} releases={releases} height={265} />
        </div>

        {/* 7-Tab Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-hairline)] pb-3">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                tab === t.key
                  ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                  : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: LIVE PULSE */}
        {tab === 'live' && (
          <div className="space-y-6">
            <LiveTrafficMonitor siteId={siteId} onSelectSession={setDrawerSession} />
            <LiveWorldPulseMap countries={geo} compact />
          </div>
        )}

        {/* TAB 2: PAGES & DIMENSIONS */}
        {tab === 'dimensions' && (
          <div className="space-y-6">
            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
                <h2 className="text-[15.5px] font-semibold">{tr('Top Verified Pages', '热门页面真实转化榜')}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[12.5px]">
                    <Search className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      aria-label={tr('Filter page path', '筛选页面路径')}
                      value={pageFilter}
                      onChange={(e) => setPageFilter(e.target.value)}
                      placeholder={tr('Filter path...', '筛选路径...')}
                      className="w-36 bg-transparent outline-none"
                    />
                  </div>
                  <a href={csvExportUrl(siteId, 'pages', period)} className="btn-secondary text-[12px]">
                    <Download className="h-3.5 w-3.5" />
                    {tr('Export Pages CSV', '导出页面 CSV')}
                  </a>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">{tr('Path', '页面路径')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Human UV', '人类 UV')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Raw PV', '原始 PV')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Dwell', '平均停留')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Scroll', '深度')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Conv %', '转化率')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('JS Err', '报错')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredPages.map((p) => (
                      <tr key={p.path}>
                        <td className="max-w-[260px] truncate px-4 py-2.5 font-mono text-[12px]">{p.path}</td>
                        <td className="tabular px-4 py-2.5 text-right font-semibold text-[var(--spec-human)]">{formatCompact(p.clean_uv)}</td>
                        <td className="tabular px-4 py-2.5 text-right text-[var(--ink-secondary)]">{formatCompact(p.raw_pv)}</td>
                        <td className="tabular px-4 py-2.5 text-right">{formatDuration(p.avg_duration_ms)}</td>
                        <td className="tabular px-4 py-2.5 text-right">{p.avg_scroll}%</td>
                        <td className="tabular px-4 py-2.5 text-right font-semibold">{p.conversion_rate}%</td>
                        <td className="tabular px-4 py-2.5 text-right font-mono" style={{ color: p.open_js_errors > 0 ? 'var(--spec-bot)' : 'var(--ink-muted)' }}>
                          {p.open_js_errors}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
                <div className="flex flex-wrap gap-1.5">
                  {DIMENSIONS.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setDim(d.key)}
                      className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${
                        dim === d.key
                          ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {tr(d.en, d.zh)}
                    </button>
                  ))}
                </div>
                <a href={csvExportUrl(siteId, 'sources', period)} className="btn-secondary shrink-0 text-[12px]">
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </a>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">{tr('Dimension Value', '维度细分项')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Human UV', '人类 UV')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Raw PV', '原始 PV')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Conv %', '转化率')}</th>
                      <th className="px-4 py-2.5 text-right">{tr('Revenue', '归因收入')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {breakdown.map((row) => (
                      <tr key={row.key}>
                        <td className="px-4 py-2.5 font-mono text-[12px] font-medium">{row.key}</td>
                        <td className="tabular px-4 py-2.5 text-right font-semibold text-[var(--spec-human)]">{formatCompact(row.clean_uv)}</td>
                        <td className="tabular px-4 py-2.5 text-right text-[var(--ink-secondary)]">{formatCompact(row.raw_pv)}</td>
                        <td className="tabular px-4 py-2.5 text-right">{row.conversion_rate}%</td>
                        <td className="tabular px-4 py-2.5 text-right font-mono">${row.revenue_usd.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FUNNELS & GOALS */}
        {tab === 'funnels' && <SiteFunnelsTab siteId={siteId} period={period} />}

        {/* TAB 4: IVT SHIELD & ADGUARD */}
        {tab === 'ivt' && (
          <div className="space-y-6">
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

        {/* TAB 5: AI & GEO RADAR */}
        {tab === 'geo' && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
                  <h2 className="text-[15.5px] font-semibold">{tr('Edge AI & Search Crawlers', '边缘 AI 与搜索引擎爬虫')}</h2>
                  <a href={csvExportUrl(siteId, 'crawlers', period)} className="btn-secondary text-[12px]">
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </a>
                </div>
                <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                  {(crawlers?.edge_crawlers || []).map((c) => (
                    <div key={c.crawler} className="flex items-center justify-between px-4 py-2.5">
                      <div>
                        <div className="font-semibold">{c.crawler}</div>
                        <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{c.category} · {c.unique_paths} paths</div>
                      </div>
                      <div className="tabular font-mono font-semibold text-[var(--spec-crawler)]">{c.hits} hits</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel overflow-hidden">
                <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
                  <h2 className="text-[15.5px] font-semibold">{tr('AI Engine Human Referrals & Conversions', '大模型引用带来的人类访客与转化')}</h2>
                </div>
                <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                  {(crawlers?.ai_referrals || []).map((r) => (
                    <div key={r.source} className="flex items-center justify-between px-4 py-2.5">
                      <span className="font-semibold capitalize">{r.source}</span>
                      <span className="tabular">
                        {formatCompact(r.clean_uv)} UV ·{' '}
                        <span className="font-semibold text-[var(--spec-human)]">{r.conversion_rate}% conv</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: RUNTIME HEALTH */}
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

        {/* TAB 7: INTEGRATE, TEST & AI */}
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
