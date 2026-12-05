'use client';

import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Download, ExternalLink, GitCommitHorizontal, RefreshCw, Search, Share2 } from 'lucide-react';
import { AppShell, type SiteQuickAction, type SiteSubNavItem } from '@/components/AppShell';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { SessionTimelineDrawer } from '@/components/SessionTimelineDrawer';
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
  ReleasePin,
  SiteConfig,
  SiteOverviewResponse,
  SitePageRow,
  TimeseriesBucket,
  UserProfile,
} from '@/lib/types';

function TabLoadingSkeleton() {
  return (
    <div className="panel animate-pulse space-y-4 p-6" aria-busy="true">
      <div className="h-5 w-56 rounded bg-[var(--bg-inset)]" />
      <div className="grid gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-20 rounded bg-[var(--bg-inset)]" />
        ))}
      </div>
      <div className="h-52 rounded bg-[var(--bg-inset)]" />
    </div>
  );
}

const LiveWorldPulseMap = dynamic(
  () => import('@/components/LiveWorldPulseMap').then((m) => m.LiveWorldPulseMap),
  { ssr: false, loading: () => <div className="panel h-64 animate-pulse bg-[var(--bg-surface)]" /> }
);
const ReleasePinModal = dynamic(
  () => import('@/components/site/ReleasePinModal').then((m) => m.ReleasePinModal),
  { ssr: false, loading: () => null }
);
const SocialProofCardModal = dynamic(
  () => import('@/components/SocialProofCardModal').then((m) => m.SocialProofCardModal),
  { ssr: false, loading: () => null }
);

