'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Moon, Sparkles, Sun } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { useTheme } from '@/components/ThemeProvider';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { OpticalPurityBar } from '@/components/OpticalPurityBar';
import { SocialProofCardModal } from '@/components/SocialProofCardModal';
import { apiFetch, formatCompact } from '@/lib/api';

export default function PublicLiveBoardPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { theme, toggleTheme } = useTheme();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [cardOpen, setCardOpen] = useState(false);

  useEffect(() => {
    apiFetch(`/v1/public/live/${slug}?period=7d`)
      .then((res) => setData(res))
      .catch((err) => setError(err?.message || 'Board unavailable'));
  }, [slug]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-5">
          <Link href="/">
            <PrismMark size={24} />
          </Link>
          <div className="flex items-center gap-2.5">
            {data && (
              <button type="button" onClick={() => setCardOpen(true)} className="btn-secondary !py-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Export Proof Card
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]"
            >
              {theme === 'daylight' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="prism-hairline w-full" />
      </header>

      <main className="mx-auto max-w-[1200px] px-5 py-8">
        {error ? (
          <div className="panel p-8 text-center text-[15px] text-[var(--ink-secondary)]">
            {error}
          </div>
        ) : !data ? (
          <div className="panel p-8 text-[14px] text-[var(--ink-secondary)]">Loading verified observatory...</div>
        ) : (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.875rem] font-bold tracking-[-0.03em]">
                {data.site.name} — Audited Live Board
              </h1>
              <p className="mt-1 text-[14px] text-[var(--ink-secondary)]">
                {data.site.domains[0]} · 7-day read-only verified human traffic &amp; crawler audit
              </p>
            </div>

            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="p-5">
                <div className="text-[13px] text-[var(--ink-secondary)]">Verified Human UV</div>
                <div className="mt-1 font-display text-[1.75rem] font-bold tabular" style={{ color: 'var(--spec-human)' }}>
                  {formatCompact(data.overview.clean_uv)}
                </div>
              </div>
              <div className="p-5">
                <div className="text-[13px] text-[var(--ink-secondary)]">Optical Purity</div>
                <div className="mt-1 font-display text-[1.75rem] font-bold tabular">
                  {data.overview.purity_pct}%
                </div>
                <div className="mt-2">
                  <OpticalPurityBar
                    clean={data.overview.clean_pv}
                    crawler={data.overview.crawler_pv}
                    suspect={data.overview.suspect_pv}
                    bot={data.overview.bot_pv}
                  />
                </div>
              </div>
              <div className="p-5">
                <div className="text-[13px] text-[var(--ink-secondary)]">AI &amp; Search Crawls</div>
                <div className="mt-1 font-display text-[1.75rem] font-bold tabular" style={{ color: 'var(--spec-crawler)' }}>
                  {formatCompact(data.overview.edge_ai_crawls)}
                </div>
              </div>
              <div className="p-5">
                <div className="text-[13px] text-[var(--ink-secondary)]">Core Conversion Rate</div>
                <div className="mt-1 font-display text-[1.75rem] font-bold tabular">
                  {data.overview.conversion_rate}%
                </div>
              </div>
            </div>

            <div className="panel p-5">
              <DualTrackPrismChart
                buckets={data.timeseries.buckets || []}
                releases={data.timeseries.releases || []}
                height={270}
              />
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="panel p-5">
                <h2 className="text-[15px] font-semibold">Top Pages (Clean UV)</h2>
                <div className="mt-3 space-y-2.5 text-[14px]">
                  {(data.top_pages || []).map((p: any) => (
                    <div key={p.path} className="flex items-center justify-between">
                      <span className="truncate font-medium">{p.path}</span>
                      <span className="tabular font-semibold">{formatCompact(p.clean_uv)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel p-5">
                <h2 className="text-[15px] font-semibold">Top Countries</h2>
                <div className="mt-3 space-y-2.5 text-[14px]">
                  {(data.top_countries || []).map((c: any) => (
                    <div key={c.key} className="flex items-center justify-between">
                      <span>{c.key}</span>
                      <span className="tabular font-semibold">{formatCompact(c.clean_uv)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <SocialProofCardModal
              open={cardOpen}
              onClose={() => setCardOpen(false)}
              siteName={data.site.name}
              domain={data.site.domains[0] || slug}
              period="7d"
              cleanUv={data.overview.clean_uv}
              purityPct={data.overview.purity_pct}
              aiCrawls={data.overview.edge_ai_crawls}
              conversionRate={data.overview.conversion_rate}
            />
          </div>
        )}
      </main>
    </div>
  );
}
