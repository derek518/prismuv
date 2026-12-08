'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, GitCommitHorizontal, ShieldAlert } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { csvExportUrl, formatRelativeTime } from '@/lib/api';
import type { ErrorsResponse, PeriodKey } from '@/lib/types';

interface SiteErrorsTabProps {
  siteId: string;
  period: PeriodKey;
  errors: ErrorsResponse | null;
  onPatchErrorStatus: (errorId: number, status: 'open' | 'resolved' | 'ignored') => Promise<void>;
  onOpenPinRelease: () => void;
}

type ErrorFilter = 'all' | 'open' | 'resolved' | 'ignored';

function vitalColor(metric: 'lcp' | 'inp' | 'cls', val: number | null): string {
  if (val == null) return 'text-[var(--ink-primary)]';
  if (metric === 'lcp') return val <= 2500 ? 'text-[var(--spec-human)]' : val <= 4000 ? 'text-[var(--spec-suspect)]' : 'text-[var(--spec-bot)]';
  if (metric === 'inp') return val <= 200 ? 'text-[var(--spec-human)]' : val <= 500 ? 'text-[var(--spec-suspect)]' : 'text-[var(--spec-bot)]';
  return val <= 0.1 ? 'text-[var(--spec-human)]' : val <= 0.25 ? 'text-[var(--spec-suspect)]' : 'text-[var(--spec-bot)]';
}

