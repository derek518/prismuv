'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Check, CheckCircle2, Copy, KeyRound, Share2, Sparkles } from 'lucide-react';
import { AppHeader } from '@/components/AppHeader';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { OpticalPurityBar } from '@/components/OpticalPurityBar';
import { AdGuardSimulator } from '@/components/AdGuardSimulator';
import { SocialProofCardModal } from '@/components/SocialProofCardModal';
import { apiFetch, formatCompact, formatDuration } from '@/lib/api';
import type {
  PeriodKey,
  ReleasePin,
  SiteConfig,
  SiteOverviewResponse,
  TimeseriesBucket,
  UserProfile,
} from '@/lib/types';

type TabKey = 'pages' | 'quality' | 'crawlers' | 'errors' | 'connect';

export default function SiteObservatoryPage() {
  const params = useParams<{ siteId: string }>();
  const siteId = params.siteId;
  const router = useRouter();

  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [tab, setTab] = useState<TabKey>('pages');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sites, setSites] = useState<SiteConfig[]>([]);
  const [site, setSite] = useState<SiteConfig | null>(null);
  const [overview, setOverview] = useState<SiteOverviewResponse | null>(null);
  const [timeseries, setTimeseries] = useState<{ buckets: TimeseriesBucket[]; releases: ReleasePin[] }>({
    buckets: [],
    releases: [],
  });
  const [pages, setPages] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [quality, setQuality] = useState<any>(null);
  const [simulation, setSimulation] = useState<any>(null);
  const [crawlers, setCrawlers] = useState<any>(null);
  const [errorsData, setErrorsData] = useState<any>(null);
  const [tokens, setTokens] = useState<any[]>([]);
  const [newTokenName, setNewTokenName] = useState('Codex & MCP Read Token');
  const [createdPlaintextToken, setCreatedPlaintextToken] = useState('');
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [copied, setCopied] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [meRes, sitesRes, siteRes, ovRes, tsRes, pagesRes, chRes, coRes, devRes, qualRes, simRes, crRes, errRes, tokRes] =
        await Promise.all([
          apiFetch<{ user: UserProfile }>('/auth/me'),
          apiFetch<{ sites: SiteConfig[] }>('/v1/sites'),
          apiFetch<{ site: SiteConfig }>(`/v1/sites/${siteId}`),
          apiFetch<SiteOverviewResponse>(`/v1/sites/${siteId}/overview?period=${period}`),
          apiFetch<{ buckets: TimeseriesBucket[]; releases: ReleasePin[] }>(`/v1/sites/${siteId}/timeseries?period=${period}`),
          apiFetch<{ pages: any[] }>(`/v1/sites/${siteId}/pages?period=${period}`),
          apiFetch<{ items: any[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=channel`),
          apiFetch<{ items: any[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=country`),
          apiFetch<{ items: any[] }>(`/v1/sites/${siteId}/breakdown?period=${period}&dim=device`),
          apiFetch<any>(`/v1/sites/${siteId}/quality?period=${period}`),
          apiFetch<any>(`/v1/sites/${siteId}/adguard/simulate?period=${period}`),
          apiFetch<any>(`/v1/sites/${siteId}/crawlers?period=${period}`),
          apiFetch<any>(`/v1/sites/${siteId}/errors?period=${period}`),
          apiFetch<{ tokens: any[] }>('/v1/tokens'),
        ]);

      setUser(meRes.user);
      setSites(sitesRes.sites || []);
      setSite(siteRes.site);
      setOverview(ovRes);
      setTimeseries({ buckets: tsRes.buckets || [], releases: tsRes.releases || [] });
      setPages(pagesRes.pages || []);
      setChannels(chRes.items || []);
      setCountries(coRes.items || []);
      setDevices(devRes.items || []);
      setQuality(qualRes);
      setSimulation(simRes);
      setCrawlers(crRes);
      setErrorsData(errRes);
      setTokens(tokRes.tokens || []);
    } catch (err: any) {
      if (err?.message === 'UNAUTHORIZED') {
        router.push('/login');
      }
    }
  }, [siteId, period, router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleToggleShare = async () => {
    if (!site) return;
    const updated = await apiFetch<{ site: SiteConfig }>(`/v1/sites/${siteId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        public_share_enabled: !site.public_share_enabled,
        public_share_slug: site.public_share_slug || site.site_id,
      }),
    });
    setSite(updated.site);
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ token: any; plaintext: string }>('/v1/tokens', {
      method: 'POST',
      body: JSON.stringify({ name: newTokenName, site_id: siteId, scope: 'read' }),
    });
    setCreatedPlaintextToken(res.plaintext);
    setTokens((prev) => [res.token, ...prev]);
  };

  const handleErrorStatus = async (errorId: number, statusVal: 'resolved' | 'ignored') => {
    await apiFetch(`/v1/sites/${siteId}/errors/${errorId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: statusVal }),
    });
    loadAll();
  };

  const copyText = (k: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopied(k);
    setTimeout(() => setCopied(''), 2000);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://prismuv.com';
  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        prismuv: {
          command: 'node',
          args: ['/path/to/prismuv/mcp/index.mjs'],
          env: {
            PRISMUV_API_URL: origin,
            PRISMUV_TOKEN: createdPlaintextToken || '<paste_prism_live_token>',
          },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <AppHeader
        user={user}
        sites={sites}
        activeSiteId={siteId}
        period={period}
        onPeriodChange={setPeriod}
      />

      <main className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6">
        {/* Site Masthead */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-display text-[1.75rem] font-bold tracking-[-0.03em]">
                {site?.name || siteId}
              </h1>
              <span className="text-[14px] text-[var(--ink-secondary)]">
                {site?.domains?.[0] || ''}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">
              Goal event: <code>{site?.primary_goal_event || 'tool_run_success'}</code> · AdGuard: {site?.adguard_mode || 'shadow'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {site?.public_share_enabled && site?.public_share_slug && (
              <Link href={`/live/${site.public_share_slug}`} className="btn-secondary">
                <Share2 className="h-3.5 w-3.5" />
                Live Public Board
              </Link>
            )}
            <button type="button" onClick={() => setProofModalOpen(true)} className="btn-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Export Proof Card
            </button>
          </div>
        </div>

        {/* 4-Column Architectural KPI Strip */}
        <section className="panel mt-5 grid grid-cols-2 divide-y divide-[var(--border-hairline)] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">Verified Human UV</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular" style={{ color: 'var(--spec-human)' }}>
              {overview ? formatCompact(overview.clean_uv) : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)] tabular">
              Raw hits: {overview ? formatCompact(overview.raw_pv) : '—'} · Bounce {overview ? `${overview.bounce_rate}%` : '—'}
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">Optical Traffic Purity</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular">
              {overview ? `${overview.purity_pct}%` : '—'}
            </div>
            {overview && (
              <div className="mt-2.5">
                <OpticalPurityBar
                  clean={overview.clean_pv}
                  crawler={overview.crawler_pv}
                  suspect={overview.suspect_pv}
                  bot={overview.bot_pv}
                />
              </div>
            )}
          </div>

          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">Core Goal Conversion</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular">
              {overview ? `${overview.conversion_rate}%` : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)] tabular">
              {overview ? `${formatCompact(overview.goal_conversions)} completions · Avg ${formatDuration(overview.avg_duration_ms)}` : '—'}
            </div>
          </div>

          <div className="p-5">
            <div className="text-[13px] text-[var(--ink-secondary)]">AI &amp; Search Edge Crawls</div>
            <div className="mt-1 font-display text-[1.875rem] font-bold tabular" style={{ color: 'var(--spec-crawler)' }}>
              {overview ? formatCompact(overview.edge_ai_crawls) : '—'}
            </div>
            <div className="mt-1 text-[13px] text-[var(--ink-muted)] tabular">
              AI human referrals: {overview ? formatCompact(overview.ai_ref_visits) : '—'} UV · Errors: {overview ? overview.open_js_errors : 0}
            </div>
          </div>
        </section>

        {/* Main Dual-Track Optical Timeseries */}
        <section className="panel mt-5 p-5 sm:p-6">
          <DualTrackPrismChart buckets={timeseries.buckets} releases={timeseries.releases} height={280} />
        </section>

        {/* Segmented Sub-Observatory Navigation */}
        <div className="mt-6 border-b border-[var(--border-hairline)]">
          <div role="tablist" aria-label="Observatory views" className="flex flex-wrap gap-6 text-[14px] font-medium">
            {(
              [
                ['pages', 'Pages & Funnels'],
                ['quality', 'Traffic Quality & AdGuard'],
                ['crawlers', 'AI & GEO Radar'],
                ['errors', `Runtime Health (${errorsData?.errors?.filter((e: any) => e.status === 'open').length || 0})`],
                ['connect', 'Connect & Share'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                type="button"
                onClick={() => setTab(key)}
                className={`border-b-2 pb-3 transition-colors ${
                  tab === key
                    ? 'border-[var(--ink-primary)] text-[var(--ink-primary)] font-semibold'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab 1: Pages & Funnels */}
        {tab === 'pages' && (
          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            <div className="panel overflow-hidden lg:col-span-8">
              <div className="border-b border-[var(--border-hairline)] px-5 py-3.5 text-[14px] font-semibold">
                Top Tool &amp; Landing Pages
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[13px] font-medium text-[var(--ink-secondary)]">
                      <th className="px-5 py-2.5">Path</th>
                      <th className="px-3 py-2.5 text-right">Human UV</th>
                      <th className="px-3 py-2.5 text-right">Dwell</th>
                      <th className="px-3 py-2.5 text-right">Scroll</th>
                      <th className="px-5 py-2.5 text-right">Goal Conv.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {pages.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-[var(--ink-muted)]">
                          No pageviews recorded in this time window yet.
                        </td>
                      </tr>
                    ) : (
                      pages.map((p) => (
                        <tr key={p.path}>
                          <td className="px-5 py-3 font-medium text-[var(--ink-primary)]">{p.path}</td>
                          <td className="px-3 py-3 text-right tabular font-semibold" style={{ color: 'var(--spec-human)' }}>
                            {formatCompact(p.clean_uv)}
                          </td>
                          <td className="px-3 py-3 text-right tabular text-[var(--ink-secondary)]">
                            {formatDuration(p.avg_duration_ms)}
                          </td>
                          <td className="px-3 py-3 text-right tabular text-[var(--ink-secondary)]">{p.avg_scroll}%</td>
                          <td className="px-5 py-3 text-right tabular font-medium">{p.conversion_rate}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-4">
              <div className="panel p-5">
                <h3 className="text-[14px] font-semibold">Acquisition Channels</h3>
                <div className="mt-3 space-y-2.5 text-[14px]">
                  {channels.length === 0 ? (
                    <div className="text-[var(--ink-muted)]">No channel data yet.</div>
                  ) : (
                    channels.map((c) => (
                      <div key={c.key} className="flex items-center justify-between">
                        <span>{c.key}</span>
                        <span className="tabular font-semibold">{formatCompact(c.clean_uv)} UV ({c.conversion_rate}%)</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="panel p-5">
                <h3 className="text-[14px] font-semibold">Countries &amp; Devices</h3>
                <div className="mt-3 space-y-2 text-[14px]">
                  {countries.slice(0, 6).map((c) => (
                    <div key={c.key} className="flex items-center justify-between">
                      <span>{c.key}</span>
                      <span className="tabular text-[var(--ink-secondary)]">{formatCompact(c.clean_uv)} UV</span>
                    </div>
                  ))}
                  {devices.length > 0 && (
                    <div className="mt-3 border-t border-[var(--border-hairline)] pt-3 space-y-1.5">
                      {devices.map((d) => (
                        <div key={d.key} className="flex items-center justify-between text-[13px] text-[var(--ink-secondary)]">
                          <span className="capitalize">{d.key}</span>
                          <span className="tabular">{formatCompact(d.clean_uv)} UV</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Traffic Quality & AdGuard */}
        {tab === 'quality' && (
          <div className="mt-5 space-y-5">
            {simulation && site && (
              <AdGuardSimulator
                siteId={siteId}
                currentMode={site.adguard_mode}
                simulation={simulation}
                onModeSaved={(mode) => setSite((prev) => (prev ? { ...prev, adguard_mode: mode } : prev))}
              />
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="panel p-5">
                <h3 className="text-[15px] font-semibold">IVT Score Distribution &amp; Fired Signals</h3>
                {quality && (
                  <>
                    <div className="mt-4 space-y-2.5 text-[14px]">
                      {quality.histogram.map((b: any) => (
                        <div key={b.band} className="flex items-center justify-between">
                          <span className="tabular font-medium">Score {b.band}</span>
                          <span className="tabular font-semibold">{formatCompact(b.count)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                      <div className="mb-2 text-[13px] font-semibold text-[var(--ink-secondary)]">
                        Detected Bot Signals
                      </div>
                      {quality.signals.length === 0 ? (
                        <div className="text-[13px] text-[var(--ink-muted)]">Zero bot signals triggered in this period.</div>
                      ) : (
                        <div className="space-y-2 text-[14px]">
                          {quality.signals.map((sig: any) => (
                            <div key={sig.bit} className="flex items-center justify-between">
                              <span>{sig.label}</span>
                              <span className="tabular font-semibold text-[var(--spec-bot)]">{formatCompact(sig.count)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="panel overflow-hidden">
                <div className="border-b border-[var(--border-hairline)] px-5 py-3.5 text-[15px] font-semibold">
                  Recent High-Risk Sessions (Score &ge; 30)
                </div>
                <div className="divide-y divide-[var(--border-hairline)]">
                  {!quality || quality.suspicious_sessions.length === 0 ? (
                    <div className="p-6 text-[14px] text-[var(--ink-muted)]">No suspicious sessions logged.</div>
                  ) : (
                    quality.suspicious_sessions.slice(0, 12).map((s: any) => (
                      <div key={s.session_id} className="flex items-center justify-between gap-3 px-5 py-3 text-[13px]">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--ink-primary)]">{s.entry_page}</div>
                          <div className="truncate text-[var(--ink-muted)]">
                            {s.country} · {s.source} · {s.flags.join(', ') || 'Heuristic score'}
                          </div>
                        </div>
                        <div className="shrink-0 tabular font-bold text-[var(--spec-bot)]">
                          {s.bot_score} ({s.verdict})
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: AI & GEO Radar */}
        {tab === 'crawlers' && (
          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            <div className="panel overflow-hidden lg:col-span-6">
              <div className="border-b border-[var(--border-hairline)] px-5 py-3.5 text-[15px] font-semibold">
                Edge AI &amp; Search Crawlers Observed
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {!crawlers || crawlers.edge_crawlers.length === 0 ? (
                  <div className="p-6 text-[14px] text-[var(--ink-muted)]">
                    No edge crawler beacons received yet. Enable Cloudflare Worker <code>/t/edge</code> forwarding to track GPTBot, ClaudeBot, PerplexityBot, and Googlebot.
                  </div>
                ) : (
                  crawlers.edge_crawlers.map((c: any) => (
                    <div key={c.crawler} className="flex items-center justify-between px-5 py-3.5 text-[14px]">
                      <div>
                        <div className="font-semibold">{c.crawler}</div>
                        <div className="text-[13px] text-[var(--ink-muted)]">{c.category} · {c.unique_paths} URLs</div>
                      </div>
                      <div className="tabular font-display text-[17px] font-bold" style={{ color: 'var(--spec-crawler)' }}>
                        {formatCompact(c.hits)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-5 lg:col-span-6">
              <div className="panel p-5">
                <h3 className="text-[15px] font-semibold">Human Visitors Referred from AI Search</h3>
                <div className="mt-3 space-y-2.5 text-[14px]">
                  {!crawlers || crawlers.ai_referrals.length === 0 ? (
                    <div className="text-[var(--ink-muted)]">No ChatGPT / Perplexity / Claude referral visits recorded yet.</div>
                  ) : (
                    crawlers.ai_referrals.map((r: any) => (
                      <div key={r.source} className="flex items-center justify-between">
                        <span className="capitalize font-medium">{r.source}</span>
                        <span className="tabular">
                          {formatCompact(r.clean_uv)} UV · <strong style={{ color: 'var(--spec-human)' }}>{r.conversion_rate}% conv.</strong>
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="panel p-5">
                <h3 className="text-[15px] font-semibold">Most Crawled Paths</h3>
                <div className="mt-3 space-y-2 text-[14px]">
                  {!crawlers || crawlers.crawled_paths.length === 0 ? (
                    <div className="text-[var(--ink-muted)]">No path crawl telemetry yet.</div>
                  ) : (
                    crawlers.crawled_paths.slice(0, 10).map((p: any) => (
                      <div key={p.path} className="flex items-center justify-between gap-3">
                        <span className="truncate font-medium">{p.path}</span>
                        <span className="shrink-0 tabular text-[var(--ink-secondary)]">
                          {formatCompact(p.hits)} ({(p.crawlers || []).slice(0, 2).join(', ')})
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Runtime Health */}
        {tab === 'errors' && errorsData && (
          <div className="mt-5 space-y-5">
            <div className="panel grid grid-cols-3 divide-x divide-[var(--border-hairline)] p-5 tabular">
              <div>
                <div className="text-[13px] text-[var(--ink-secondary)]">P75 LCP</div>
                <div className="mt-1 font-display text-[1.5rem] font-bold">
                  {errorsData.vitals?.lcp_p75 ? `${errorsData.vitals.lcp_p75} ms` : '—'}
                </div>
              </div>
              <div className="pl-5">
                <div className="text-[13px] text-[var(--ink-secondary)]">P75 INP</div>
                <div className="mt-1 font-display text-[1.5rem] font-bold">
                  {errorsData.vitals?.inp_p75 ? `${errorsData.vitals.inp_p75} ms` : '—'}
                </div>
              </div>
              <div className="pl-5">
                <div className="text-[13px] text-[var(--ink-secondary)]">P75 CLS</div>
                <div className="mt-1 font-display text-[1.5rem] font-bold">
                  {errorsData.vitals?.cls_p75 ?? '—'}
                </div>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="border-b border-[var(--border-hairline)] px-5 py-3.5 text-[15px] font-semibold">
                Release-Grouped Client JS Exceptions
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {errorsData.errors.length === 0 ? (
                  <div className="p-6 text-[14px] text-[var(--ink-muted)]">Zero client JS exceptions reported.</div>
                ) : (
                  errorsData.errors.map((err: any) => (
                    <div key={err.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-[14px]">
                      <div className="min-w-0 max-w-2xl">
                        <div className="font-semibold text-[var(--ink-primary)]">{err.message}</div>
                        <div className="mt-1 text-[13px] text-[var(--ink-muted)]">
                          Release <code>{err.release_tag}</code> · Path <code>{err.path}</code> · {err.browser} / {err.os} · {err.occurrences} hits · Status: {err.status}
                        </div>
                      </div>
                      {err.status === 'open' && (
                        <div className="flex gap-2">
                          <button type="button" onClick={() => handleErrorStatus(err.id, 'resolved')} className="btn-secondary !py-1">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--spec-human)]" />
                            Resolve
                          </button>
                          <button type="button" onClick={() => handleErrorStatus(err.id, 'ignored')} className="btn-secondary !py-1">
                            Ignore
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Connect & Share */}
        {tab === 'connect' && site && (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="panel p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[16px] font-semibold">Public Verified Board</h3>
                <button type="button" onClick={handleToggleShare} className="btn-secondary !py-1.5">
                  {site.public_share_enabled ? 'Disable public link' : 'Enable public link'}
                </button>
              </div>
              {site.public_share_enabled && site.public_share_slug && (
                <div className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-[13px]">
                  <span className="truncate">{`${origin}/live/${site.public_share_slug}`}</span>
                  <button
                    type="button"
                    onClick={() => copyText('puburl', `${origin}/live/${site.public_share_slug}`)}
                    className="font-semibold"
                  >
                    {copied === 'puburl' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold">Tracking Tag</h3>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'tag',
                        `<script defer src="${origin}/f.js" data-site="${site.site_id}" data-api="${origin}/t" data-adguard="${site.adguard_mode}"></script>`
                      )
                    }
                    className="btn-secondary !py-1"
                  >
                    {copied === 'tag' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-[12.5px]">
                  <code>{`<script defer src="${origin}/f.js" data-site="${site.site_id}" data-api="${origin}/t" data-adguard="${site.adguard_mode}"></script>`}</code>
                </pre>
              </div>
            </div>

            <div className="panel p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--ink-secondary)]" />
                <h3 className="text-[16px] font-semibold">API Tokens &amp; MCP Config</h3>
              </div>

              <form onSubmit={handleCreateToken} className="flex gap-2">
                <input
                  type="text"
                  value={newTokenName}
                  onChange={(e) => setNewTokenName(e.target.value)}
                  className="flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[14px] outline-none"
                />
                <button type="submit" className="btn-primary !py-1.5">Generate Token</button>
              </form>

              {createdPlaintextToken && (
                <div className="rounded-md border border-[var(--spec-human)] bg-[var(--spec-human-soft)] p-3 text-[13px]">
                  <div className="font-semibold">Copy now (shown only once):</div>
                  <code className="mt-1 block break-all font-semibold">{createdPlaintextToken}</code>
                </div>
              )}

              <div className="space-y-1.5 text-[13px]">
                {tokens.map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded border border-[var(--border-hairline)] px-3 py-2">
                    <span>{t.name} ({t.token_prefix}...)</span>
                    <span className="text-[var(--ink-muted)]">{t.scope}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-3">
                <div className="flex items-center justify-between text-[13px] font-semibold">
                  <span>MCP Client Config (Claude Code / Codex)</span>
                  <button type="button" onClick={() => copyText('mcp', mcpSnippet)} className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
                    {copied === 'mcp' ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-[12px]">
                  <code>{mcpSnippet}</code>
                </pre>
              </div>
            </div>
          </div>
        )}
      </main>

      {site && overview && (
        <SocialProofCardModal
          open={proofModalOpen}
          onClose={() => setProofModalOpen(false)}
          siteName={site.name}
          domain={site.domains[0] || site.site_id}
          period={period}
          cleanUv={overview.clean_uv}
          purityPct={overview.purity_pct}
          aiCrawls={overview.edge_ai_crawls}
          conversionRate={overview.conversion_rate}
        />
      )}
    </div>
  );
}
