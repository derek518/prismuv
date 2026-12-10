'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Languages, ShieldCheck } from 'lucide-react';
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

export interface LiveBoardPayload {
  site: { site_id: string; name: string; domains: string[]; adguard_mode: string };
  overview: SiteOverviewResponse;
  timeseries: { interval: string; buckets: TimeseriesBucket[]; releases: { release_tag: string; deployed_at: string }[] };
  top_pages: SitePageRow[];
  top_countries: { key: string; clean_uv: number; clean_pv: number }[];
  ai_crawlers: { crawler: string; category: string; hits: number }[];
}

export function LiveBoardClient({
  slug,
  initialBoard,
}: {
  slug: string;
  initialBoard: LiveBoardPayload | null;
}) {
  const { lang, toggleLang, tr } = useI18n();
  const [period, setPeriod] = useState<PeriodKey>('7d');
  const [board, setBoard] = useState<LiveBoardPayload | null>(initialBoard);
  const [err, setErr] = useState(initialBoard ? '' : '');
  const [copiedEmbed, setCopiedEmbed] = useState('');
  const skippedInitialFetch = useRef(false);

  useEffect(() => {
    if (!skippedInitialFetch.current && period === '7d' && initialBoard) {
      skippedInitialFetch.current = true;
      return;
    }
    apiFetch<LiveBoardPayload>(`/v1/public/live/${encodeURIComponent(slug)}?period=${period}`)
      .then((d) => {
        setBoard(d);
        setErr('');
      })
      .catch((e: Error) => setErr(e.message || 'Public board not found'));
  }, [slug, period, initialBoard]);

  const titleName = board?.site.name || slug;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#070F1E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#10F5A0] focus:ring-2 focus:ring-[#10F5A0]"
      >
        {tr('Skip to main content', '跳到主要内容')}
      </a>
      <header className="abyssal-chamber border-b border-white/10">
        <div className="mx-auto flex max-w-6xl flex-nowrap items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3.5">
            <Link href="/" className="shrink-0 hover:opacity-90">
              <PrismMark size={22} variant="dark" />
            </Link>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 sm:px-2.5 sm:text-[11.5px]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">{tr('Verified', '可信看板')}</span>
              <span className="hidden sm:inline">{tr('Verified Public Board', '公开可信流量看板')}</span>
            </span>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
            <Link href="/" className="hidden min-h-[32px] items-center px-2 py-1 text-[12px] font-medium text-[#C8DDE0] hover:text-white sm:inline-flex">
              {tr('Home', '首页')}
            </Link>
            <Link href="/vs/plausible" className="hidden min-h-[32px] items-center px-2 py-1 text-[12px] font-medium text-[#C8DDE0] hover:text-white md:inline-flex">
              {tr('vs Plausible', '竞品对比')}
            </Link>
            {(['24h', '7d', '30d'] as PeriodKey[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`min-h-[30px] rounded-md px-2 py-1 text-[11.5px] font-medium sm:min-h-[32px] sm:px-2.5 sm:text-[12px] ${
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
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[11.5px] text-[#EBF4F3] sm:min-h-[32px] sm:px-2.5 sm:text-[12px]"
            >
              <Languages className="h-3.5 w-3.5 text-emerald-400" />
              {lang === 'en' ? '中文' : 'EN'}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {err && !board ? (
          <div className="panel p-8 text-center">
            <h1 className="font-display text-[1.4rem] font-bold">{tr('Board Not Available', '看板暂不可用')}</h1>
            <p className="mt-2 text-[14px] text-[var(--ink-secondary)]">{err}</p>
            <Link href="/" className="btn-primary mt-5">
              {tr('Back to PrismUV', '返回首页')}
            </Link>
          </div>
        ) : !board ? (
          <div className="panel space-y-2 p-8 text-center">
            <h1 className="font-display text-[1.5rem] font-bold">{titleName} — {tr('Public Observatory', '公开流量观测看板')}</h1>
            <p className="text-[14px] text-[var(--ink-muted)]">
              {tr('Loading verified telemetry...', '正在加载公开流量统计与 AI 爬虫观测数据...')}
            </p>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-display text-[1.9rem] font-bold">
                {board.site.name} — {tr('Verified Public Traffic & AI Crawler Board', '公开可信流量与 AI 爬虫实时看板')}
              </h1>
              <p className="font-mono text-[13px] text-[var(--ink-secondary)]">
                {board.site.domains.join(' · ')} · {period} · AdGuard: {board.site.adguard_mode}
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
                <div className="text-[12px] text-[var(--ink-muted)]">{tr('Optical Purity', '人类流量占比')}</div>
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
                  {board.top_pages.length === 0 ? (
                    <div className="p-4 text-[var(--ink-muted)]">{tr('No verified page metrics recorded in this window yet.', '当前时间窗口暂无页面指标。')}</div>
                  ) : (
                    board.top_pages.map((p) => (
                      <div key={p.path} className="flex items-center justify-between px-4 py-2.5">
                        <span className="truncate font-mono text-[12px]">{p.path}</span>
                        <span className="tabular font-semibold text-[var(--spec-human)]">
                          {formatCompact(p.clean_uv)} UV
                        </span>
                      </div>
                    ))
                  )}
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
          </>
        )}

        {/* Verified Human Traffic Certificate (Flippa / Acquire / Partner Due-Diligence Ready) */}
        {board && (
          <section className="panel space-y-4 border border-emerald-500/30 bg-[var(--bg-surface)] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold text-[var(--spec-human)]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{tr('Verified Human Traffic Certificate · Due-Diligence Proof', '真实人类流量核验证书 · Flippa / Acquire / 合作审计可用')}</span>
                </div>
                <h2 className="font-display text-[1.15rem] font-bold text-[var(--ink-primary)]">
                  {tr(
                    `Independent Bot-Free Purity Proof for ${titleName}`,
                    `${titleName} 第三方可查真实人类占比证明`
                  )}
                </h2>
                <p className="text-[13px] text-[var(--ink-secondary)]">
                  {tr(
                    'Badge reports rolling 30-day purity · Zero Private Revenue Exposed · Independently filters headless scrapers & datacenter ASNs via PrismUV.',
                    '认证徽章按近 30 天滚动人类占比实时签发 · 严格隔离隐私收入与内部账单 · 自动剥离机房刷量与伪装脚本。'
                  )}
                </p>
              </div>
              <div className="shrink-0">
                <img
                  src={`/v1/public/verified-badge.svg?slug=${encodeURIComponent(slug)}`}
                  alt={`PrismUV Verified Human Traffic badge for ${titleName}`}
                  width={236}
                  height={24}
                  className="h-6 w-auto"
                />
              </div>
            </div>

            <details className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-[12.5px]">
              <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
                {tr('Embed this Verified Certificate on Footer or README (unlocks +200K/mo free quota)', '复制验证徽章代码嵌入网站页脚或 GitHub README（免费档自动扩容至 30 万/月）')}
              </summary>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {(() => {
                  const encSlug = encodeURIComponent(slug);
                  return (
                    [
                      [
                        'html',
                        'HTML Footer Embed',
                        `<a href="https://prismuv.com/live/${encSlug}" target="_blank" rel="noopener"><img src="https://prismuv.com/v1/public/verified-badge.svg?slug=${encSlug}" alt="PrismUV Verified Human Traffic" height="24" /></a>`,
                      ],
                      [
                        'md',
                        'GitHub Markdown',
                        `[![PrismUV Verified Human Traffic](https://prismuv.com/v1/public/verified-badge.svg?slug=${encSlug})](https://prismuv.com/live/${encSlug})`,
                      ],
                    ] as const
                  );
                })().map(([kind, lbl, code]) => (
                  <div key={kind} className="min-w-0 space-y-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">{lbl}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(code);
                          setCopiedEmbed(kind);
                          setTimeout(() => setCopiedEmbed(''), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-semibold"
                      >
                        {copiedEmbed === kind ? <Check className="h-3 w-3 text-[var(--spec-human)]" /> : <Copy className="h-3 w-3" />}
                        {copiedEmbed === kind ? tr('Copied', '已复制') : tr('Copy', '复制')}
                      </button>
                    </div>
                    <pre tabIndex={0} className="max-w-full overflow-x-auto font-mono text-[11px] text-[var(--ink-primary)]">
                      {code}
                    </pre>
                  </div>
                ))}
              </div>
            </details>
          </section>
        )}

        {/* SSR Verifiable Methodology Block (guarantees clear headings, copy & machine transparency) */}
        <section className="panel space-y-3 p-6">
          <h2 className="font-display text-[1.25rem] font-bold text-[var(--ink-primary)]">
            {tr('Verified Telemetry Methodology & Measurement Scope', '公开流量核算口径与隐私规范说明')}
          </h2>
          <p className="max-w-[78ch] text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            {tr(
              `This public PrismUV observatory board reports live, unpadded metrics collected over the selected rolling ${period} window via /s/${slug}/prismuv.js and verified first-party edge crawler logging (/t/edge). Human Unique Visitors (Clean UV) and Optical Purity strictly exclude automated WebDriver sessions, non-interactive datacenter ASNs, and honeypot hits before engagement duration or page rankings are calculated.`,
              `本公开看板按滚动 ${period} 窗口实时统计，采集均来自真实运行中的 /s/${slug}/prismuv.js 与边缘 AI 爬虫日志（/t/edge）。系统在计算“真实人类 UV”和“人类流量占比”前，已自动剔除无头脚本（WebDriver）、零交互机房 ASN 与诱饵命中流量。`
            )}
          </p>
          <p className="max-w-[78ch] text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
            {tr(
              'Zero plaintext visitor IP addresses are persisted: incoming IPs are immediately hashed with a daily rotating salt into one-way SHA-256 digests prior to PostgreSQL storage, and AI crawler hits track verified user agents including OAI-SearchBot, GPTBot, ChatGPT-User, ClaudeBot, PerplexityBot, and Googlebot.',
              '所有访客 IP 绝不明文落盘，入库前已按日轮转盐值完成单向 SHA-256 哈希去重；AI 爬虫明细涵盖 OAI-SearchBot、GPTBot、ChatGPT-User、ClaudeBot、PerplexityBot 及 Googlebot，可供外部审计与团队对照验证。'
            )}
          </p>
        </section>
      </main>
    </div>
  );
}