const SiteAiVisibilityTab = dynamic(
  () => import('@/components/site/SiteAiVisibilityTab').then((m) => m.SiteAiVisibilityTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteKeywordsTab = dynamic(
  () => import('@/components/site/SiteKeywordsTab').then((m) => m.SiteKeywordsTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteGeoAuditTab = dynamic(
  () => import('@/components/site/SiteGeoAuditTab').then((m) => m.SiteGeoAuditTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteCopilotTab = dynamic(
  () => import('@/components/site/SiteCopilotTab').then((m) => m.SiteCopilotTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteIvtTab = dynamic(
  () => import('@/components/site/SiteIvtTab').then((m) => m.SiteIvtTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteFunnelsTab = dynamic(
  () => import('@/components/site/SiteFunnelsTab').then((m) => m.SiteFunnelsTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteErrorsTab = dynamic(
  () => import('@/components/site/SiteErrorsTab').then((m) => m.SiteErrorsTab),
  { loading: () => <TabLoadingSkeleton /> }
);
const LiveTrafficMonitor = dynamic(
  () => import('@/components/LiveTrafficMonitor').then((m) => m.LiveTrafficMonitor),
  { loading: () => <TabLoadingSkeleton /> }
);
const SiteIntegrateTab = dynamic(
  () => import('@/components/site/SiteIntegrateTab').then((m) => m.SiteIntegrateTab),
  { loading: () => <TabLoadingSkeleton /> }
);

type TabKey =
  | 'overview'
  | 'live'
  | 'funnels'
  | 'ai_visibility'
  | 'keywords'
  | 'geo_audit'
  | 'copilot'
  | 'ivt'
  | 'health'
  | 'integrate';

const ALL_TABS: TabKey[] = [
  'overview',
  'live',
  'funnels',
  'ai_visibility',
  'keywords',
  'geo_audit',
  'copilot',
  'ivt',
  'health',
  'integrate',
];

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
  const { tr } = useI18n();
  const vsPrev = tr('vs prev', '较上周期');
  if (value == null || Math.abs(value) < 0.05) {
    return <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">— {vsPrev}</span>;
  }
  const positive = value > 0;
  return (
    <span
      className={`tabular font-mono text-[10.5px] font-semibold ${
        positive ? 'text-[var(--spec-human)]' : 'text-[var(--spec-bot)]'
      }`}
    >
      {positive ? `+${value.toFixed(1)}` : value.toFixed(1)}
      {unit} {vsPrev}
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
  const [releases, setReleases] = useState<ReleasePin[]>([]);
  const [geo, setGeo] = useState<GeoCountryRow[]>([]);
  const [pages, setPages] = useState<SitePageRow[]>([]);
  const [breakdown, setBreakdown] = useState<BreakdownRow[]>([]);
  const [techRows, setTechRows] = useState<BreakdownRow[]>([]);
  const [quality, setQuality] = useState<QualityResponse | null>(null);
  const [sim, setSim] = useState<AdGuardSimulation | null>(null);
  const [crawlers, setCrawlers] = useState<CrawlersResponse | null>(null);
  const [errors, setErrors] = useState<ErrorsResponse | null>(null);
  const [copilotOpenCount, setCopilotOpenCount] = useState<number>(0);

  const [loadWarning, setLoadWarning] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [proofOpen, setProofOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [drawerSession, setDrawerSession] = useState<string | null>(null);

  useEffect(() => {
    try {
      const qTab = new URLSearchParams(window.location.search).get('tab');
      if (qTab === 'dimensions') {
        setTab('overview');
      } else if (qTab === 'geo') {
        setTab('geo_audit');
      } else if (qTab && ALL_TABS.includes(qTab as TabKey)) {
        setTab(qTab as TabKey);
      }
    } catch {}
  }, []);

  const selectTab = useCallback((next: TabKey) => {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    } catch {}
  }, []);

  // Effect A: Site identity & user metadata — NEVER re-runs on period or tab switches
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
      apiFetch<{ site: SiteConfig }>(`/v1/sites/${siteId}`),
      apiFetch<{ summary?: { open?: number } }>(`/v1/sites/${siteId}/copilot/tasks?status=open`),
    ]).then(([meRes, sitesRes, siteRes, copRes]) => {
      if (!active) return;
      for (const r of [meRes, sitesRes, siteRes]) {
        if (r.status === 'rejected' && r.reason instanceof Error && r.reason.message === 'UNAUTHORIZED') {
          router.replace('/login');
          return;
        }
      }
      if (meRes.status === 'fulfilled') setUser(meRes.value.user);
      if (sitesRes.status === 'fulfilled') setSites(sitesRes.value.sites);
      if (siteRes.status === 'fulfilled') {
        setSite(siteRes.value.site);
      } else {
        setLoadWarning(
          siteRes.reason instanceof Error
            ? siteRes.reason.message
            : tr('Failed to load site metadata.', '无法加载站点配置。')
        );
      }
      if (copRes.status === 'fulfilled') {
        setCopilotOpenCount(Number(copRes.value?.summary?.open || 0));
      }
    });
    return () => {
      active = false;
    };
  }, [siteId, router, tr]);

  // Effect B: Overview KPIs always refresh on [siteId, period, refreshTick];
  // tab-specific heavy telemetry ONLY fetches for the currently active tab!
  useEffect(() => {
    let active = true;
    setLoadWarning('');

    type SettledTask = { label: string; p: Promise<void> };
    const tasks: SettledTask[] = [
      {
        label: 'overview',
        p: apiFetch<SiteOverviewResponse>(`/v1/sites/${siteId}/overview?period=${period}`).then((ovRes) => {
          if (active) setOverview(ovRes);
        }),
      },
    ];

    if (tab === 'overview') {
      tasks.push(
        {
          label: 'timeseries',
          p: apiFetch<{ buckets: TimeseriesBucket[]; releases: ReleasePin[] }>(
            `/v1/sites/${siteId}/timeseries?period=${period}`
          ).then((tsRes) => {
            if (!active) return;
            setTimeseries(tsRes.buckets || []);
            setReleases(tsRes.releases || []);
          }),
        },
        {
          label: 'geo',
          p: apiFetch<{ countries: GeoCountryRow[] }>(`/v1/sites/${siteId}/geo?period=${period}`).then((geoRes) => {
            if (active) setGeo(geoRes.countries || []);
          }),
        },
        {
          label: 'pages',
          p: apiFetch<{ pages: SitePageRow[] }>(`/v1/sites/${siteId}/pages?period=${period}&limit=40`).then((pgRes) => {
            if (active) setPages(pgRes.pages || []);
          }),
        }
      );
    } else if (tab === 'ivt') {
      tasks.push(
        {
          label: 'quality',
          p: apiFetch<QualityResponse>(`/v1/sites/${siteId}/quality?period=${period}`).then((qRes) => {
            if (active) setQuality(qRes);
          }),
        },
        {
          label: 'adguard_sim',
          p: apiFetch<AdGuardSimulation>(`/v1/sites/${siteId}/adguard/simulate?period=${period}`).then((simRes) => {
            if (active) setSim(simRes);
          }),
        }
      );
    } else if (tab === 'ai_visibility') {
      tasks.push({
        label: 'crawlers',
        p: apiFetch<CrawlersResponse>(`/v1/sites/${siteId}/crawlers?period=${period}`).then((crRes) => {
          if (active) setCrawlers(crRes);
        }),
      });
    } else if (tab === 'health') {
      tasks.push({
        label: 'errors',
        p: apiFetch<ErrorsResponse>(`/v1/sites/${siteId}/errors?period=${period}`).then((errRes) => {
          if (active) setErrors(errRes);
        }),
      });
    }

    Promise.allSettled(tasks.map((t) => t.p)).then((results) => {
      if (!active) return;
      const failedLabels: string[] = [];
      for (let i = 0; i < results.length; i++) {
        const res = results[i];
        if (res.status === 'rejected') {
          if (res.reason instanceof Error && res.reason.message === 'UNAUTHORIZED') {
            router.replace('/login');
            return;
          }
          failedLabels.push(tasks[i].label);
        }
      }
      if (failedLabels.length > 0) {
        setLoadWarning(
          tr(
            `Partial telemetry request error (${failedLabels.join(', ')}).`,
            `部分模块数据加载异常（${failedLabels.join(', ')}），其余面板仍正常显示。`
          )
        );
      }
    });

    return () => {
      active = false;
    };
  }, [siteId, period, tab, refreshTick, router, tr]);

  useEffect(() => {
    if (tab !== 'overview') return;
    let active = true;
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${dim}&limit=15`)
      .then((res) => {
        if (active) setBreakdown(res.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [siteId, period, dim, tab]);

  useEffect(() => {
    if (tab !== 'overview') return;
    let active = true;
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${techDim}&limit=8`)
      .then((res) => {
        if (active) setTechRows(res.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [siteId, period, techDim, tab]);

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
    setOverview((prev) => {
      if (!prev || !errors) return prev;
      const target = errors.errors.find((e) => e.id === errorId);
      if (!target) return prev;
      let delta = 0;
      if (target.status === 'open' && status !== 'open') delta = -1;
      if (target.status !== 'open' && status === 'open') delta = 1;
      return delta !== 0 ? { ...prev, open_js_errors: Math.max(0, prev.open_js_errors + delta) } : prev;
    });
  };

  const handleReleaseCreated = (rel: ReleasePin) => {
    setReleases((prev) => [rel, ...prev]);
    setErrors((prev) => (prev ? { ...prev, releases: [rel, ...(prev.releases || [])] } : prev));
  };

  const siteSubNav: SiteSubNavItem[] = useMemo(
    () => [
      { key: 'overview', group: 'analytics', groupLabel: 'Analytics', label: tr('Overview', '核心总览'), active: tab === 'overview', onClick: () => selectTab('overview') },
      { key: 'live', group: 'analytics', groupLabel: 'Analytics', label: tr('Live Stream', '30m 实时流'), active: tab === 'live', onClick: () => selectTab('live') },
      { key: 'funnels', group: 'analytics', groupLabel: 'Analytics', label: tr('Funnels & Revenue', '漏斗与营收归因'), active: tab === 'funnels', onClick: () => selectTab('funnels') },
      { key: 'ai_visibility', group: 'geo', groupLabel: 'Search & GEO', label: tr('AI Visibility & Crawlers', 'AI 引用与爬虫'), active: tab === 'ai_visibility', onClick: () => selectTab('ai_visibility') },
      { key: 'keywords', group: 'geo', groupLabel: 'Search & GEO', label: tr('Keywords & GSC', '关键词与 GSC'), active: tab === 'keywords', onClick: () => selectTab('keywords') },
      { key: 'geo_audit', group: 'geo', groupLabel: 'Search & GEO', label: tr('GEO & Sitemap Audit', 'GEO 与全站体检'), active: tab === 'geo_audit', onClick: () => selectTab('geo_audit') },
      {
        key: 'copilot',
        group: 'geo',
        groupLabel: 'Search & GEO',
        label: tr('Growth Copilot', '增长副驾'),
        active: tab === 'copilot',
        onClick: () => selectTab('copilot'),
        badge: copilotOpenCount > 0 ? copilotOpenCount : undefined,
      },
      { key: 'ivt', group: 'ops', groupLabel: 'Defense & Ops', label: tr('AdGuard & IVT', '广告防作弊'), active: tab === 'ivt', onClick: () => selectTab('ivt') },
      {
        key: 'health',
        group: 'ops',
        groupLabel: 'Defense & Ops',
        label: tr('Errors & Vitals', '报错与性能'),
        active: tab === 'health',
        onClick: () => selectTab('health'),
        badge: overview?.open_js_errors ? overview.open_js_errors : undefined,
      },
      { key: 'integrate', group: 'ops', groupLabel: 'Defense & Ops', label: tr('Site Settings & Install', '站点配置与接码'), active: tab === 'integrate', onClick: () => selectTab('integrate') },
    ],
    [tab, copilotOpenCount, overview?.open_js_errors, selectTab, tr]
  );

  const quickActions: SiteQuickAction[] = useMemo(
    () => [
      {
        id: 'pin-release',
        label: tr('Pin Production Release Tag', '标注新发版版本 (Pin Release)'),
        hint: 'Action',
        run: () => setPinModalOpen(true),
      },
      {
        id: 'proof-card',
        label: tr('Open Optical Proof Card', '打开公开数据证明卡'),
        hint: 'Action',
        run: () => setProofOpen(true),
      },
    ],
    [tr]
  );

  const actions = (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:flex-nowrap">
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
      <button
        type="button"
        onClick={() => setPinModalOpen(true)}
        className="btn-secondary shrink-0 whitespace-nowrap text-[12px]"
      >
        <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--spec-crawler)]" />
        {tr('Pin Release', '标注发版')}
      </button>
      <button
        type="button"
        onClick={() => setProofOpen(true)}
        className="btn-secondary shrink-0 whitespace-nowrap text-[12px]"
      >
        <Share2 className="h-3.5 w-3.5" />
        {tr('Proof Card', '证书卡')}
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
      quickActions={quickActions}
      title={site?.name || siteId}
      subtitle={
        site
          ? `ID: ${site.site_id} · ${site.domains.join(' · ')} · AdGuard: ${site.adguard_mode}`
          : tr('Loading telemetry...', '加载监控中...')
      }
      actions={actions}
    >
      <div className="space-y-6">
        {loadWarning && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-[var(--spec-suspect-soft)] px-4 py-2.5 text-[12.5px] text-[var(--spec-suspect)]">
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {loadWarning}
            </span>
            <button
              type="button"
              onClick={() => setRefreshTick((n) => n + 1)}
              className="btn-secondary shrink-0 text-[12px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {tr('Retry', '重试')}
            </button>
          </div>
        )}

        {/* VIEW 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            {/* Compact 6-KPI Hairline Strip — Semantically separated (Revenue/RPV & JS Errors split) */}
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
                <div className="mt-0.5">
                  <DeltaBadge value={overview?.delta_conversion_pts} unit="pt" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Net Revenue & RPV', '净营收与 RPV')}</div>
                <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
                  ${(overview?.verified_revenue_usd ?? overview?.revenue_usd ?? 0).toFixed(0)}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {(overview?.payments_count ?? 0) > 0 ? (
                    <span className="text-[var(--spec-crawler)]">
                      ${(overview?.rpv_usd ?? 0).toFixed(2)}/v · {overview?.payments_count} tx
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => selectTab('funnels')}
                      className="font-semibold text-[var(--spec-crawler)] hover:underline"
                    >
                      {tr('Connect Creem/Stripe ->', '接入 Creem/Stripe ->')}
                    </button>
                  )}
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
                  {(overview?.open_js_errors ?? 0) > 0 ? (
                    <button
                      type="button"
                      onClick={() => selectTab('health')}
                      className="font-semibold text-[var(--spec-bot)] hover:underline"
                    >
                      {tr('Inspect stacktraces ->', '查看报错堆栈 ->')}
                    </button>
                  ) : (
                    <span>
                      {tr('Avg dwell', '停留')} {formatDuration(overview?.avg_duration_ms ?? 0)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Spectrum Timeseries Chart (with live Suspect curve!) */}
            <div className="panel p-4 sm:p-5">
              <DualTrackPrismChart buckets={timeseries} releases={releases} height={215} />
            </div>

            {/* Plausible-Style 2x2 Analytics Grid */}
            <div className="grid gap-6 lg:grid-cols-2">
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

              <LiveWorldPulseMap countries={geo} compact />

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
                    onClick={() => selectTab('ai_visibility')}
                    className="inline-flex items-center gap-1.5 font-semibold text-[var(--spec-human)] hover:underline"
                  >
                    {tr('Open AI Visibility & Crawler Radar', '查看 AI 回答引用与边缘爬虫')}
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

        {tab === 'live' && <LiveTrafficMonitor siteId={siteId} onSelectSession={setDrawerSession} />}
        {tab === 'funnels' && <SiteFunnelsTab siteId={siteId} period={period} />}
        {tab === 'ai_visibility' && site && <SiteAiVisibilityTab site={site} period={period} crawlers={crawlers} />}
        {tab === 'keywords' && site && <SiteKeywordsTab site={site} period={period} />}
        {tab === 'geo_audit' && site && <SiteGeoAuditTab site={site} />}
        {tab === 'copilot' && site && <SiteCopilotTab site={site} onTasksChanged={setCopilotOpenCount} />}
        {tab === 'ivt' && site && (
          <SiteIvtTab
            site={site}
            overview={overview}
            quality={quality}
            sim={sim}
            onModeSaved={(mode) => setSite((prev) => (prev ? { ...prev, adguard_mode: mode } : prev))}
            onSelectSession={setDrawerSession}
          />
        )}
        {tab === 'health' && (
          <SiteErrorsTab
            siteId={siteId}
            period={period}
            errors={errors}
            onPatchErrorStatus={patchErrorStatus}
            onOpenPinRelease={() => setPinModalOpen(true)}
          />
        )}
        {tab === 'integrate' && site && (
          <SiteIntegrateTab
            site={site}
            onSiteUpdated={(updated) => {
              setSite(updated);
              setSites((prev) => prev.map((s) => (s.site_id === updated.site_id ? updated : s)));
            }}
          />
        )}
      </div>

      <SessionTimelineDrawer
        siteId={siteId}
        sessionId={drawerSession}
        onClose={() => setDrawerSession(null)}
      />

      <ReleasePinModal
        open={pinModalOpen}
        siteId={siteId}
        onClose={() => setPinModalOpen(false)}
        onCreated={handleReleaseCreated}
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
