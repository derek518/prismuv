'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact } from '@/lib/api';

type Metrics = { impressions: number; clicks: number; ctr: number };
type Report = {
  start_date: string;
  end_date: string;
  overall: Metrics;
  generative_ai: Metrics;
  daily: (Metrics & { date: string })[];
  pages: (Metrics & { page: string })[];
};

function percent(value: number) {
  return (value * 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%';
}

export function GscAiPerformance({ siteId }: { siteId: string }) {
  const { tr } = useI18n();
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Skip transient mounts when switching sites or tabs.
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiFetch<Report>(
          `/v1/sites/${encodeURIComponent(siteId)}/gsc/ai-performance?window_days=7`,
          { signal, cache: 'no-store' }
        );
        if (!data?.overall || !data.generative_ai) throw new Error('Missing GSC totals');
        if (!signal.aborted) setReport(data);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [siteId, retry]);

  const title = tr('Google AI search performance', 'Google AI 搜索表现');
  if (!report) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--ink-secondary)]">
        <strong>{title}</strong>
        {failed ? (
          <>
            {tr('Search Console data unavailable.', '暂时无法获取 Search Console 数据。')}
            <button type="button" className="underline" onClick={() => { setFailed(false); setRetry(n => n + 1); }}>
              {tr('Retry', '重试')}
            </button>
          </>
        ) : tr('Loading…', '加载中…')}
      </div>
    );
  }

  const { overall, generative_ai: ai, daily, pages } = report;
  const peak = Math.max(1, ...daily.map(row => row.impressions));
  const metrics = [
    [tr('Web impressions', '网页总展示'), overall.impressions.toLocaleString()],
    [tr('AI impressions', 'AI 展示'), ai.impressions.toLocaleString()],
    [tr('AI share of web impressions', 'AI 展示占比'), overall.impressions ? percent(ai.impressions / overall.impressions) : '—'],
    [tr('AI clicks', 'AI 点击'), ai.clicks.toLocaleString()],
    [tr('AI CTR', 'AI 点击率'), ai.impressions ? percent(ai.ctr) : '—'],
  ];

  return (
    <section aria-label={title} className="space-y-3 rounded-md border border-[var(--border-hairline)] p-3.5 text-[12px] text-[var(--ink-muted)]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="text-[14px] font-semibold text-[var(--ink-primary)]">{title}</h3>
        <span>{report.start_date} – {report.end_date} PT</span>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="font-display tabular text-lg font-semibold text-[var(--ink-primary)]">{value}</dd>
          </div>
        ))}
      </dl>
      {ai.impressions > 0 ? (
        <>
          <div>
            <div>{tr('Daily AI impressions', '每日 AI 展示')}</div>
            <ol className="mt-1 grid grid-cols-7 gap-1 text-center text-[11px] tabular">
              {Array.from({ length: 7 }, (_, i) => {
                // Calendar dates are already PT. Do not shift them to the browser time zone.
                const date = new Date(Date.parse(report.start_date) + i * 86400000).toISOString().slice(0, 10);
                const row = daily.find(day => day.date === date);
                return (
                  <li key={date}>
                    <span>{row ? formatCompact(row.impressions) : '—'}</span>
                    <div className="my-1 flex h-9 items-end justify-center border-b border-[var(--border-hairline)]">
                      {row && <div className="w-3/5 max-w-16 rounded-t-sm bg-[var(--spec-crawler)]" style={{height: (100 * row.impressions / peak) + '%'}} />}
                    </div>
                    <time dateTime={date}>{date.slice(5).replace('-', '/')}</time>
                  </li>
                );
              })}
            </ol>
          </div>
          {pages.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
                {tr('Top AI pages', 'AI 展示页面')} ({pages.length})
              </summary>
              <table className="mt-2 w-full table-fixed text-right tabular max-sm:block">
                <thead className="max-sm:sr-only"><tr>
                  <th className="text-left">{tr('Page', '页面')}</th>
                  <th className="w-20">{tr('Impressions', '展示')}</th>
                  <th className="w-12">{tr('Clicks', '点击')}</th>
                  <th className="w-16">CTR</th>
                </tr></thead>
                <tbody className="max-sm:block">
                  {pages.map(row => (
                    <tr key={row.page} className="border-t border-[var(--border-hairline)] max-sm:grid max-sm:grid-cols-3 max-sm:pb-2 max-sm:text-left">
                      <td className="col-span-3 py-1.5 pr-1 text-left text-[var(--ink-secondary)] [overflow-wrap:anywhere]" title={row.page}>
                        {/^https?:\/\//i.test(row.page)
                          ? <a href={row.page} target="_blank" rel="noopener noreferrer" className="hover:underline">{row.page}</a>
                          : row.page}
                      </td>
                      <td><span className="block sm:hidden">{tr('Impressions', '展示')}</span>{row.impressions.toLocaleString()}</td>
                      <td><span className="block sm:hidden">{tr('Clicks', '点击')}</span>{row.clicks.toLocaleString()}</td>
                      <td><span className="block sm:hidden">CTR</span>{row.impressions ? percent(row.ctr) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1">{tr('URLs with parameters are omitted. Page counts may overlap.', '已隐藏带参数的网址。不同页面的展示可能重复。')}</p>
            </details>
          )}
        </>
      ) : <p>{tr('No AI impressions reported for this period.', '此期间没有报告 AI 展示。')}</p>}
      <p>{tr(
        'Web totals include AI features. Google reports no separate AI query or position data. A dash indicates unavailable data.',
        '网页总展示已含 AI 展示。Google 未单独提供 AI 搜索词或排名。横线表示暂无数据。'
      )}</p>
    </section>
  );
}
