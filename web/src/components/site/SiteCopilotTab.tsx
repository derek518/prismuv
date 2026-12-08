'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileCode2,
  Radar,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { ConfirmActionButton } from '@/components/ConfirmActionButton';
import { ReadyCopyPackCard } from '@/components/site/ReadyCopyPackCard';
import { apiFetch, formatRelativeTime } from '@/lib/api';
import { buildTaskReadyCopyPack, getObservationState, localizeTask, renderInlineCode } from '@/lib/localize-ui';
import { useI18n } from '@/components/I18nProvider';
import type {
  CopilotAssetsResponse,
  CopilotCurrentMetrics,
  CopilotTasksResponse,
  GrowthRefreshResponse,
  GrowthTaskRow,
  SiteConfig,
} from '@/lib/types';

interface SiteCopilotTabProps {
  site: SiteConfig;
  onTasksChanged?: (openCount: number, tasks?: GrowthTaskRow[]) => void;
}

type StatusFilter = 'all' | 'open' | 'applied' | 'dismissed';
type AssetTab = 'llms_txt' | 'llms_full_txt' | 'json_ld_faq' | 'json_ld_app' | 'ai_apply_prompt';

const PRIORITY_BADGE: Record<string, string> = {
  P0: 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]',
  P1: 'bg-amber-500/15 text-amber-400',
  P2: 'bg-[var(--spec-crawler-soft)] text-[var(--spec-crawler)]',
};

const CATEGORY_LABEL: Record<string, { en: string; zh: string }> = {
  sdk_health: { en: 'SDK Health', zh: 'SDK 链路健康' },
  geo_citability: { en: 'AI & GEO Citability', zh: 'AI 与 GEO 引用' },
  sitemap_geo: { en: 'Site-Wide Sitemap GEO', zh: '全站 Sitemap GEO 体检' },
  ai_citation_gap: { en: 'AI Citation Gap', zh: 'AI 回答引用缺口' },
  seo_quick_win: { en: 'GSC Quick Win', zh: 'GSC 排名冲刺' },
  content_gap: { en: 'Content & FAQ Gap', zh: '内容与 FAQ 缺口' },
  technical_error: { en: 'JS Error Fix', zh: 'JS 崩溃修复' },
  adguard_ivt: { en: 'AdGuard & IVT', zh: '广告防作弊' },
};

