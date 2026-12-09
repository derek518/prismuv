'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Globe2, Layers, Send } from 'lucide-react';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import { useI18n } from '@/components/I18nProvider';
import type { SiteConfig, SitemapGeoRunRecord } from '@/lib/types';

interface SitemapAuditPanelProps {
  site: SiteConfig;
  onCoachRefresh?: () => void;
}

type PageFilter = 'all' | 'needs_fix' | 'missing_schema' | 'thin_ssr' | 'dup_meta';

function scoreBadgeClass(score: number): string {
  if (score >= 80) return 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]';
  if (score >= 55) return 'bg-[var(--spec-suspect-soft)] text-[var(--spec-suspect)]';
  return 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]';
}

export function SitemapAuditPanel({ site, onCoachRefresh }: SitemapAuditPanelProps) {
  const { lang, tr } = useI18n();
  const defaultDomain = site.domains[0] || '';
  const [sitemapUrl, setSitemapUrl] = useState(defaultDomain ? `https://${defaultDomain}/sitemap.xml` : '');
  const [maxPages, setMaxPages] = useState(20);
  const [runs, setRuns] = useState<SitemapGeoRunRecord[]>([]);
  const [selectedRunId, setSelectedRunId] = useState('');
  const [filter, setFilter] = useState<PageFilter>('all');
  const [showCleanTable, setShowCleanTable] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pushingIndexNow, setPushingIndexNow] = useState(false);
  const [indexNowNotice, setIndexNowNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleIndexNowPush = async () => {
    setPushingIndexNow(true);
    setIndexNowNotice('');
    setErrorMsg('');
    try {
      const targetUrls = (activeRun?.pages || [])
        .map((p) => p.url)
        .filter(Boolean)
        .slice(0, 100);
      const res = await apiFetch<{
        status_code?: number;
        submitted_count?: number;
        submitted?: number;
        accepted?: boolean;
        host?: string;
      }>(`/v1/sites/${site.site_id}/indexnow/submit`, {
        method: 'POST',
        body: JSON.stringify({ urls: targetUrls }),
      });
      const count = res.submitted_count ?? res.submitted ?? targetUrls.length;
      onCoachRefresh?.();
      setIndexNowNotice(
        tr(
          `IndexNow pushed ${count} URL(s) · HTTP ${res.status_code ?? 200} (${res.accepted === false ? 'pending' : 'accepted'}).`,
          `已推送 ${count} 个 URL 至 IndexNow（HTTP ${res.status_code ?? 200} · ${res.accepted === false ? '待确认' : '已受理'}）。`
        )
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : tr('IndexNow submission failed', 'IndexNow 推送失败'));
    } finally {
      setPushingIndexNow(false);
    }
  };

  useEffect(() => {
    setSitemapUrl(defaultDomain ? `https://${defaultDomain}/sitemap.xml` : '');
    apiFetch<{ runs: SitemapGeoRunRecord[] }>(`/v1/sites/${site.site_id}/geo/sitemap-audits?limit=10`)
      .then((res) => {
        const list = res.runs || [];
        setRuns(list);
        if (list.length > 0) {
          setSelectedRunId(list[0].id);
          const hasIssues = (list[0].pages || []).some((p) => p.score < 80);
          setFilter(hasIssues ? 'needs_fix' : 'all');
          setShowCleanTable(false);
        }
      })
      .catch((err: unknown) => {
        setErrorMsg(err instanceof Error ? err.message : tr('Failed to load sitemap GEO history', '加载 Sitemap 体检历史记录失败'));
      });
  }, [site.site_id, defaultDomain]);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanning(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<{ run: SitemapGeoRunRecord }>(`/v1/sites/${site.site_id}/geo/audit-sitemap`, {
        method: 'POST',
        body: JSON.stringify({
          sitemap_url: sitemapUrl.trim() || undefined,
          max_pages: maxPages,
        }),
      });
      setRuns((prev) => [res.run, ...prev]);
      setSelectedRunId(res.run.id);
      onCoachRefresh?.();
      const hasIssues = (res.run.pages || []).some((p) => p.score < 80);
      setFilter(hasIssues ? 'needs_fix' : 'all');
      setShowCleanTable(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : tr('Sitemap scan failed', '全站扫描失败'));
    } finally {
      setScanning(false);
    }
  };

  const activeRun = runs.find((r) => r.id === selectedRunId) || runs[0] || null;
  const pages = activeRun?.pages || [];
  const issuePages = pages.filter((p) => p.score < 90 || (p.issues && p.issues.length > 0));
  const filteredPages = pages.filter((p) => {
    if (filter === 'needs_fix') return p.score < 80;
    if (filter === 'missing_schema') return p.issues.includes('missing_json_ld');
    if (filter === 'thin_ssr') return p.issues.includes('thin_ssr');
    if (filter === 'dup_meta') return p.issues.includes('duplicate_meta') || p.issues.includes('duplicate_title');
    return true;
  });

  return (
    <section className="panel space-y-5 overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-[16px] font-semibold">
            <Layers className="h-4 w-4 text-[var(--spec-crawler)]" />
            {tr('Site-Wide /sitemap.xml Batch GEO Audit', '全站 Sitemap 批量 GEO 体检与最差页面排行')}
          </h2>
          <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
            {tr(
              'Recursively crawls sitemap.xml, scores up to 50 inner pages on SSR word depth, JSON-LD, titles/descriptions & cross-page duplicates, and powers full-site llms-full.txt.',
              '递归解析 sitemap.xml 并发巡检内页，按 SSR 正文厚度、JSON-LD 结构化数据、跨页重复 Title/Meta 找出整站短板，并支撑一键生成 llms-full.txt。'
            )}
          </p>
          <p className="mt-1 text-[11.5px] font-medium text-[var(--spec-human)]">
            {tr(
              'Autopilot hosted: Runs free weekly Sitemap scans and automatically pings IndexNow when new URLs appear ($0). Or click below right after deploying.',
              '已接入全自动托管：每周免费自动扫描全站 Sitemap 并在发现新页面时推送 IndexNow（$0）；刚发完版也可随时点下方立刻重扫。'
            )}
          </p>
        </div>
        {activeRun && (
          <div className="text-right">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {tr('Avg Page GEO', '全站平均 GEO')}
            </div>
            <div className="font-display tabular text-[1.9rem] font-bold leading-none text-[var(--spec-crawler)]">
              {activeRun.avg_score}
              <span className="text-[12.5px] font-normal text-[var(--ink-muted)]">/100</span>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleScan} className="flex flex-wrap items-center gap-2.5">
        <input
          value={sitemapUrl}
          onChange={(e) => setSitemapUrl(e.target.value)}
          placeholder={defaultDomain ? `https://${defaultDomain}/sitemap.xml` : 'https://example.com/sitemap.xml'}
          aria-label={tr('Sitemap URL', 'Sitemap 地址')}
          className="min-h-[40px] min-w-[230px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12.5px]"
        />
        <select
          aria-label={tr('Max pages to scan', '最大扫描页数')}
          value={maxPages}
          onChange={(e) => setMaxPages(Number(e.target.value))}
          className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12px]"
        >
          <option value={10}>{tr('10 pages', '最多 10 页')}</option>
          <option value={20}>{tr('20 pages', '最多 20 页')}</option>
          <option value={35}>{tr('35 pages', '最多 35 页')}</option>
          <option value={50}>{tr('50 pages', '最多 50 页')}</option>
        </select>
        <button type="submit" disabled={scanning} className="btn-primary min-h-[40px] text-[12.5px]">
          <Globe2 className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? tr('Crawling Sitemap...', '批量巡检中...') : tr('Scan Entire Sitemap', '扫描全站 Sitemap')}
        </button>
        <button
          type="button"
          disabled={pushingIndexNow}
          onClick={handleIndexNowPush}
          className="btn-secondary min-h-[40px] text-[12.5px]"
          title={tr('Push discovered sitemap URLs to Bing/Yandex IndexNow', '将站点地图 URL 推送至 Bing/Yandex IndexNow')}
        >
          <Send className={`h-3.5 w-3.5 ${pushingIndexNow ? 'animate-pulse' : ''}`} />
          {pushingIndexNow ? tr('Pushing...', '推送中...') : tr('Push to IndexNow', '推送 IndexNow')}
        </button>
        {runs.length > 1 && (
          <select
            aria-label={tr('Select historical sitemap run', '历史扫描记录')}
            value={activeRun?.id || ''}
            onChange={(e) => setSelectedRunId(e.target.value)}
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12px]"
          >
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {tr(`${r.pages_audited} pages`, `${r.pages_audited} 页`)} · {r.avg_score}/100 ({r.created_at ? formatRelativeTime(r.created_at, lang) : ''})
              </option>
            ))}
          </select>
        )}
      </form>

      {indexNowNotice && (
        <div className="rounded-md border border-emerald-500/30 bg-[var(--spec-human-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-human)]">
          {indexNowNotice}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-md border border-rose-500/30 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-bot)]">
          {errorMsg}
        </div>
      )}

      {!activeRun ? (
        <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-6 text-center text-[13px] text-[var(--ink-muted)]">
          {tr(
            'No site-wide sitemap scan run yet. Click "Scan Entire Sitemap" to audit all tool and landing pages in one batch.',
            '尚未运行全站 Sitemap 巡检；点击上方「扫描全站 Sitemap」，即可一次性诊断内页结构化数据、字数密度与重复 Meta。'
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            <div className="p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">{tr('Audited / Discovered', '已检 / 发现 URL')}</div>
              <div className="font-display tabular mt-0.5 text-[1.25rem] font-bold">
                {activeRun.pages_audited}
                <span className="text-[12px] font-normal text-[var(--ink-muted)]">/{activeRun.total_discovered}</span>
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">{tr('Missing JSON-LD', '缺失 JSON-LD')}</div>
              <div
                className="font-display tabular mt-0.5 text-[1.25rem] font-bold"
                style={{ color: activeRun.missing_schema_count > 0 ? 'var(--spec-bot)' : 'var(--spec-human)' }}
              >
                {activeRun.missing_schema_count}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">{tr('Thin SSR (<150w)', '内容偏薄 (<150词)')}</div>
              <div
                className="font-display tabular mt-0.5 text-[1.25rem] font-bold"
                style={{ color: activeRun.thin_ssr_count > 0 ? 'var(--spec-suspect)' : 'var(--spec-human)' }}
              >
                {activeRun.thin_ssr_count}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">{tr('Duplicate Title/Meta', '重复 Title / Meta')}</div>
              <div
                className="font-display tabular mt-0.5 text-[1.25rem] font-bold"
                style={{
                  color:
                    activeRun.duplicate_titles_count + activeRun.duplicate_metas_count > 0
                      ? 'var(--spec-bot)'
                      : 'var(--spec-human)',
                }}
              >
                {activeRun.duplicate_titles_count}/{activeRun.duplicate_metas_count}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[var(--ink-muted)]">{tr('Failed / Non-HTML', '异常页 / 非HTML跳过')}</div>
              <div className="font-display tabular mt-0.5 text-[1.25rem] font-bold text-[var(--ink-secondary)]">
                {activeRun.failed_pages} / {activeRun.skipped_non_html}
              </div>
            </div>
          </div>

          {issuePages.length === 0 && pages.length > 0 && !showCleanTable ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/25 bg-[var(--spec-human-soft)]/50 px-4 py-3.5 text-[13px]">
              <div className="flex items-center gap-2 font-medium text-[var(--spec-human)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {tr(
                    `All ${pages.length}/${pages.length} audited pages scored >= 90/100 (avg ${activeRun.avg_score}/100) with zero missing SEO/Schema items.`,
                    `全站 ${pages.length}/${pages.length} 个已检页面全部达标（均分 ${activeRun.avg_score}/100），暂无缺项或需要修补的页面。`
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCleanTable(true)}
                className="btn-secondary shrink-0 text-[12px]"
              >
                {tr(`Expand All ${pages.length} Pages`, `展开全部 ${pages.length} 页明细`)}
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', tr(`All (${pages.length})`, `全部 (${pages.length})`)],
                      ['needs_fix', tr('Needs Fix (<80)', '待优化 (<80分)')],
                      ['missing_schema', tr('Missing Schema', '缺 JSON-LD')],
                      ['thin_ssr', tr('Thin SSR', '字数偏薄')],
                      ['dup_meta', tr('Duplicates', '重复 Title/Meta')],
                    ] as [PageFilter, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFilter(k)}
                      className={`rounded-md px-3 py-1 font-medium transition-colors ${
                        filter === k
                          ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {issuePages.length === 0 && showCleanTable && (
                  <button
                    type="button"
                    onClick={() => setShowCleanTable(false)}
                    className="inline-flex items-center gap-1 text-[12px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    {tr('Collapse Clean Table', '收起全绿列表')}
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">{tr('Page Path & Title (Worst First)', '页面路径与标题 (按分数从低到高)')}</th>
                  <th className="px-3 py-2.5 text-center">GEO</th>
                  <th className="px-3 py-2.5 text-right">{tr('SSR Words', 'SSR 字数')}</th>
                  <th className="px-3 py-2.5">Schema</th>
                  <th className="px-3 py-2.5">{tr('Detected Issues', '诊断问题项')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredPages.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                      {tr('No pages match this filter.', '当前筛选条件下没有匹配页面。')}
                    </td>
                  </tr>
                ) : (
                  filteredPages.map((pg) => (
                    <tr key={pg.url} className="hover:bg-[var(--bg-inset)]/40">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-semibold text-[var(--ink-primary)]">{pg.path}</div>
                        <div className="line-clamp-1 text-[11.5px] text-[var(--ink-muted)]">
                          {pg.title || tr('(missing <title>)', '(缺少标题)')}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`rounded px-2 py-0.5 font-mono text-[11.5px] font-bold ${scoreBadgeClass(pg.score)}`}>
                          {pg.score}
                        </span>
                      </td>
                      <td className="tabular px-3 py-2.5 text-right font-mono">{formatCompact(pg.word_count)}</td>
                      <td className="px-3 py-2.5">
                        {pg.schema_types.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {pg.schema_types.slice(0, 3).map((t) => (
                              <span key={t} className="rounded bg-[var(--spec-crawler-soft)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--spec-crawler)]">
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-[var(--spec-bot)]">None</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {pg.issues.length === 0 ? (
                          <span className="rounded bg-[var(--spec-human-soft)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--spec-human)]">
                            CLEAN
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {pg.issues.map((iss) => (
                              <span
                                key={iss}
                                className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--spec-suspect)]"
                              >
                                {iss}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
