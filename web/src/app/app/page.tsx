'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Plus } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { apiFetch, formatCompact } from '@/lib/api';
import type { FleetOverviewResponse, PeriodKey, SiteConfig, UserProfile } from '@/lib/types';

function Sparkline({ points }: { points: number[] }) {
  const safe = points.length > 1 ? points : [0, 0];
  const max = Math.max(...safe, 1);
  const w = 88;
  const h = 24;
  const d = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * w;
      const y = h - 3 - (v / max) * (h - 6);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} fill="none" stroke="var(--spec-human)" strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  );
}

export default function FleetMatrixPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [fleet, setFleet] = useState<FleetOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async (p: PeriodKey) => {
    setLoading(true);
    try {
      const [meRes, fleetRes] = await Promise.all([
        apiFetch<{ user: UserProfile }>('/auth/me'),
        apiFetch<FleetOverviewResponse>(`/v1/fleet/overview?period=${p}`),
      ]);
      setUser(meRes.user);
      setFleet(fleetRes);
    } catch (err: any) {
      if (err?.message === 'UNAUTHORIZED') {
        router.push('/login');
        return;
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData(period);
  }, [period, loadData]);

  const sites: SiteConfig[] = fleet?.sites || [];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <AppHeader user={user} sites={sites} period={period} onPeriodChange={setPeriod} />

      <main className="mx-auto max-w-[1380px] px-4 py-7 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[1.75rem] font-bold tracking-[-0.03em]">
              Fleet Matrix Observatory
            </h1>
            <p className="mt-1 text-[14px] text-[var(--ink-secondary)]">
              Multi-site human visitor purity, external search health, and runtime stability across all properties.
            </p>
          </div>
          <Link href="/app/sites/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Add site
          </Link>
        </div>

        {/* Fleet Totals Architectural Strip */}
        <section className="panel mt-6 grid grid-cols-2 divide-y divide-[var(--border-hairline)] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">Total Verified Human UV</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular" style={{ color: 'var(--spec-human)' }}>
              {fleet ? formatCompact(fleet.totals.clean_uv) : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)] tabular">
              Raw hits: {fleet ? formatCompact(fleet.totals.raw_pv) : '—'}
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">Weighted Optical Purity</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular text-[var(--ink-primary)]">
              {fleet ? `${fleet.totals.purity_pct}%` : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)]">
              Across {fleet ? fleet.totals.sites_count : 0} active domains
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">AI &amp; Search Edge Crawls</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular" style={{ color: 'var(--spec-crawler)' }}>
              {fleet ? formatCompact(fleet.totals.edge_ai_crawls) : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)]">Non-JS bot fetches observed</div>
          </div>

          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">Active JS Runtime Alerts</div>
            <div
              className="mt-1 font-display text-[1.875rem] font-bold tabular"
              style={{ color: fleet && fleet.totals.open_js_errors > 0 ? 'var(--spec-bot)' : 'var(--ink-primary)' }}
            >
              {fleet ? fleet.totals.open_js_errors : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)]">Open error groups across fleet</div>
          </div>
        </section>

        {/* Fleet Multi-Site Table */}
        <section className="panel mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">Sites Inventory</h2>
            <span className="text-[13px] text-[var(--ink-muted)] tabular">Window: {period}</span>
          </div>

          {loading ? (
            <div className="p-8 text-[14px] text-[var(--ink-secondary)]">Loading fleet telemetry...</div>
          ) : fleet && fleet.sites.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-[15px] text-[var(--ink-secondary)]">No sites registered yet.</p>
              <Link href="/app/sites/new" className="btn-primary mt-4">
                Add your first domain
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[13px] font-medium text-[var(--ink-secondary)]">
                    <th className="px-5 py-3">Site / Domain</th>
                    <th className="px-4 py-3">Group</th>
                    <th className="px-4 py-3">7d Pulse</th>
                    <th className="px-4 py-3 text-right">Human UV</th>
                    <th className="px-4 py-3 text-right">Purity</th>
                    <th className="px-4 py-3 text-right">Goal Conv.</th>
                    <th className="px-4 py-3 text-right">AI Crawls</th>
                    <th className="px-4 py-3 text-right">AdGuard</th>
                    <th className="px-5 py-3 text-right">JS Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {fleet?.sites.map((site) => (
                    <tr
                      key={site.site_id}
                      onClick={() => router.push(`/app/sites/${site.site_id}`)}
                      className="cursor-pointer transition-colors hover:bg-[var(--bg-inset)]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                          <span>{site.name}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        </div>
                        <div className="text-[13px] text-[var(--ink-muted)]">{site.domains[0] || site.site_id}</div>
                      </td>
                      <td className="px-4 py-3.5 text-[var(--ink-secondary)]">{site.group_tag}</td>
                      <td className="px-4 py-3.5">
                        <Sparkline points={site.sparkline} />
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular" style={{ color: 'var(--spec-human)' }}>
                        {formatCompact(site.clean_uv)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium tabular">
                        {site.purity_pct}%
                      </td>
                      <td className="px-4 py-3.5 text-right tabular text-[var(--ink-primary)]">
                        {site.conversion_rate}%
                      </td>
                      <td className="px-4 py-3.5 text-right tabular" style={{ color: 'var(--spec-crawler)' }}>
                        {formatCompact(site.edge_ai_crawls)}
                      </td>
                      <td className="px-4 py-3.5 text-right capitalize text-[var(--ink-secondary)]">
                        {site.adguard_mode}
                      </td>
                      <td
                        className="px-5 py-3.5 text-right font-semibold tabular"
                        style={{ color: site.open_js_errors > 0 ? 'var(--spec-bot)' : 'var(--ink-muted)' }}
                      >
                        {site.open_js_errors}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
