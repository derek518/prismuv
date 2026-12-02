import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { LandingHeaderActions } from '@/components/LandingHeaderActions';
import { OpticalPrismHeroStage } from '@/components/OpticalPrismHeroStage';
import type { DemoPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

const FALLBACK_DEMO: DemoPayload = {
  site: { site_id: 'demo-lokadrop', name: 'LokaDrop Matrix (Demo)', domain: 'lokadrop.com', period: '24h' },
  summary: {
    clean_uv: 11482,
    raw_pv: 20346,
    clean_pv: 16216,
    crawler_pv: 2098,
    suspect_pv: 958,
    bot_pv: 2274,
    purity_pct: 79.7,
    conversion_rate: 38.4,
    edge_ai_crawls: 1842,
    open_js_errors: 1,
  },
  timeseries: Array.from({ length: 12 }, (_, i) => ({
    bucket: new Date(Date.now() - (11 - i) * 3600000).toISOString(),
    label: `${String((i * 2) % 24).padStart(2, '0')}:00`,
    total_pv: 700 + ((i * 113) % 450),
    clean_pv: 520 + ((i * 71) % 300),
    clean_uv: 380 + ((i * 53) % 210),
    crawler_pv: 64 + ((i * 19) % 45),
    suspect_pv: 32 + ((i * 11) % 25),
    bot_pv: i === 5 ? 310 : 75 + ((i * 23) % 60),
    top_signal: i === 5 ? 'Datacenter ASN /24 spike' : 'Zero-interaction headless probe',
  })),
  releases: [{ release_tag: 'v2.4.2', deployed_at: new Date(Date.now() - 3 * 3600000).toISOString(), note: 'Safari canvas fallback' }],
  ai_crawlers: [
    { crawler: 'OAI-SearchBot', category: 'ai_search', hits: 684, top_path: '/tools/image-compressor' },
    { crawler: 'GPTBot', category: 'ai_training', hits: 492, top_path: '/llms.txt' },
    { crawler: 'ClaudeBot', category: 'ai_search', hits: 368, top_path: '/tools/pdf-redactor' },
    { crawler: 'PerplexityBot', category: 'ai_search', hits: 298, top_path: '/tools/passport-photo-maker' },
  ],
  ai_referrals: [
    { source: 'chatgpt', clean_uv: 342, conversions: 164, conversion_rate: 47.9 },
    { source: 'perplexity', clean_uv: 218, conversions: 109, conversion_rate: 50.0 },
    { source: 'claude', clean_uv: 124, conversions: 58, conversion_rate: 46.8 },
    { source: 'gemini', clean_uv: 91, conversions: 37, conversion_rate: 40.7 },
  ],
  js_errors: [
    {
      release_tag: 'v2.4.1',
      path: '/tools/heic-to-jpg',
      message: 'OffscreenCanvas.convertToBlob unsupported in legacy WebKit',
      occurrences: 14,
      status: 'resolved_in_v2.4.2',
    },
  ],
  adguard_simulation: {
    loose: { blocked_pct: 11.2, false_positive_pct: 0.08 },
    balanced: { blocked_pct: 15.9, false_positive_pct: 0.42 },
    strict: { blocked_pct: 21.4, false_positive_pct: 2.35 },
  },
};

async function loadDemoPayload(): Promise<DemoPayload> {
  const internalApi = (process.env.INTERNAL_API_URL || 'http://127.0.0.1:18210').replace(/\/+$/, '');
  try {
    const res = await fetch(`${internalApi}/v1/public/demo`, { cache: 'no-store' });
    if (res.ok) return (await res.json()) as DemoPayload;
  } catch {}
  return FALLBACK_DEMO;
}

export default async function HomePage() {
  const demo = await loadDemoPayload();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Borderless Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[color-mix(in_srgb,var(--bg-canvas)_88%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5">
          <Link href="/" className="shrink-0">
            <PrismMark size={26} />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-7 text-[14px] font-medium text-[var(--ink-secondary)] md:flex">
            <a href="#geo-radar" className="hover:text-[var(--ink-primary)] transition-colors">GEO Radar</a>
            <a href="#adguard" className="hover:text-[var(--ink-primary)] transition-colors">AdGuard</a>
            <a href="#pricing" className="hover:text-[var(--ink-primary)] transition-colors">Pricing</a>
            <Link href="/live/lokadrop" className="hover:text-[var(--ink-primary)] transition-colors">Live Board</Link>
          </nav>

          <LandingHeaderActions />
        </div>
      </header>

      {/* Monumental Centered Hero + Interactive Optical Observatory Stage */}
      <section className="optical-grid-bg border-b border-[var(--border-hairline)] pt-12 pb-16 sm:pt-16 sm:pb-20">
        <div className="mx-auto max-w-[1200px] px-5">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="font-display text-[clamp(2.5rem,5.5vw,4.6rem)] font-bold leading-[0.98] tracking-[-0.04em] text-[var(--ink-primary)]">
              See the humans. Filter the noise.
            </h1>
            <p className="mx-auto mt-5 max-w-[54ch] text-[16px] leading-relaxed text-[var(--ink-secondary)]">
              Separate real visitors from bots and AI crawlers, shield AdSense revenue with Fail-Open gating, and track your entire web fleet from one script.
            </p>
            <div className="mt-7 flex justify-center">
              <Link href="/login" className="btn-primary !px-6 !py-3 !text-[15px]">
                Continue with Google
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-10 sm:mt-12">
            <OpticalPrismHeroStage demo={demo} />
          </div>
        </div>
      </section>

      {/* GEO & AI Citation Telemetry Showcase */}
      <section id="geo-radar" className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] py-16 sm:py-20">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.1] text-[var(--ink-primary)]">
              Measure how AI engines read and cite your pages
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
              Most trackers drop non-JS crawlers entirely. PrismUV captures edge crawler hits across OAI-SearchBot, GPTBot, ClaudeBot, and PerplexityBot next to actual human conversions arriving from AI chat answers.
            </p>
            <div className="mt-6 space-y-2.5 border-t border-[var(--border-hairline)] pt-5 text-[14px] text-[var(--ink-secondary)]">
              <div className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[var(--spec-crawler)]" />
                <span>Edge crawler visibility on HTML &amp; /llms.txt without client JS</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-[var(--spec-human)]" />
                <span>Separate AI citation referrals (<code>chatgpt</code>, <code>perplexity</code>, <code>claude</code>)</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            <div className="panel-inset p-5">
              <div className="mb-3 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5 text-[13px] font-semibold text-[var(--ink-secondary)]">
                <span>AI Edge Crawlers</span>
                <span>Top Path</span>
              </div>
              <div className="space-y-3 text-[14px]">
                {demo.ai_crawlers.map((row) => (
                  <div key={row.crawler} className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[var(--ink-primary)]">{row.crawler}</div>
                      <div className="text-[13px] text-[var(--ink-muted)] truncate max-w-[180px]">{row.top_path}</div>
                    </div>
                    <div className="tabular font-display text-[17px] font-bold" style={{ color: 'var(--spec-crawler)' }}>
                      {row.hits}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-inset p-5">
              <div className="mb-3 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5 text-[13px] font-semibold text-[var(--ink-secondary)]">
                <span>AI Referral Conversions</span>
                <span>Conv. Rate</span>
              </div>
              <div className="space-y-3 text-[14px]">
                {demo.ai_referrals.map((row) => (
                  <div key={row.source} className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold capitalize text-[var(--ink-primary)]">{row.source}</div>
                      <div className="text-[13px] text-[var(--ink-muted)] tabular">{row.clean_uv} human visitors</div>
                    </div>
                    <div className="tabular font-display text-[17px] font-bold" style={{ color: 'var(--spec-human)' }}>
                      {row.conversion_rate}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* AdGuard & Release JS Crash Sentry Showcase */}
      <section id="adguard" className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-16 sm:py-20">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 lg:grid-cols-12 lg:items-center">
          <div className="panel overflow-hidden lg:col-span-7">
            <div className="border-b border-[var(--border-hairline)] px-5 py-3.5 text-[14px] font-semibold text-[var(--ink-primary)]">
              Fail-Open AdGuard Simulation · LokaDrop 24h Counterfactual
            </div>
            <div className="divide-y divide-[var(--border-hairline)] text-[14px]">
              {(['loose', 'balanced', 'strict'] as const).map((tier) => {
                const stat = demo.adguard_simulation[tier];
                return (
                  <div key={tier} className="grid grid-cols-3 items-center px-5 py-4">
                    <div className="font-semibold capitalize text-[var(--ink-primary)]">{tier} Tier</div>
                    <div className="tabular text-[var(--spec-bot)] font-semibold">
                      {stat.blocked_pct}% IVT blocked
                    </div>
                    <div className="tabular text-right text-[var(--spec-human)] font-medium">
                      {stat.false_positive_pct}% false-positive
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] px-5 py-4 text-[13px] text-[var(--ink-secondary)]">
              Release Sentry linked to <code>v2.4.1</code>: flagged 14 Safari WebKit canvas errors before scaling traffic.
            </div>
          </div>

          <div className="lg:col-span-5">
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.1] text-[var(--ink-primary)]">
              Protect AdSense accounts and catch broken releases early
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
              Score automation drivers, datacenter ASNs, canvas anomalies, and /24 clusters in three layers. Preview false-positive rates in Shadow Mode first, then gate ad scripts Fail-Open in under 300ms while logging zero-noise JS runtime exceptions per deploy tag.
            </p>
          </div>
        </div>
      </section>

      {/* Transparent Commercial Pricing */}
      <section id="pricing" className="bg-[var(--bg-surface)] py-16 sm:py-20">
        <div className="mx-auto max-w-[1200px] px-5">
          <div className="max-w-xl">
            <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.1] text-[var(--ink-primary)]">
              Transparent plans from first tool to hundred-site fleet
            </h2>
            <p className="mt-3 text-[15px] text-[var(--ink-secondary)]">
              Self-host on your own PostgreSQL infrastructure or operate multi-tenant workspaces with Google Sign-In.
            </p>
          </div>

          <div className="mt-10 grid divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            <div className="flex flex-col justify-between p-6">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Starter Observatory</div>
                <div className="mt-3 font-display text-[2.25rem] font-bold tabular">$0</div>
                <p className="mt-2 text-[14px] text-[var(--ink-secondary)]">
                  Full optical IVT analytics for your first 3 sites with public proof boards.
                </p>
                <ul className="mt-5 space-y-2 text-[14px] text-[var(--ink-secondary)]">
                  <li>Up to 3 active domains</li>
                  <li>3-layer bot scoring &amp; Shadow AdGuard</li>
                  <li>JS runtime error grouping by release</li>
                </ul>
              </div>
              <Link href="/login" className="btn-secondary mt-7 w-full">
                Start free
              </Link>
            </div>

            <div className="flex flex-col justify-between bg-[var(--bg-surface)] p-6">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Indie Studio</div>
                <div className="mt-3 font-display text-[2.25rem] font-bold tabular">$9<span className="text-[15px] font-normal text-[var(--ink-muted)]"> / month</span></div>
                <p className="mt-2 text-[14px] text-[var(--ink-secondary)]">
                  Active AdGuard enforcement, GEO AI crawler telemetry, and MCP access.
                </p>
                <ul className="mt-5 space-y-2 text-[14px] text-[var(--ink-secondary)]">
                  <li>Up to 25 sites in Fleet Matrix</li>
                  <li>Balanced &amp; Strict Fail-Open AdGuard</li>
                  <li>Cloudflare Worker edge crawler radar + MCP</li>
                </ul>
              </div>
              <Link href="/login" className="btn-primary mt-7 w-full">
                Continue with Google
              </Link>
            </div>

            <div className="flex flex-col justify-between p-6">
              <div>
                <div className="text-[15px] font-semibold text-[var(--ink-primary)]">Tool Fleet Scale</div>
                <div className="mt-3 font-display text-[2.25rem] font-bold tabular">$29<span className="text-[15px] font-normal text-[var(--ink-muted)]"> / month</span></div>
                <p className="mt-2 text-[14px] text-[var(--ink-secondary)]">
                  Built for overseas web-tool portfolios, automated SEO feedback loops, and high volume.
                </p>
                <ul className="mt-5 space-y-2 text-[14px] text-[var(--ink-secondary)]">
                  <li>100+ sites &amp; cross-site clean UV ranking</li>
                  <li>AutoSite Cloud Hub daily telemetry bridge</li>
                  <li>Custom /24 cluster defense &amp; 90-day retention</li>
                </ul>
              </div>
              <Link href="/login" className="btn-secondary mt-7 w-full">
                Scale your fleet
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 text-[13px] text-[var(--ink-muted)]">
          <div className="flex items-center gap-3">
            <PrismMark size={20} />
            <span>Optical Telemetry · Privacy by Hash</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/live/lokadrop" className="hover:text-[var(--ink-primary)]">Public Sample Board</Link>
            <Link href="/login" className="hover:text-[var(--ink-primary)]">Sign in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
