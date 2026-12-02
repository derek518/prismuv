'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { Languages, ShieldCheck } from 'lucide-react';
import { PrismMark } from '@/components/PrismMark';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { DualTrackPrismChart } from '@/components/DualTrackPrismChart';
import { OpticalPurityBar } from '@/components/OpticalPurityBar';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact, formatDuration } from '@/lib/api';
import type {
  PeriodKey,
  SiteOverviewResponse,
  SitePageRow,
  TimeseriesBucket,
} from '@/lib/types';

interface LiveBoardPayload {
  site: { site_id: string; name: string; domains: string[]; adguard_mode: string };
  overview: SiteOverviewResponse;
  timeseries: { interval: string; buckets: TimeseriesBucket[]; releases: { release_tag: string; deployed_at: string }[] };
  top_pages: SitePageRow[];
  top_countries: { key: string; clean_uv: number; clean_pv: number }[];
  ai_crawlers: { crawler: string; category: string; hits: number }[];
}

export default function PublicLiveBoardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { lang, toggleLang, tr } = useI18n();
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [board, setBoard] = useState<LiveBoardPayload | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiFetch<LiveBoardPayload>(`/v1/public/live/${encodeURIComponent(slug)}?period=${period}`)
      .then((d) => {
        setBoard(d);
        setErr('');
      })
      .catch((e: Error) => setErr(e.message || 'Not found'));
  }, [slug, period]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="abyssal-chamber border-b border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:opacity-90">
              <PrismMark size={24} variant="dark" />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {tr('Verified Public Board', '公开可信流量看板')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(['24h', '7d', '30d'] as PeriodKey[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-md px-2.5 py-1 text-[12px] font-medium ${
                  period === p
                    ? 'bg-emerald-500 text-[#031510]'
                    : 'border border-white/15 bg-white/5 text-[#C8DDE0]'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] text-[#EBF4F3]"
            >
              <Languages className="h-3.5 w-3.5 text-emerald-400" />
              {lang === 'en' ? '中文' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {err ? (
          <div className="panel p-8 text-center">
            <h1 className="font-display text-[1.4rem] font-bold">{tr('Board Not Available', '看板暂不可用')}</h1>
            <p className="mt-2 text-[14px] text-[var(--ink-secondary)]">{err}</p>
            <Link href="/" className="btn-primary mt-5">
              {tr('Back to PrismUV', '返回首页')}
            </Link>
          </div>
        ) : !board ? (
          <div className="panel p-8 text-center text-[14px] text-[var(--ink-muted)]">
            {tr('Loading verified telemetry...', '正在加载公开光学观测数据...')}
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-[1.9rem] font-bold">{board.site.name}</h1>
              <p className="font-mono text-[13px] text-[var(--ink-secondary)]">
                {board.site.domains.join(' · ')} · {period}
              </p>
            </div>

            <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Verified Human UV', '真实人类访客')}</div>
                <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-human)]">
                  <AnimatedNumber value={board.overview.clean_uv} />
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Optical Purity', '光学纯度比')}</div>
                <div className="font-display mt-1 text-[1.8rem] font-bold">
                  <AnimatedNumber value={board.overview.purity_pct} format="percent" />
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('AI Edge Crawls', 'AI 爬虫抓取')}</div>
                <div className="font-display mt-1 text-[1.8rem] font-bold text-[var(--spec-crawler)]">
                  <AnimatedNumber value={board.overview.edge_ai_crawls} />
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Avg Engagement', '平均停留')}</div>
                <div className="font-display tabular mt-1 text-[1.8rem] font-bold">
                  {formatDuration(board.overview.avg_duration_ms)}
                </div>
              </div>
            </div>

            <div className="panel p-5">
              <div className="mb-4">
                <OpticalPurityBar
                  clean={board.overview.clean_pv}
                  crawler={board.overview.crawler_pv}
                  suspect={board.overview.suspect_pv}
                  bot={board.overview.bot_pv}
                  height={8}
                />
              </div>
              <DualTrackPrismChart
                buckets={board.timeseries.buckets || []}
                releases={board.timeseries.releases || []}
              />
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="panel overflow-hidden">
                <div className="border-b border-[var(--border-hairline)] px-4 py-3 font-semibold text-[14.5px]">
                  {tr('Top Verified Pages', '最受欢迎页面（去噪后）')}
                </div>
                <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                  {board.top_pages.map((p) => (
                    <div key={p.path} className="flex items-center justify-between px-4 py-2.5">
                      <span className="truncate font-mono text-[12px]">{p.path}</span>
                      <span className="tabular font-semibold text-[var(--spec-human)]">
                        {formatCompact(p.clean_uv)} UV
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel overflow-hidden">
                <div className="border-b border-[var(--border-hairline)] px-4 py-3 font-semibold text-[14.5px]">
                  {tr('AI Search Indexer Activity', 'AI 搜索引擎边缘收录')}
                </div>
                <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
                  {board.ai_crawlers.length === 0 ? (
                    <div className="p-4 text-[var(--ink-muted)]">{tr('No edge crawls yet.', '暂无边缘爬虫数据。')}</div>
                  ) : (
                    board.ai_crawlers.map((c) => (
                      <div key={c.crawler} className="flex items-center justify-between px-4 py-2.5">
                        <span className="font-medium">{c.crawler}</span>
                        <span className="tabular font-semibold text-[var(--spec-crawler)]">
                          {formatCompact(c.hits)} hits
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
