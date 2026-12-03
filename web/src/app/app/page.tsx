'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Plus } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { LiveWorldPulseMap } from '@/components/LiveWorldPulseMap';
import { OpticalPurityBar } from '@/components/OpticalPurityBar';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import type {
  FleetOverviewResponse,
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

export default function FleetOverviewPage() {
  const router = useRouter();
  const { lang, tr } = useI18n();
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [fleet, setFleet] = useState<FleetOverviewResponse | null>(null);
  const [geo, setGeo] = useState<GeoCountryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      apiFetch<{ user: UserProfile }>('/auth/me'),
      apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
      apiFetch<FleetOverviewResponse>(`/v1/fleet/overview?period=${period}`),
      apiFetch<{ countries: GeoCountryRow[] }>(`/v1/fleet/geo?period=${period}`),
    ])
      .then(([meRes, sitesRes, fleetRes, geoRes]) => {
        if (!active) return;
        setUser(meRes.user);
        setSites(sitesRes.sites);
        setFleet(fleetRes);
        setGeo(geoRes.countries || []);
      })
      .catch((e: Error) => {
        if (e.message === 'UNAUTHORIZED') {
          router.replace('/login');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, router]);

  const actions = (
    <>
      <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              period === p
                ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <Link href="/app/sites/new" className="btn-primary text-[12.5px]">
        <Plus className="h-3.5 w-3.5" />
        {tr('Add Site', '新增站点')}
      </Link>
    </>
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
        {/* Hairline 5-KPI Fleet Strip */}
        <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-[var(--ink-muted)]">
              {tr('Tracked Sites', '在监站点数')}
            </div>
            <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--ink-primary)]">
              <AnimatedNumber value={fleet?.totals.sites_count ?? sites.length} format="raw" />
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-[var(--ink-muted)]">
              {tr('Verified Human UV', '真实人类 UV')}
            </div>
            <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-human)]">
              <AnimatedNumber value={fleet?.totals.clean_uv ?? 0} />
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-[var(--ink-muted)]">
              {tr('Optical Purity', '光学纯度比')}
            </div>
            <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--ink-primary)]">
              <AnimatedNumber value={fleet?.totals.purity_pct ?? 100} format="percent" />
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-[var(--ink-muted)]">
              {tr('AI & Search Crawls', 'AI 边缘抓取')}
            </div>
            <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-crawler)]">
              <AnimatedNumber value={fleet?.totals.edge_ai_crawls ?? 0} />
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] font-medium text-[var(--ink-muted)]">
              {tr('Open JS Errors', '未解决 JS 崩溃')}
            </div>
            <div
              className="font-display mt-1 text-[1.8rem] font-bold"
              style={{
                color: (fleet?.totals.open_js_errors ?? 0) > 0 ? 'var(--spec-bot)' : 'var(--ink-primary)',
              }}
            >
              <AnimatedNumber value={fleet?.totals.open_js_errors ?? 0} format="raw" />
            </div>
          </div>
        </div>

        {/* Fleet World Pulse Radar */}
        <LiveWorldPulseMap
          countries={geo}
          title={tr('Portfolio Global Pulse Map', '全矩阵全球光学流向图')}
          compact
        />

        {/* Sites Matrix Table */}
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h2 className="text-[15.5px] font-semibold text-[var(--ink-primary)]">
              {tr('Active Observatories', '站点实时性能表')}
            </h2>
            <span className="text-[12px] text-[var(--ink-muted)]">
              {loading ? tr('Refreshing...', '加载中...') : `${fleet?.sites.length ?? 0} ${tr('sites', '个站点')}`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">{tr('Site & Domain', '站点与域名')}</th>
                  <th className="px-4 py-2.5">{tr('Trend', '走势')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Human UV', '人类 UV')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Raw PV', '原始 PV')}</th>
                  <th className="px-4 py-2.5">{tr('Purity Split', '光谱纯度')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Conv', '转化')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('AI Crawls', 'AI 抓取')}</th>
                  <th className="px-4 py-2.5">{tr('AdGuard', '广告盾')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Heartbeat', '最近心跳')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {(fleet?.sites || []).map((site) => {
                  const noise = Math.max(0, site.raw_pv - site.clean_pv);
                  return (
                    <tr
                      key={site.site_id}
                      onClick={() => router.push(`/app/sites/${site.site_id}`)}
                      className="cursor-pointer transition-colors hover:bg-[var(--bg-inset)]"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                          <span>{site.name}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        </div>
                        <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                          {site.domains[0] || site.site_id}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <MiniSparkline points={site.sparkline || []} />
                      </td>
                      <td className="tabular px-4 py-3 text-right font-semibold text-[var(--spec-human)]">
                        {formatCompact(site.clean_uv)}
                      </td>
                      <td className="tabular px-4 py-3 text-right text-[var(--ink-secondary)]">
                        {formatCompact(site.raw_pv)}
                      </td>
                      <td className="min-w-[130px] px-4 py-3">
                        <div className="mb-1 flex justify-between text-[11px]">
                          <span className="tabular font-semibold text-[var(--ink-primary)]">{site.purity_pct}%</span>
                        </div>
                        <OpticalPurityBar clean={site.clean_pv} crawler={0} suspect={0} bot={noise} />
                      </td>
                      <td className="tabular px-4 py-3 text-right font-medium">{site.conversion_rate}%</td>
                      <td className="tabular px-4 py-3 text-right font-medium text-[var(--spec-crawler)]">
                        {formatCompact(site.edge_ai_crawls)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] capitalize">
                          {site.adguard_mode}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-[12px] text-[var(--ink-muted)]">
                        {formatRelativeTime(site.last_event_at, lang)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
