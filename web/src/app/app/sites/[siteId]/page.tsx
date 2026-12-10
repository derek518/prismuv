'use client';

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitCommitHorizontal,
  MoreHorizontal,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { AppShell, type SiteQuickAction, type SiteSubNavItem } from '@/components/AppShell';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { SessionTimelineDrawer } from '@/components/SessionTimelineDrawer';
import { ReadyCopyPackCard } from '@/components/site/ReadyCopyPackCard';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, csvExportUrl, formatCompact, formatDuration } from '@/lib/api';
import { buildTaskReadyCopyPack, formatBrandSource, localizeTask, renderInlineCode } from '@/lib/localize-ui';
import type {
  AdGuardSimulation,
  BreakdownRow,
  CopilotTasksResponse,
  CrawlersResponse,
  ErrorsResponse,
  GeoCountryRow,
  GrowthRefreshResponse,
  GrowthTaskRow,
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
const SearchGuidedCoach = dynamic(
  () => import('@/components/site/SearchGuidedCoach').then((m) => m.SearchGuidedCoach),
  { loading: () => null }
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

type PrimaryTabKey = 'overview' | 'actions' | 'search' | 'revenue' | 'ops';
type SearchSubTab = 'keywords' | 'ai' | 'geo';
type OpsSubTab = 'ivt' | 'health' | 'integrate';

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
  if (value == null) {
    return <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">—</span>;
  }
  if (Math.abs(value) < 0.05) {
    return <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">{tr('Flat vs prev', '较上期持平')}</span>;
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
  const { lang, tr } = useI18n();

  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [tab, setTab] = useState<PrimaryTabKey>('overview');
  const [searchSub, setSearchSub] = useState<SearchSubTab>('keywords');
  const [opsSub, setOpsSub] = useState<OpsSubTab>('ivt');
  const [liveOpen, setLiveOpen] = useState(false);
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
  const [topTasks, setTopTasks] = useState<GrowthTaskRow[]>([]);
  const [refreshingGrowth, setRefreshingGrowth] = useState(false);
  const [copiedPromptId, setCopiedPromptId] = useState('');

  const [loadWarning, setLoadWarning] = useState('');
  const [overviewError, setOverviewError] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [proofOpen, setProofOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [drawerSession, setDrawerSession] = useState<string | null>(null);
  const [selectedDrawerTask, setSelectedDrawerTask] = useState<GrowthTaskRow | null>(null);
  const [markingDrawerTask, setMarkingDrawerTask] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const [searchFocusPath, setSearchFocusPath] = useState('');
  const [searchFocusBucket, setSearchFocusBucket] = useState<'opportunities' | 'low_fit' | 'all' | ''>('');
  const [searchFocusNonce, setSearchFocusNonce] = useState(0);
  const [coachRefreshKey, setCoachRefreshKey] = useState(0);
  const headerMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!headerMoreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (headerMoreRef.current && !headerMoreRef.current.contains(e.target as Node)) {
        setHeaderMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [headerMoreOpen]);

  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const qTab = qs.get('tab');
      if (qTab === 'live') {
        setTab('overview');
        setLiveOpen(true);
      } else if (qTab === 'actions' || qTab === 'copilot') {
        setTab('actions');
        setLiveOpen(false);
      } else if (qTab === 'search' || qTab === 'keywords') {
        setTab('search');
        setSearchSub('keywords');
        setLiveOpen(false);
      } else if (qTab === 'ai_visibility') {
        setTab('search');
        setSearchSub('ai');
        setLiveOpen(false);
      } else if (qTab === 'geo_audit') {
        setTab('search');
        setSearchSub('geo');
        setLiveOpen(false);
      } else if (qTab === 'geo') {
        setTab('search');
        setSearchSub(qs.get('gsc') || qs.get('gsc_error') ? 'keywords' : 'geo');
        setLiveOpen(false);
      } else if (qTab === 'revenue' || qTab === 'funnels') {
        setTab('revenue');
        setLiveOpen(false);
      } else if (qTab === 'ops' || qTab === 'ivt') {
        setTab('ops');
        setOpsSub('ivt');
        setLiveOpen(false);
      } else if (qTab === 'health') {
        setTab('ops');
        setOpsSub('health');
        setLiveOpen(false);
      } else if (qTab === 'integrate') {
        setTab('ops');
        setOpsSub('integrate');
        setLiveOpen(false);
      } else if (qTab === 'overview' || qTab === 'dimensions') {
        setTab('overview');
        setLiveOpen(false);
      }
    } catch {}
  }, []);

  const syncUrlTab = useCallback((nextQueryTab: string) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', nextQueryTab);
      window.history.replaceState(null, '', url.toString());
    } catch {}
  }, []);

  const selectPrimaryTab = useCallback(
    (next: PrimaryTabKey, sub?: SearchSubTab | OpsSubTab) => {
      setLiveOpen(false);
      setTab(next);
      if (next === 'search') {
        const targetSub: SearchSubTab = sub === 'ai' || sub === 'geo' || sub === 'keywords' ? sub : searchSub;
        if (sub) setSearchSub(targetSub);
        syncUrlTab(targetSub === 'keywords' ? 'keywords' : targetSub === 'ai' ? 'ai_visibility' : 'geo_audit');
      } else if (next === 'ops') {
        const targetSub: OpsSubTab = sub === 'ivt' || sub === 'health' || sub === 'integrate' ? sub : opsSub;
        if (sub) setOpsSub(targetSub);
        syncUrlTab(targetSub);
      } else {
        syncUrlTab(next);
      }
    },
    [opsSub, searchSub, syncUrlTab]
  );

  // Effect A: Site identity & user metadata — NEVER re-runs on period or tab switches
  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
      apiFetch<{ site: SiteConfig }>(`/v1/sites/${siteId}`),
      apiFetch<CopilotTasksResponse>(`/v1/sites/${siteId}/copilot/tasks?status=open`),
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
        setTopTasks((copRes.value?.tasks || []).slice(0, 3));
      }
    });
    return () => {
      active = false;
    };
  }, [siteId, router, tr]);

  // Effect B: Overview KPIs always refresh on [siteId, period, refreshTick];
  // tab-specific heavy telemetry ONLY fetches for the currently active view!
  useEffect(() => {
    let active = true;
    setLoadWarning('');
    setOverviewError(false);

    type SettledTask = { label: string; p: Promise<void> };
    const tasks: SettledTask[] = [
      {
        label: 'overview',
        p: apiFetch<SiteOverviewResponse>(`/v1/sites/${siteId}/overview?period=${period}`).then((ovRes) => {
          if (active) {
            setOverview(ovRes);
            setOverviewError(false);
          }
        }),
      },
    ];

    if (tab === 'overview' && !liveOpen) {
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
    } else if (tab === 'search' && searchSub === 'ai') {
      tasks.push({
        label: 'crawlers',
        p: apiFetch<CrawlersResponse>(`/v1/sites/${siteId}/crawlers?period=${period}`).then((crRes) => {
          if (active) setCrawlers(crRes);
        }),
      });
    } else if (tab === 'ops' && opsSub === 'ivt') {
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
    } else if (tab === 'ops' && opsSub === 'health') {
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
          if (tasks[i].label === 'overview') {
            setOverviewError(true);
            setOverview(null);
          }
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
  }, [siteId, period, tab, searchSub, opsSub, liveOpen, refreshTick, router, tr]);

  useEffect(() => {
    if (tab !== 'overview' || liveOpen) return;
    let active = true;
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${dim}&limit=15`)
      .then((res) => {
        if (active) setBreakdown(res.items || []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : tr('Failed to load breakdown', '来源维度数据加载失败');
        setLoadWarning((prev) => prev || tr(`Breakdown request failed (${msg}).`, `维度明细加载异常（${msg}）。`));
      });
    return () => {
      active = false;
    };
  }, [siteId, period, dim, tab, liveOpen, refreshTick, tr]);

  useEffect(() => {
    if (tab !== 'overview' || liveOpen) return;
    let active = true;
    apiFetch<{ items: BreakdownRow[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=${techDim}&limit=8`)
      .then((res) => {
        if (active) setTechRows(res.items || []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : tr('Failed to load device metrics', '设备分布加载失败');
        setLoadWarning((prev) => prev || tr(`Device breakdown failed (${msg}).`, `终端维度加载异常（${msg}）。`));
      });
    return () => {
      active = false;
    };
  }, [siteId, period, techDim, tab, liveOpen, refreshTick, tr]);

  const handleOneClickGrowthRefresh = async () => {
    setRefreshingGrowth(true);
    try {
      const res = await apiFetch<GrowthRefreshResponse>(`/v1/sites/${siteId}/growth/refresh`, {
        method: 'POST',
        body: JSON.stringify({ include_install_check: true }),
      });
      const openTasks = (res.tasks || []).filter((t) => t.status === 'open');
      setCopilotOpenCount(Number(res.summary?.open ?? openTasks.length));
      setTopTasks(openTasks.slice(0, 3));
      setRefreshTick((n) => n + 1);
    } catch (err: unknown) {
      setLoadWarning(err instanceof Error ? err.message : tr('Refresh failed', '刷新诊断失败'));
    } finally {
      setRefreshingGrowth(false);
    }
  };

  const syncTasksFromChild = useCallback((openCount: number, latestTasks?: GrowthTaskRow[]) => {
    setCopilotOpenCount(openCount);
    if (latestTasks) {
      setTopTasks(latestTasks.filter((t) => t.status === 'open').slice(0, 3));
    }
  }, []);

  const handleMarkDrawerTaskApplied = async (task: GrowthTaskRow) => {
    setMarkingDrawerTask(true);
    try {
      await apiFetch(`/v1/sites/${siteId}/copilot/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'applied' }),
      });
      setSelectedDrawerTask(null);
      setRefreshTick((n) => n + 1);
    } catch (err: unknown) {
      setLoadWarning(err instanceof Error ? err.message : tr('Failed to update task', '更新状态失败'));
    } finally {
      setMarkingDrawerTask(false);
    }
  };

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
      { key: 'overview', label: tr('Overview', '今日概览'), active: tab === 'overview', onClick: () => selectPrimaryTab('overview') },
      {
        key: 'actions',
        label: tr('Growth Plan', '本周增长行动'),
        active: tab === 'actions',
        onClick: () => selectPrimaryTab('actions'),
        badge: copilotOpenCount > 0 ? copilotOpenCount : undefined,
      },
      { key: 'search', label: tr('Search & AI', '搜索与 AI 曝光'), active: tab === 'search', onClick: () => selectPrimaryTab('search') },
      { key: 'revenue', label: tr('Funnels & Revenue', '漏斗与营收'), active: tab === 'revenue', onClick: () => selectPrimaryTab('revenue') },
      {
        key: 'ops',
        label: tr('Defense & Setup', '防护与配置'),
        active: tab === 'ops',
        onClick: () => selectPrimaryTab('ops'),
        badge: overview?.open_js_errors ? overview.open_js_errors : undefined,
      },
    ],
    [tab, copilotOpenCount, overview?.open_js_errors, selectPrimaryTab, tr]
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
      {
        id: 'live-stream',
        label: tr('Toggle 30m Live Pulse', '查看 30 分钟实时流'),
        hint: 'View',
        run: () => setLiveOpen((v) => !v),
      },
    ],
    [tr]
  );

  const showPeriodSelector =
    !liveOpen &&
    (tab === 'overview' ||
      tab === 'revenue' ||
      (tab === 'ops' && (opsSub === 'ivt' || opsSub === 'health')) ||
      (tab === 'search' && searchSub === 'ai'));

  const actions = (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 lg:flex-nowrap">
      {liveOpen && (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--spec-human)]/35 bg-[var(--spec-human-soft)] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-[var(--spec-human)]">
          <span className="h-2 w-2 rounded-full bg-[var(--spec-human)]" />
          {tr('Live · Last 30m', '实时 · 近 30 分钟')}
        </span>
      )}
      {showPeriodSelector && (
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
      )}
      <button
        type="button"
        onClick={() => {
          setLiveOpen((v) => !v);
          if (!liveOpen) syncUrlTab('live');
          else syncUrlTab(tab);
        }}
        className={`btn-secondary shrink-0 whitespace-nowrap text-[12px] ${
          liveOpen ? 'border-[var(--spec-human)] text-[var(--spec-human)]' : ''
        }`}
      >
        <Activity className="h-3.5 w-3.5 text-[var(--spec-human)]" />
        {tr('Live', '实时流')}
      </button>
      <div className="relative" ref={headerMoreRef}>
        <button
          type="button"
          aria-expanded={headerMoreOpen}
          aria-label={tr('More site actions', '更多操作')}
          onClick={() => setHeaderMoreOpen((v) => !v)}
          className="btn-secondary shrink-0 whitespace-nowrap px-2.5 text-[12px]"
        >
          <MoreHorizontal className="h-4 w-4" />
          <span>{tr('More', '更多')}</span>
        </button>
        {headerMoreOpen && (
          <div className="absolute right-0 z-40 mt-2 w-52 space-y-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setHeaderMoreOpen(false);
                setPinModalOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
            >
              <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--spec-crawler)]" />
              {tr('Pin Release Tag', '标注新发版')}
            </button>
            <button
              type="button"
              onClick={() => {
                setHeaderMoreOpen(false);
                setProofOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
            >
              <Share2 className="h-3.5 w-3.5 text-[var(--spec-human)]" />
              {tr('Optical Proof Card', '战报证书卡')}
            </button>
            {site?.public_share_enabled && site.public_share_slug && (
              <Link
                href={`/live/${site.public_share_slug}`}
                onClick={() => setHeaderMoreOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                {tr('Public Live Board', '打开公开数据页')}
              </Link>
            )}
          </div>
        )}
      </div>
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

        {/* LIVE STREAM DRAWER VIEW */}
        {liveOpen && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => selectPrimaryTab(tab)}
                className="btn-secondary text-[12px]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {tr('Back to Observatory', '返回主视图')}
              </button>
            </div>
            <LiveTrafficMonitor siteId={siteId} onSelectSession={setDrawerSession} />
          </div>
        )}

        {/* VIEW 1: OVERVIEW */}
        {!liveOpen && tab === 'overview' && (
          <div className="space-y-6">
            {/* Compact 6-KPI Hairline Strip */}
            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Verified Human UV', '真实人类 UV')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
                  {overview && !overviewError ? (
                    <AnimatedNumber value={overview.clean_uv} />
                  ) : (
                    <span className="text-[var(--ink-muted)]">—</span>
                  )}
                </div>
                <div className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {overviewError ? (
                    <span>{tr('Unavailable', '暂无数据')}</span>
                  ) : !overview ? (
                    <span>—</span>
                  ) : (overview.delta_clean_uv_pct ?? 0) !== 0 ? (
                    <DeltaBadge value={overview.delta_clean_uv_pct} />
                  ) : dim === 'source' && breakdown.some((b) => b.key !== '(direct)') ? (
                    <span>
                      {breakdown
                        .filter((b) => b.key !== '(direct)')
                        .slice(0, 2)
                        .map((b) => `${formatBrandSource(b.key, lang).replace(/\.(com|org|net)$/i, '')} ${b.clean_uv}`)
                        .join(' · ')}
                    </span>
                  ) : (
                    <span>
                      {formatCompact(overview.sessions)} {tr('visits', '次访问')}
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Optical Purity', '流量纯净度')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold">
                  {overview && !overviewError && overview.raw_pv > 0 ? (
                    <AnimatedNumber value={overview.purity_pct} format="percent" />
                  ) : (
                    <span className="text-[var(--ink-muted)]">—</span>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {overviewError ? (
                    <span>{tr('Unavailable', '暂无数据')}</span>
                  ) : !overview ? (
                    <span>—</span>
                  ) : overview.raw_pv === 0 ? (
                    <span>{tr('No sample yet', '暂无样本')}</span>
                  ) : (overview.delta_purity_pts ?? 0) !== 0 ? (
                    <DeltaBadge value={overview.delta_purity_pts} unit="pt" />
                  ) : (
                    <span>
                      {tr('Blocked', '已拦')}{' '}
                      {formatCompact(overview.bot_pv + overview.suspect_pv)}{' '}
                      {tr('bots', '异常请求')}
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Conversion Rate', '核心转化率')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold">
                  {overview && !overviewError ? (
                    <AnimatedNumber value={overview.conversion_rate} format="percent" />
                  ) : (
                    <span className="text-[var(--ink-muted)]">—</span>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {overviewError || !overview ? (
                    <span>{overviewError ? tr('Unavailable', '暂无数据') : '—'}</span>
                  ) : (overview.goal_visitors ?? 0) > 0 || (overview.goal_conversions ?? 0) > 0 ? (
                    <span>
                      {overview.goal_visitors ?? 0} {tr('visitors', '转化访客')} · {overview.goal_conversions ?? 0}{' '}
                      {tr('events', '次触发')}
                    </span>
                  ) : (
                    <DeltaBadge value={overview.delta_conversion_pts} unit="pt" />
                  )}
                </div>
              </div>
              {overview &&
              !overviewError &&
              (overview.payments_count ?? 0) === 0 &&
              (overview.verified_revenue_usd ?? 0) === 0 &&
              overview.gsc_summary?.connected ? (
                <div className="p-3.5">
                  <div className="text-[11.5px] text-[var(--ink-muted)]">
                    {tr('Google 28d Exposure', 'Google 28天曝光')}
                  </div>
                  <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
                    <AnimatedNumber value={overview.gsc_summary.total_impressions} />
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                    <button
                      type="button"
                      onClick={() => selectPrimaryTab('search', 'keywords')}
                      className="font-semibold text-[var(--spec-crawler)] hover:underline"
                    >
                      {overview.gsc_summary.total_clicks} {tr('clicks', '点击')} ·{' '}
                      {overview.gsc_summary.top10_queries} {tr('Top-10', '首页词')} →
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5">
                  <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Net Revenue & RPV', '净营收与 RPV')}</div>
                  <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
                    {overview && !overviewError ? (
                      `$${(overview.verified_revenue_usd ?? overview.revenue_usd ?? 0).toFixed(0)}`
                    ) : (
                      <span className="text-[var(--ink-muted)]">—</span>
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                    {overviewError || !overview ? (
                      <span>{overviewError ? tr('Unavailable', '暂无数据') : '—'}</span>
                    ) : (overview.payments_count ?? 0) > 0 ? (
                      <span className="text-[var(--spec-crawler)]">
                        ${(overview.rpv_usd ?? 0).toFixed(2)}/v · {overview.payments_count ?? 0} tx
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => selectPrimaryTab('revenue')}
                        className="font-semibold text-[var(--spec-crawler)] hover:underline"
                      >
                        {tr('Connect Creem/Stripe →', '接入 Creem/Stripe →')}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('AI Edge Crawls', 'AI 边缘抓取')}</div>
                <div className="font-display mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
                  {overview && !overviewError ? (
                    <AnimatedNumber value={overview.edge_ai_crawls} />
                  ) : (
                    <span className="text-[var(--ink-muted)]">—</span>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {overviewError || !overview ? (
                    <span>{overviewError ? tr('Unavailable', '暂无数据') : '—'}</span>
                  ) : (overview.delta_ai_crawls_pct ?? 0) !== 0 ? (
                    <DeltaBadge value={overview.delta_ai_crawls_pct} />
                  ) : (
                    <span>
                      {overview.ai_ref_visits} {tr('AI visits', '次 AI 引流')}
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Open JS Errors', '未解决报错')}</div>
                <div
                  className="font-display mt-0.5 text-[1.45rem] font-bold"
                  style={{ color: overview && !overviewError && overview.open_js_errors > 0 ? 'var(--spec-bot)' : 'var(--ink-primary)' }}
                >
                  {overview && !overviewError ? (
                    <AnimatedNumber value={overview.open_js_errors} format="raw" />
                  ) : (
                    <span className="text-[var(--ink-muted)]">—</span>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {overviewError || !overview ? (
                    <span>{overviewError ? tr('Unavailable', '暂无数据') : '—'}</span>
                  ) : overview.open_js_errors > 0 ? (
                    <button
                      type="button"
                      onClick={() => selectPrimaryTab('ops', 'health')}
                      className="font-semibold text-[var(--spec-bot)] hover:underline"
                    >
                      {tr('Inspect stacktraces →', '查看报错堆栈 →')}
                    </button>
                  ) : (
                    <span>
                      {tr('Avg dwell', '平均停留')} {formatDuration(overview.avg_duration_ms)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Weekly Growth Focus — Top 3 Prioritized Actions Right Above the Fold */}
            <section className="panel overflow-hidden border border-[#10F5A0]/25 bg-[#061520]/40 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[var(--spec-human)]" />
                  <h2 className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                    {tr('Top Growth Actions This Week', '本周最值得先做的 3 件事')}
                  </h2>
                  {copilotOpenCount > 0 && (
                    <span className="rounded-full bg-[var(--spec-human-soft)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--spec-human)]">
                      {copilotOpenCount} {tr('open', '待办')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={refreshingGrowth}
                    onClick={handleOneClickGrowthRefresh}
                    className="btn-secondary text-[12px]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingGrowth ? 'animate-spin' : ''}`} />
                    {refreshingGrowth ? tr('Refreshing...', '体检生成中...') : tr('Refresh Plan (Free)', '一键体检刷新（免费）')}
                  </button>
                  <button
                    type="button"
                    onClick={() => selectPrimaryTab('actions')}
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[12px] font-semibold text-[var(--spec-human)] hover:underline"
                  >
                    {tr('Open Growth Plan', '查看全部行动')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {topTasks.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3 text-[13px] text-[var(--ink-secondary)]">
                  <span>
                    {tr(
                      'Run a free scan to surface Google strike-zone keywords, low-fit landing pages, and AI crawler gaps.',
                      '点击右上角「一键体检刷新（免费）」，系统将自动分析 Google 机会词、页面匹配低分项与 AI 爬虫缺口，直接生成照着改就涨流量的待办。'
                    )}
                  </span>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {topTasks.map((t) => {
                    const loc = localizeTask(t, lang);
                    return (
                    <div
                      key={t.id}
                      className="flex min-w-0 flex-col justify-between gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="rounded bg-[var(--spec-human-soft)] px-1.5 py-0.5 font-mono font-bold text-[var(--spec-human)]">
                            {t.priority}
                          </span>
                          <span className="truncate font-mono text-[var(--ink-muted)]">{t.target_path}</span>
                        </div>
                        <div className="line-clamp-2 text-[13px] font-semibold text-[var(--ink-primary)]">{loc.title}</div>
                        {loc.expectedImpact && (
                          <div className="truncate text-[11.5px] text-[var(--spec-crawler)]">{loc.expectedImpact}</div>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedDrawerTask(t)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--spec-human)]/40 bg-[var(--spec-human-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--spec-human)] hover:bg-[var(--spec-human-soft)]/80"
                        >
                          {tr('How to fix & copy', '看改法与文案')}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        {t.ai_prompt ? (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(t.ai_prompt);
                              setCopiedPromptId(t.id);
                              setTimeout(() => setCopiedPromptId(''), 1600);
                            }}
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          >
                            {copiedPromptId === t.id ? (
                              <Check className="h-3 w-3 text-[var(--spec-human)]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedPromptId === t.id ? tr('Copied ✓', '已复制 ✓') : tr('AI Fix', 'AI 修')}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Spectrum Timeseries Chart (with live Suspect curve!) */}
            <div className="panel p-4 sm:p-5">
              <DualTrackPrismChart buckets={timeseries} releases={releases} height={215} />
            </div>

            {/* Plausible-Style 2x2 Analytics Grid */}
            <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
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
                    pages.length > 0 && pageFilter.trim() ? (
                      <div className="space-y-2 p-8 text-center text-[13px] text-[var(--ink-muted)]">
                        <div>
                          {tr(
                            `No pages match filter "${pageFilter.trim()}".`,
                            `当前过滤条件「${pageFilter.trim()}」没有匹配的页面。`
                          )}
                        </div>
                        <button type="button" onClick={() => setPageFilter('')} className="btn-secondary text-[12px]">
                          {tr('Clear Filter', '清除筛选')}
                        </button>
                      </div>
                    ) : (
                      <div className="p-8 text-center text-[13px] text-[var(--ink-muted)]">
                        {tr('No verified page visits in this window yet.', '当前时间窗口暂无页面访问数据。')}
                      </div>
                    )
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
                  <a href={csvExportUrl(siteId, 'sources', period, dim)} className="btn-secondary shrink-0 text-[12px]">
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
                                {dim === 'source' ? formatBrandSource(row.key, lang) : row.key}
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
                {overview?.gsc_summary?.connected && (
                  <div className="border-t border-[var(--border-hairline)] px-5 py-3.5">
                    <div className="mb-2 flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-[var(--ink-primary)]">
                        {tr('Google Search 28d Snapshot', 'Google Search 近 28 天大盘')}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {overview.gsc_summary.query_count} {tr('queries', '个词')}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/60 p-2.5 text-center">
                      <div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">{tr('Impressions', '总展示')}</div>
                        <div className="tabular font-mono text-[14px] font-bold text-[var(--spec-crawler)]">
                          {formatCompact(overview.gsc_summary.total_impressions)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">{tr('Clicks / CTR', '点击 / CTR')}</div>
                        <div className="tabular font-mono text-[14px] font-bold text-[var(--spec-human)]">
                          {overview.gsc_summary.total_clicks} · {overview.gsc_summary.avg_ctr_pct}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">{tr('Top 10 / P2-3', '首页 / 2-3页')}</div>
                        <div className="tabular font-mono text-[14px] font-bold text-[var(--ink-primary)]">
                          {overview.gsc_summary.top10_queries} / {overview.gsc_summary.page2_3_queries}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] px-5 py-3 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => selectPrimaryTab('search', 'keywords')}
                    className="inline-flex items-center gap-1.5 font-semibold text-[var(--spec-human)] hover:underline"
                  >
                    {tr('Explore Google Search & AI Opportunities', '查看 Google 机会词与 AI 曝光')}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectPrimaryTab('ops', 'ivt')}
                    className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  >
                    {tr('Inspect AdGuard Rules →', '查看反爬拦截 →')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: GROWTH PLAN */}
        {!liveOpen && tab === 'actions' && site && (
          <SiteCopilotTab
            site={site}
            onTasksChanged={syncTasksFromChild}
          />
        )}

        {/* VIEW 3: SEARCH & AI EXPOSURE */}
        {!liveOpen && tab === 'search' && site && (
          <div className="space-y-5">
            <SearchGuidedCoach
              siteId={site.site_id}
              activeSubTab={searchSub}
              refreshKey={coachRefreshKey}
              onSelectSubTab={(sub, opts) => {
                selectPrimaryTab('search', sub);
                setSearchFocusPath(opts?.focusPath || '');
                setSearchFocusBucket(opts?.focusBucket || '');
                setSearchFocusNonce((n) => n + 1);
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 text-[12.5px]">
                {(
                  [
                    ['keywords', tr('Google Search & Opportunities', 'Google 曝光与机会词')],
                    ['ai', tr('AI Citations & Crawlers', 'AI 回答引用与爬虫')],
                    ['geo', tr('Site-Wide GEO Audit', '全站 GEO 体检')],
                  ] as [SearchSubTab, string][]
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => selectPrimaryTab('search', k)}
                    className={`min-h-[34px] rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                      searchSub === k
                        ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => selectPrimaryTab('actions')}
                className="btn-secondary text-[12px]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--spec-human)]" />
                {tr(`View Growth Plan (${copilotOpenCount})`, `查看增长行动 (${copilotOpenCount})`)}
              </button>
            </div>

            {searchSub === 'keywords' && (
              <SiteKeywordsTab
                site={site}
                period={period}
                focusPath={searchFocusPath}
                focusBucketOverride={searchFocusBucket}
                focusNonce={searchFocusNonce}
                onTasksUpdated={(openCount, tasks) => {
                  syncTasksFromChild(openCount, tasks);
                  setCoachRefreshKey((n) => n + 1);
                }}
                onCoachRefresh={() => setCoachRefreshKey((n) => n + 1)}
                onOpenActions={() => selectPrimaryTab('actions')}
              />
            )}
            {searchSub === 'ai' && (
              <SiteAiVisibilityTab
                site={site}
                period={period}
                crawlers={crawlers}
                onCoachRefresh={() => setCoachRefreshKey((n) => n + 1)}
              />
            )}
            {searchSub === 'geo' && (
              <SiteGeoAuditTab
                site={site}
                onCoachRefresh={() => setCoachRefreshKey((n) => n + 1)}
              />
            )}
          </div>
        )}

        {/* VIEW 4: FUNNELS & REVENUE */}
        {!liveOpen && tab === 'revenue' && <SiteFunnelsTab siteId={siteId} period={period} pages={pages} />}

        {/* VIEW 5: DEFENSE & SETUP */}
        {!liveOpen && tab === 'ops' && site && (
          <div className="space-y-5">
            <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 text-[12.5px]">
              {(
                [
                  ['ivt', tr('AdGuard & Bot Shield', 'AdGuard 广告防护')],
                  [
                    'health',
                    overview?.open_js_errors
                      ? tr(`Errors & Vitals (${overview.open_js_errors})`, `性能与报错 (${overview.open_js_errors})`)
                      : tr('Errors & Vitals', '性能与报错'),
                  ],
                  ['integrate', tr('Install & Site Settings', '安装代码与站点配置')],
                ] as [OpsSubTab, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => selectPrimaryTab('ops', k)}
                  className={`min-h-[34px] rounded-md px-3.5 py-1.5 font-medium transition-colors ${
                    opsSub === k
                      ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {opsSub === 'ivt' && (
              <SiteIvtTab
                site={site}
                period={period}
                overview={overview}
                quality={quality}
                sim={sim}
                onModeSaved={(mode) => setSite((prev) => (prev ? { ...prev, adguard_mode: mode } : prev))}
                onSelectSession={setDrawerSession}
              />
            )}
            {opsSub === 'health' && (
              <SiteErrorsTab
                siteId={siteId}
                period={period}
                errors={errors}
                onPatchErrorStatus={patchErrorStatus}
                onOpenPinRelease={() => setPinModalOpen(true)}
              />
            )}
            {opsSub === 'integrate' && (
              <SiteIntegrateTab
                site={site}
                onSiteUpdated={(updated) => {
                  setSite(updated);
                  setSites((prev) => prev.map((s) => (s.site_id === updated.site_id ? updated : s)));
                }}
              />
            )}
          </div>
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

      {selectedDrawerTask && site && (() => {
        const loc = localizeTask(selectedDrawerTask, lang);
        const pack = buildTaskReadyCopyPack(selectedDrawerTask, site, lang);
        return (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
            onClick={() => setSelectedDrawerTask(null)}
          >
            <div
              role="dialog"
              aria-label={loc.title}
              className="flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="rounded bg-[var(--spec-human-soft)] px-2 py-0.5 font-mono font-bold text-[var(--spec-human)]">
                      {selectedDrawerTask.priority}
                    </span>
                    <span className="truncate font-mono text-[var(--ink-muted)]">{selectedDrawerTask.target_path}</span>
                  </div>
                  <h3 className="text-[16px] font-semibold text-[var(--ink-primary)]">{loc.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDrawerTask(null)}
                  aria-label={tr('Close drawer', '关闭抽屉')}
                  className="rounded-md border border-[var(--border-hairline)] p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-[13px]">
                <p className="leading-relaxed text-[var(--ink-secondary)]">{loc.summary}</p>
                {loc.expectedImpact && (
                  <div className="rounded-md border border-cyan-500/25 bg-[var(--spec-crawler-soft)]/50 px-3.5 py-2 text-[12px] font-medium text-[var(--spec-crawler)]">
                    {tr('Expected benefit', '预期收益')}: {loc.expectedImpact}
                  </div>
                )}

                {pack ? (
                  <ReadyCopyPackCard pack={pack} aiPrompt={selectedDrawerTask.ai_prompt} />
                ) : (
                  <div className="space-y-3">
                    {loc.steps.length > 0 && (
                      <ul className="space-y-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-[12.5px] text-[var(--ink-secondary)]">
                        {loc.steps.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--spec-human)]">{idx + 1}.</span>
                            <span className="break-words">{renderInlineCode(step)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {selectedDrawerTask.ai_prompt && (
                      <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold text-[var(--ink-primary)]">
                            {tr('AI Coding Prompt', 'AI 自动修改提示词')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(selectedDrawerTask.ai_prompt);
                              setCopiedPromptId(`drawer-${selectedDrawerTask.id}`);
                              setTimeout(() => setCopiedPromptId(''), 1600);
                            }}
                            className="btn-primary px-2.5 py-1 text-[11.5px]"
                          >
                            {copiedPromptId === `drawer-${selectedDrawerTask.id}` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            {copiedPromptId === `drawer-${selectedDrawerTask.id}` ? tr('Copied ✓', '已复制 ✓') : tr('Copy Prompt', '复制指令')}
                          </button>
                        </div>
                        <pre className="whitespace-pre-wrap break-words rounded bg-[#040A14] p-3 font-mono text-[11.5px] text-[#D8EAE7]">
                          {selectedDrawerTask.ai_prompt}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDrawerTask(null);
                    selectPrimaryTab('actions');
                  }}
                  className="text-[12.5px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  {tr('Open Full Growth Plan →', '前往全部行动清单 →')}
                </button>
                <button
                  type="button"
                  disabled={markingDrawerTask}
                  onClick={() => handleMarkDrawerTaskApplied(selectedDrawerTask)}
                  className="btn-primary text-[12.5px]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {markingDrawerTask ? tr('Saving...', '提交中...') : tr('Mark I Fixed This', '标记我已改完')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </AppShell>
  );
}