export function SiteCopilotTab({ site, onTasksChanged }: SiteCopilotTabProps) {
  const { lang, tr } = useI18n();
  const [tasks, setTasks] = useState<GrowthTaskRow[]>([]);
  const [summary, setSummary] = useState<CopilotTasksResponse['summary']>({
    total: 0,
    open: 0,
    p0_open: 0,
    applied: 0,
    dismissed: 0,
  });
  const [metrics, setMetrics] = useState<CopilotCurrentMetrics | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('open');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [generatingAssets, setGeneratingAssets] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [assets, setAssets] = useState<CopilotAssetsResponse | null>(null);
  const [assetTab, setAssetTab] = useState<AssetTab>('llms_txt');
  const [expandedSnippets, setExpandedSnippets] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState('');
  const [initialLoaded, setInitialLoaded] = useState(false);

  const syncSummary = useCallback(
    (nextSummary: CopilotTasksResponse['summary'], latestTasks?: GrowthTaskRow[]) => {
      setSummary(nextSummary);
      onTasksChanged?.(nextSummary.open, latestTasks);
    },
    [onTasksChanged]
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<CopilotTasksResponse>(`/v1/sites/${site.site_id}/copilot/tasks`);
      setTasks(res.tasks || []);
      syncSummary(res.summary, res.tasks || []);
      setMetrics(res.current_metrics);
      if (!initialLoaded) {
        if (res.summary.open === 0 && res.summary.applied > 0) {
          setFilter('applied');
        }
        setInitialLoaded(true);
      }
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : tr('Failed to load Copilot tasks', '加载增长任务失败'));
    } finally {
      setLoading(false);
    }
  }, [site.site_id, syncSummary, tr]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const copyText = (id: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  const handleScanGenerate = async () => {
    setScanning(true);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await apiFetch<GrowthRefreshResponse>(
        `/v1/sites/${site.site_id}/growth/refresh`,
        {
          method: 'POST',
          body: JSON.stringify({ include_install_check: true, max_paths: 12 }),
        }
      );
      setTasks(res.tasks || []);
      syncSummary(res.summary, res.tasks || []);
      setMetrics(res.current_metrics);
      if (!initialLoaded) {
        if (res.summary.open === 0 && res.summary.applied > 0) {
          setFilter('applied');
        }
        setInitialLoaded(true);
      }
      setNotice(
        tr(
          `Synced ${res.gsc_synced_rows} GSC queries, audited ${res.keywords_checked} keyword matches & refreshed ${res.generated_count} actionable recommendations.`,
          `已自动刷新 ${res.gsc_synced_rows} 条 GSC 词、核验 ${res.keywords_checked} 个页面匹配，并更新 ${res.generated_count} 条可执行增长工单。`
        )
      );
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : tr('Scan failed', '诊断生成失败'));
    } finally {
      setScanning(false);
    }
  };

  const handleGenerateAssets = async () => {
    setGeneratingAssets(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<CopilotAssetsResponse>(`/v1/sites/${site.site_id}/copilot/generate-assets`, {
        method: 'POST',
      });
      setAssets(res);
      setAssetTab('llms_txt');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : tr('Asset generation failed', '资产生成失败'));
    } finally {
      setGeneratingAssets(false);
    }
  };

  const handleStatusChange = async (task: GrowthTaskRow, nextStatus: 'open' | 'applied' | 'dismissed') => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ task: GrowthTaskRow; current_metrics: CopilotCurrentMetrics }>(
        `/v1/sites/${site.site_id}/copilot/tasks/${task.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            applied_release_tag: null,
          }),
        }
      );
      const nextTasks = tasks.map((t) => (t.id === task.id ? res.task : t));
      setTasks(nextTasks);
      setMetrics(res.current_metrics);
      syncSummary(
        {
          total: nextTasks.length,
          open: nextTasks.filter((t) => t.status === 'open').length,
          p0_open: nextTasks.filter((t) => t.status === 'open' && t.priority === 'P0').length,
          applied: nextTasks.filter((t) => t.status === 'applied').length,
          dismissed: nextTasks.filter((t) => t.status === 'dismissed').length,
        },
        nextTasks
      );
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : tr('Failed to update task', '状态更新失败'));
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/v1/sites/${site.site_id}/copilot/tasks/${taskId}`, { method: 'DELETE' });
      const nextTasks = tasks.filter((t) => t.id !== taskId);
      setTasks(nextTasks);
      syncSummary(
        {
          total: nextTasks.length,
          open: nextTasks.filter((t) => t.status === 'open').length,
          p0_open: nextTasks.filter((t) => t.status === 'open' && t.priority === 'P0').length,
          applied: nextTasks.filter((t) => t.status === 'applied').length,
          dismissed: nextTasks.filter((t) => t.status === 'dismissed').length,
        },
        nextTasks
      );
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : tr('Failed to delete task', '删除工单失败'));
    }
  };

  const filteredTasks = filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <div className="min-w-0 space-y-6">
      {/* Summary Header & Primary Actions */}
      <div className="panel min-w-0 overflow-hidden space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="space-y-1">
            <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">
              {tr('Growth Copilot & Autonomous Action Queue', '增长副驾 · SEO / GEO / SDK 自动优化工单队列')}
            </h2>
            <p className="max-w-[68ch] text-[12.5px] text-[var(--ink-secondary)]">
              {tr(
                'Turns live telemetry, SDK fail_open checks, GSC Quick Wins, PAA questions, and JS crashes into concrete copy-and-fix work orders with Before/After impact tracking.',
                '把真实流量、SDK 是否假活、GSC 排名冲刺词、Google 热门问题和前端报错直接浓缩成“照着改就行”的执行清单，并记录修改前后的指标变化。'
              )}
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleScanGenerate}
              disabled={scanning}
              className={summary.open > 0 ? 'btn-secondary text-[12.5px]' : 'btn-primary text-[12.5px]'}
            >
              <Radar className="h-3.5 w-3.5" />
              {scanning
                ? tr('Scanning & Building...', '全站体检生成中...')
                : tr('Scan & Generate Action Plan', '一键全站诊断并生成行动清单')}
            </button>
            <button
              type="button"
              onClick={handleGenerateAssets}
              disabled={generatingAssets}
              className="btn-secondary text-[12.5px]"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              {generatingAssets
                ? tr('Generating...', '生成中...')
                : tr('Generate llms.txt & JSON-LD', '生成 llms.txt 与 JSON-LD 资产')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Open Action Items', '待处理工单')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--ink-primary)]">
              {summary.open}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('P0 Urgent Fixes', 'P0 紧急阻断')}</div>
            <div
              className="font-display tabular mt-0.5 text-[1.45rem] font-bold"
              style={{ color: summary.p0_open > 0 ? 'var(--spec-bot)' : 'var(--spec-human)' }}
            >
              {summary.p0_open}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Applied & Tracking', '已应用并追踪增量')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
              {summary.applied}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Latest GEO Score', '最新 GEO 评分')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
              {metrics?.geo_score != null ? `${metrics.geo_score}/100` : '—'}
            </div>
          </div>
        </div>

        {notice && (
          <div className="rounded-md border border-emerald-500/30 bg-[var(--spec-human-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-human)]">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-md border border-rose-500/30 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-bot)]">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Deployable GEO / Schema Assets Studio */}
      {assets && (
        <div className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3">
            <div>
              <h3 className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                {tr('Ready-to-Deploy GEO & Structured Data Assets', '可直接复制部署的 llms.txt 与 JSON-LD 结构化代码')}
              </h3>
              <p className="text-[12px] text-[var(--ink-muted)]">
                {tr(
                  `Grounded in ${assets.source_counts.keywords} keywords, ${assets.source_counts.paa_questions} FAQ items & ${assets.source_counts.pages} pages for ${assets.domain}.`,
                  `基于 ${assets.domain} 的 ${assets.source_counts.keywords} 个关键词、${assets.source_counts.paa_questions} 条问答与 ${assets.source_counts.pages} 个真实页面自动生成。`
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(`asset-${assetTab}`, assets[assetTab] || '')}
              className="btn-primary text-[12px]"
            >
              {copiedId === `asset-${assetTab}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedId === `asset-${assetTab}` ? tr('Copied', '已复制') : tr('Copy Asset', '复制当前文件')}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] px-4 py-2.5">
            {(
              [
                ['llms_txt', 'public/llms.txt'],
                ['llms_full_txt', 'public/llms-full.txt'],
                ['json_ld_faq', 'FAQPage JSON-LD'],
                ['json_ld_app', 'SoftwareApplication JSON-LD'],
                ['ai_apply_prompt', tr('One-Shot AI Prompt', 'AI 自动应用提示词')],
              ] as [AssetTab, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAssetTab(k)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  assetTab === k
                    ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <pre className="max-h-[340px] overflow-auto bg-[#040A14] p-4 font-mono text-[12px] leading-relaxed text-[#D8EAE7]">
            {assets[assetTab] || ''}
          </pre>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex max-w-full flex-wrap gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 text-[12px]">
          {(
            [
              ['open', tr(`Open (${summary.open})`, `待办 (${summary.open})`)],
              ['applied', tr(`Applied (${summary.applied})`, `已应用 (${summary.applied})`)],
              ['all', tr(`All (${summary.total})`, `全部 (${summary.total})`)],
              ['dismissed', tr(`Dismissed (${summary.dismissed})`, `已忽略 (${summary.dismissed})`)],
            ] as [StatusFilter, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                filter === k ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Recommendations Queue */}
      {loading ? (
        <div className="panel p-8 text-center text-[13px] text-[var(--ink-muted)]">
          {tr('Loading Growth Copilot tasks...', '正在加载增长工单...')}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="panel space-y-3 p-8 text-center">
          <div className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
            {tasks.length === 0
              ? tr('No optimization tasks generated yet', '尚未扫描生成优化工单')
              : tr('No tasks in this status filter', '当前筛选状态暂无工单')}
          </div>
          <p className="mx-auto max-w-md text-[12.5px] text-[var(--ink-secondary)]">
            {tr(
              'Click "Scan & Generate Action Plan" above to inspect live SDK delivery, GEO citability, GSC quick wins, keyword gaps, and JS runtime errors.',
              '点击上方“一键全站诊断并生成行动清单”，系统将立刻核验 SDK 真活状态、GEO 评分、GSC 排名机会词、内容缺口及线上 JS 报错。'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTasks.map((task, idx) => {
            const catMeta = CATEGORY_LABEL[task.category] || { en: task.category, zh: task.category };
            const loc = localizeTask(task, lang);
            const snippetOpen = Boolean(expandedSnippets[task.id]);
            const copyPackOpen = Boolean(expandedSnippets[`copy:${task.id}`]);
            const copyPack = task.status === 'open' ? buildTaskReadyCopyPack(task, site, lang) : null;
            const isApplied = task.status === 'applied';
            const delta = task.impact_delta;
            const obsState = isApplied ? getObservationState(task.applied_at, lang) : { isCoolingDown: false, label: '' };
            return (
              <article key={task.id} className="panel min-w-0 overflow-hidden space-y-3.5 p-4 sm:p-5">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                      <span
                        className={`rounded px-2 py-0.5 font-mono font-bold ${
                          PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.P1
                        }`}
                      >
                        {task.priority}
                      </span>
                      <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 font-medium text-[var(--ink-secondary)]">
                        {lang === 'zh' ? catMeta.zh : catMeta.en}
                      </span>
                      <span className="max-w-full break-all font-mono text-[var(--ink-muted)]">{task.target_path}</span>
                      {task.status !== 'open' && (
                        <span
                          className={`rounded px-2 py-0.5 font-semibold uppercase ${
                            isApplied
                              ? 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                              : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {isApplied ? tr('APPLIED', '已应用') : tr('DISMISSED', '已忽略')}
                        </span>
                      )}
                    </div>
                    <h3 className="break-words [overflow-wrap:anywhere] text-[15.5px] font-semibold text-[var(--ink-primary)]">
                      {renderInlineCode(loc.title)}
                    </h3>
                    <p className="break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                      {renderInlineCode(loc.summary)}
                    </p>
                    {loc.expectedImpact && (
                      <div className="break-words [overflow-wrap:anywhere] text-[12px] font-medium text-[var(--spec-human)]">
                        {tr('Expected impact:', '预期收益：')} {loc.expectedImpact}
                      </div>
                    )}
                  </div>

                  <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
                    {copyPack ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSnippets((prev) => ({ ...prev, [`copy:${task.id}`]: !prev[`copy:${task.id}`] }))
                        }
                        className={
                          idx === 0
                            ? 'btn-primary text-[12px]'
                            : 'inline-flex items-center gap-1.5 rounded-md border border-[var(--spec-human)]/45 bg-[var(--spec-human-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--spec-human)] transition-colors hover:bg-[var(--spec-human-soft)]/80'
                        }
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {copyPackOpen
                          ? tr('Hide Copy Pack', '收起直接文案')
                          : tr('Get Ready Copy', '查看免代码文案')}
                      </button>
                    ) : (
                      task.ai_prompt && (
                        <button
                          type="button"
                          onClick={() => copyText(`prompt-${task.id}`, task.ai_prompt)}
                          className="btn-secondary text-[12px]"
                        >
                          {copiedId === `prompt-${task.id}` ? (
                            <Check className="h-3.5 w-3.5 text-[var(--spec-human)]" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-[var(--spec-human)]" />
                          )}
                          {copiedId === `prompt-${task.id}`
                            ? tr('Copied Prompt', '已复制指令')
                            : tr('Copy AI Fix Prompt', '复制给 AI 自动修')}
                        </button>
                      )
                    )}

                    {task.status === 'open' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleStatusChange(task, 'applied')}
                          className="btn-secondary text-[12px]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--spec-human)]" />
                          {tr('Mark Applied', '标记已修改')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStatusChange(task, 'dismissed')}
                          className="btn-secondary text-[12px]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          {tr('Dismiss', '忽略')}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(task, 'open')}
                        className="btn-secondary text-[12px]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {tr('Reopen', '恢复待办')}
                      </button>
                    )}

                    <ConfirmActionButton
                      compact
                      ariaLabel={tr(`Delete task ${task.title}`, `删除工单 ${task.title}`)}
                      confirmLabel={tr('Confirm?', '确认?')}
                      onConfirm={() => handleDeleteTask(task.id)}
                    />
                  </div>
                </div>

                {/* Expandable Ready-to-Paste CMS Copy + Developer AI Prompt */}
                {copyPackOpen && copyPack && (
                  <ReadyCopyPackCard pack={copyPack} aiPrompt={task.ai_prompt} />
                )}

                {/* Action Steps */}
                {loc.steps.length > 0 && (
                  <ul className="space-y-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 py-3 text-[12.5px] text-[var(--ink-secondary)]">
                    {loc.steps.map((step, i) => (
                      <li key={i} className="flex min-w-0 items-start gap-2">
                        <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--spec-human)]">{i + 1}.</span>
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{renderInlineCode(step)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Collapsible Code Snippet */}
                {task.code_snippet && (
                  <div className="rounded-md border border-[var(--border-hairline)] overflow-hidden">
                    <div className="flex items-center justify-between bg-[var(--bg-inset)] px-3.5 py-2 text-[12px]">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSnippets((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                        }
                        className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]"
                      >
                        {snippetOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        {snippetOpen
                          ? tr('Hide Ready-to-Paste Snippet', '收起可直接粘贴代码')
                          : tr('Show Ready-to-Paste Snippet', '展开可直接粘贴代码')}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(`snip-${task.id}`, task.code_snippet)}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      >
                        {copiedId === `snip-${task.id}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedId === `snip-${task.id}` ? tr('Copied', '已复制') : tr('Copy Snippet', '复制代码')}
                      </button>
                    </div>
                    {snippetOpen && (
                      <pre className="max-h-[260px] overflow-auto bg-[#040A14] p-3.5 font-mono text-[11.5px] leading-relaxed text-[#D8EAE7]">
                        {task.code_snippet}
                      </pre>
                    )}
                  </div>
                )}

                {/* Before vs Now Impact Tracking for Applied Tasks */}
                {isApplied && task.baseline_metrics && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-emerald-500/25 bg-[var(--spec-human-soft)] px-3.5 py-2 text-[12px]">
                    <span className="font-semibold text-[var(--spec-human)]">
                      {tr('Applied', '已执行')} {formatRelativeTime(task.applied_at, lang)}
                      {task.applied_release_tag ? ` (${task.applied_release_tag})` : ''}
                    </span>
                    {obsState.isCoolingDown ? (
                      <span className="text-[12px] text-[var(--ink-secondary)]">{obsState.label}</span>
                    ) : (
                      <>
                        <span className="tabular font-mono text-[var(--ink-secondary)]">
                          Clean UV: {task.baseline_metrics.clean_uv ?? 0} → {metrics?.clean_uv ?? 0}
                          {delta ? ` (${delta.clean_uv_delta >= 0 ? '+' : ''}${delta.clean_uv_delta})` : ''}
                        </span>
                        <span className="tabular font-mono text-[var(--ink-secondary)]">
                          Conv: {task.baseline_metrics.conversion_rate ?? 0}% → {metrics?.conversion_rate ?? 0}%
                          {delta ? ` (${delta.conversion_rate_delta >= 0 ? '+' : ''}${delta.conversion_rate_delta}%)` : ''}
                        </span>
                        {task.baseline_metrics.geo_score != null && metrics?.geo_score != null && (
                          <span className="tabular font-mono text-[var(--ink-secondary)]">
                            GEO: {task.baseline_metrics.geo_score} → {metrics.geo_score}
                            {delta?.geo_score_delta != null
                              ? ` (${delta.geo_score_delta >= 0 ? '+' : ''}${delta.geo_score_delta})`
                              : ''}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