export function SiteErrorsTab({
  siteId,
  period,
  errors,
  onPatchErrorStatus,
  onOpenPinRelease,
}: SiteErrorsTabProps) {
  const { lang, tr } = useI18n();
  const [filter, setFilter] = useState<ErrorFilter>('all');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionErr, setActionErr] = useState('');
  const [releaseSort, setReleaseSort] = useState<'latest' | 'samples'>('latest');

  const allErrors = errors?.errors || [];
  const counts = useMemo(
    () => ({
      all: allErrors.length,
      open: allErrors.filter((e) => e.status === 'open').length,
      resolved: allErrors.filter((e) => e.status === 'resolved').length,
      ignored: allErrors.filter((e) => e.status === 'ignored').length,
    }),
    [allErrors]
  );

  const visibleErrors = useMemo(
    () => (filter === 'all' ? allErrors : allErrors.filter((e) => e.status === filter)),
    [allErrors, filter]
  );

  const handleStatusChange = async (errorId: number, next: 'open' | 'resolved' | 'ignored') => {
    setBusyId(errorId);
    setActionErr('');
    try {
      await onPatchErrorStatus(errorId, next);
    } catch (e: unknown) {
      setActionErr(e instanceof Error ? e.message : tr('Failed to update error status', '更新报错状态失败'));
    } finally {
      setBusyId(null);
    }
  };

  const sortedReleases = useMemo(() => {
    const list = [...(errors?.vitals_by_release || [])];
    if (releaseSort === 'samples') {
      return list.sort((a, b) => b.samples - a.samples);
    }
    return list.sort((a, b) => {
      const ta = a.last_seen_at ? new Date(a.last_seen_at).getTime() : 0;
      const tb = b.last_seen_at ? new Date(b.last_seen_at).getTime() : 0;
      if (tb !== ta) return tb - ta;
      return b.samples - a.samples;
    });
  }, [errors?.vitals_by_release, releaseSort]);

  return (
    <div className="space-y-6">
      {/* Core Web Vitals P75 Summary */}
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-[15.5px] font-semibold">
              {tr('Core Web Vitals (P75 Across Verified Humans)', '核心网页性能 Core Web Vitals (P75)')}
            </h2>
            <p className="text-[12px] text-[var(--ink-secondary)]">
              {tr(
                'Good thresholds: LCP <= 2500ms · INP <= 200ms · CLS <= 0.1',
                'Google 良好基准线：LCP <= 2500ms · INP <= 200ms · CLS <= 0.1'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {counts.open === 0 && (
              <span className="rounded-full bg-[var(--spec-human-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--spec-human)]">
                {tr('0 Open Errors', '0 未解决报错')}
              </span>
            )}
            <button type="button" onClick={onOpenPinRelease} className="btn-secondary text-[12px]">
              <GitCommitHorizontal className="h-3.5 w-3.5 text-[var(--spec-crawler)]" />
              {tr('Pin Release Tag', '标注新发版')}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-[var(--border-hairline)]">
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[var(--ink-muted)]">LCP P75</div>
            <div className={`font-display tabular mt-1 text-[1.6rem] font-bold ${vitalColor('lcp', errors?.vitals.lcp_p75 ?? null)}`}>
              {errors?.vitals.lcp_p75 != null ? `${errors.vitals.lcp_p75} ms` : '—'}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[var(--ink-muted)]">INP P75</div>
            <div className={`font-display tabular mt-1 text-[1.6rem] font-bold ${vitalColor('inp', errors?.vitals.inp_p75 ?? null)}`}>
              {errors?.vitals.inp_p75 != null ? `${errors.vitals.inp_p75} ms` : '—'}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-[12px] text-[var(--ink-muted)]">CLS P75</div>
            <div className={`font-display tabular mt-1 text-[1.6rem] font-bold ${vitalColor('cls', errors?.vitals.cls_p75 ?? null)}`}>
              {errors?.vitals.cls_p75 != null ? errors.vitals.cls_p75 : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Vitals by Release Regression Table */}
      {sortedReleases.length > 0 && (
        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h2 className="text-[15.5px] font-semibold">
              {tr('Performance Regression by Release Tag', '各发版版本 P75 性能回归对照')}
            </h2>
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[11.5px]">
              {(
                [
                  ['latest', tr('Latest', '最新发版')],
                  ['samples', tr('Most Samples', '按样本量')],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setReleaseSort(k)}
                  className={`rounded px-2.5 py-1 font-medium ${
                    releaseSort === k ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">{tr('Release Tag', '发版标签')}</th>
                  <th className="px-3 py-2.5">{tr('Deployed', '最近观测')}</th>
                  <th className="px-3 py-2.5 text-right">{tr('Samples', '样本量')}</th>
                  <th className="px-3 py-2.5 text-right">LCP P75</th>
                  <th className="px-3 py-2.5 text-right">INP P75</th>
                  <th className="px-4 py-2.5 text-right">CLS P75</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {sortedReleases.map((rel) => (
                  <tr key={rel.release_tag}>
                    <td className="px-4 py-2.5 font-mono text-[12px] font-semibold text-[var(--spec-crawler)]">
                      {rel.release_tag}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] text-[var(--ink-muted)]">
                      {rel.last_seen_at ? formatRelativeTime(rel.last_seen_at, lang) : '—'}
                    </td>
                    <td className="tabular px-3 py-2.5 text-right font-mono">{rel.samples}</td>
                    <td className={`tabular px-3 py-2.5 text-right font-mono font-semibold ${vitalColor('lcp', rel.lcp_p75)}`}>
                      {rel.lcp_p75 != null ? `${rel.lcp_p75} ms` : '—'}
                    </td>
                    <td className={`tabular px-3 py-2.5 text-right font-mono font-semibold ${vitalColor('inp', rel.inp_p75)}`}>
                      {rel.inp_p75 != null ? `${rel.inp_p75} ms` : '—'}
                    </td>
                    <td className={`tabular px-4 py-2.5 text-right font-mono font-semibold ${vitalColor('cls', rel.cls_p75)}`}>
                      {rel.cls_p75 != null ? rel.cls_p75 : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Release-Grouped JS Exception Sentry */}
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[var(--spec-bot)]" />
            <h2 className="text-[15.5px] font-semibold">
              {tr('Release-Grouped JS Exception Sentry', '按发版聚类的前端 JS 异常捕获')}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[11.5px]">
              {(
                [
                  ['all', tr(`All (${counts.all})`, `全部 (${counts.all})`)],
                  ['open', tr(`Open (${counts.open})`, `待修 (${counts.open})`)],
                  ['resolved', tr(`Resolved (${counts.resolved})`, `已修复 (${counts.resolved})`)],
                  ['ignored', tr(`Ignored (${counts.ignored})`, `已忽略 (${counts.ignored})`)],
                ] as [ErrorFilter, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded px-2.5 py-1 font-medium ${
                    filter === k ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <a href={csvExportUrl(siteId, 'errors', period)} className="btn-secondary text-[12px]">
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
          </div>
        </div>

        {actionErr && (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--spec-bot-soft)] px-4 py-2 text-[12.5px] font-medium text-[var(--spec-bot)]">
            {actionErr}
          </div>
        )}

        <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
          {visibleErrors.length === 0 ? (
            <div className="p-6 text-center text-[var(--ink-muted)]">
              {allErrors.length === 0
                ? tr('Zero runtime JS errors captured.', '零前端运行报错，代码健壮度极佳。')
                : tr('No JS errors in this status filter.', '当前筛选状态下无异常报错。')}
            </div>
          ) : (
            visibleErrors.map((errItem) => {
              const isExpanded = expandedId === errItem.id;
              const loc =
                errItem.filename != null
                  ? `${errItem.filename}${errItem.lineno != null ? `:${errItem.lineno}` : ''}${errItem.colno != null ? `:${errItem.colno}` : ''}`
                  : '';
              return (
                <div key={errItem.id} className="px-4 py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--spec-crawler)]">
                          {errItem.release_tag}
                        </span>
                        <span className="font-mono text-[12px] text-[var(--ink-muted)]">{errItem.path}</span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            errItem.status === 'open'
                              ? 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
                              : errItem.status === 'resolved'
                              ? 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                              : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {errItem.status === 'open'
                            ? tr('OPEN', '待修')
                            : errItem.status === 'resolved'
                              ? tr('RESOLVED', '已修复')
                              : tr('IGNORED', '已忽略')}
                        </span>
                        {errItem.last_seen_at && (
                          <span className="text-[11px] text-[var(--ink-muted)]">
                            {formatRelativeTime(errItem.last_seen_at, lang)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : errItem.id)}
                        className="flex w-full items-center gap-2 text-left font-mono text-[12.5px] font-semibold text-[var(--ink-primary)] hover:text-[var(--spec-crawler)]"
                      >
                        <span className="break-words [overflow-wrap:anywhere]">{errItem.message}</span>
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="tabular font-mono text-[12px] font-semibold">{errItem.occurrences}x</span>
                      {errItem.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={busyId === errItem.id}
                          onClick={() => handleStatusChange(errItem.id, 'resolved')}
                          className="btn-secondary min-h-[34px] text-[12px]"
                        >
                          {tr('Resolve', '标记修复')}
                        </button>
                      )}
                      {errItem.status !== 'ignored' && (
                        <button
                          type="button"
                          disabled={busyId === errItem.id}
                          onClick={() => handleStatusChange(errItem.id, 'ignored')}
                          className="btn-secondary min-h-[34px] text-[12px]"
                        >
                          {tr('Ignore', '忽略')}
                        </button>
                      )}
                      {errItem.status !== 'open' && (
                        <button
                          type="button"
                          disabled={busyId === errItem.id}
                          onClick={() => handleStatusChange(errItem.id, 'open')}
                          className="btn-secondary min-h-[34px] text-[12px]"
                        >
                          {tr('Reopen', '重新打开')}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 space-y-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-[12px]">
                      <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11.5px] text-[var(--ink-secondary)]">
                        {loc && (
                          <span>
                            {tr('Source:', '源码位置:')} <strong className="text-[var(--ink-primary)]">{loc}</strong>
                          </span>
                        )}
                        {(errItem.browser || errItem.os) && (
                          <span>
                            {tr('Client:', '客户端:')} {errItem.browser || '—'} / {errItem.os || '—'}
                          </span>
                        )}
                        {errItem.first_seen_at && (
                          <span>
                            {tr('First seen:', '首次出现:')} {formatRelativeTime(errItem.first_seen_at, lang)}
                          </span>
                        )}
                      </div>
                      {errItem.stack ? (
                        <pre className="max-h-56 overflow-auto rounded bg-[#040A14] p-3 font-mono text-[11.5px] leading-relaxed text-[#D8EAE7]">
                          {errItem.stack}
                        </pre>
                      ) : (
                        <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                          {tr('No stacktrace string reported by browser runtime.', '浏览器运行时未附带堆栈文本。')}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
