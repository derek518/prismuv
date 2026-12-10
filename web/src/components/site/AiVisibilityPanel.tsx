'use client';

import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { ConfirmActionButton } from '@/components/ConfirmActionButton';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import { formatEngineLabel, isSearchEngineNoiseDomain } from '@/lib/localize-ui';
import { useI18n } from '@/components/I18nProvider';
import type { AiVisibilitySummaryResponse, SiteConfig } from '@/lib/types';

interface AiVisibilityPanelProps {
  site: SiteConfig;
  onCoachRefresh?: () => void;
}

export function AiVisibilityPanel({ site, onCoachRefresh }: AiVisibilityPanelProps) {
  const { lang, tr } = useI18n();
  const [summary, setSummary] = useState<AiVisibilitySummaryResponse | null>(null);
  const [promptInput, setPromptInput] = useState('');
  const [engine, setEngine] = useState<'auto' | 'google_ai_overview' | 'chatgpt_web_search' | 'serper_serp' | 'perplexity_sonar'>('auto');
  const [forceRefresh, setForceRefresh] = useState(false);
  const [busy, setBusy] = useState<'' | 'seed' | 'add' | 'check'>('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedId, setExpandedId] = useState<string>('');

  const loadSummary = async () => {
    try {
      const res = await apiFetch<AiVisibilitySummaryResponse>(`/v1/sites/${site.site_id}/ai-visibility/summary?days=30`);
      setSummary(res);
      setErrorMsg('');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Failed to load AI citation monitor', '加载 AI 引用监测数据失败')
      );
    }
  };

  useEffect(() => {
    loadSummary();
  }, [site.site_id]);

  const handleAutoSeed = async () => {
    setBusy('seed');
    setNotice('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ seeded: number; summary: AiVisibilitySummaryResponse }>(
        `/v1/sites/${site.site_id}/ai-visibility/auto-seed`,
        { method: 'POST' }
      );
      setSummary(res.summary);
      onCoachRefresh?.();
      setNotice(
        tr(
          `Seeded ${res.seeded} buyer prompts grounded in your tracked keywords and domain.`,
          `已根据当前站点关键词与品牌自动生成 ${res.seeded} 个 AI 高意图评测问题。`
        )
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : tr('Auto-seed failed', '自动生成失败'));
    } finally {
      setBusy('');
    }
  };

  const handleAddPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;
    setBusy('add');
    setNotice('');
    setErrorMsg('');
    try {
      const res = await apiFetch<AiVisibilitySummaryResponse>(`/v1/sites/${site.site_id}/ai-visibility/prompts`, {
        method: 'POST',
        body: JSON.stringify({ prompt: promptInput.trim() }),
      });
      setSummary(res);
      setPromptInput('');
      onCoachRefresh?.();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : tr('Failed to add prompt', '添加监测问题失败'));
    } finally {
      setBusy('');
    }
  };

  const handleRunCheck = async (monitorIds?: string[]) => {
    setBusy('check');
    setNotice('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        checked: number;
        cached_skipped?: number;
        global_cache_hits?: number;
        cost_usd?: number;
        summary: AiVisibilitySummaryResponse;
      }>(
        `/v1/sites/${site.site_id}/ai-visibility/check`,
        {
          method: 'POST',
          body: JSON.stringify({
            monitor_ids: monitorIds || [],
            limit: monitorIds?.length ? monitorIds.length : 5,
            engine,
            force_refresh: forceRefresh,
          }),
        }
      );
      setSummary(res.summary);
      onCoachRefresh?.();
      const cached = res.cached_skipped || 0;
      const gHits = res.global_cache_hits || 0;
      const costSuffix = res.cost_usd && res.cost_usd > 0 ? ` ($${res.cost_usd.toFixed(4)})` : '';
      const globalNote = gHits > 0
        ? tr(` (${gHits} matched 24h global cross-site cache at $0 cost)`, `（其中 ${gHits} 条直接命中 24h 全平台共享缓存，$0 零扣费）`)
        : '';
      if (res.checked === 0 && cached > 0) {
        setNotice(
          tr(
            `Reused ${cached} fresh result(s) cached within 24h ($0 cost). Enable Force Refresh to re-probe.`,
            `已直接复用 ${cached} 条 24 小时内缓存结果（本次 $0 成本）；如需立即重查请勾选「强制刷新」。`
          )
        );
      } else if (cached > 0) {
        setNotice(
          tr(
            `Ran ${res.checked} live AI Answer check(s)${costSuffix}${globalNote} (${cached} site-cached skipped).`,
            `已完成 ${res.checked} 次 AI 引用检测${costSuffix}${globalNote}（跳过 ${cached} 条本站点 24h 缓存词）。`
          )
        );
      } else {
        setNotice(
          tr(
            `Ran ${res.checked} live AI Answer & citation check(s)${costSuffix}${globalNote}.`,
            `已完成 ${res.checked} 次 AI 回答引用检测与竞品源抓取${costSuffix}${globalNote}。`
          )
        );
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : tr('AI citation check failed', '引用检测失败'));
    } finally {
      setBusy('');
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/v1/sites/${site.site_id}/ai-visibility/prompts/${id}`, { method: 'DELETE' });
    await loadSummary();
  };

  const prompts = summary?.prompts || [];
  const engines = summary?.engines || {
    google_ai_overview: false,
    google_ai_overview_provider: 'none',
    chatgpt_web_search: false,
    serper_serp: false,
    perplexity_sonar: false,
  };
  const aioProvLabel =
    engines.google_ai_overview_provider === 'dataforseo' ||
    engines.google_ai_overview_provider === 'serper'
      ? tr('Active', '已就绪')
      : tr('Off', '未开启');
  const quotas = summary?.quotas;
  const chatgptLocked = Boolean(quotas && !quotas.is_admin && quotas.chatgpt_limit_month === 0);

  const visibleCompetitors = (summary?.top_competitors || []).filter((c) => !isSearchEngineNoiseDomain(c.domain));
  const visibleThirdParty = summary?.top_third_party_sources || [];
  const hasAnyOrganicRank = prompts.some((m) => m.last_organic_rank != null);

  return (
    <section className="panel space-y-5 overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h2 className="flex items-center gap-2 text-[16px] font-semibold">
            <Bot className="h-4 w-4 text-[var(--spec-human)]" />
            {tr('AI Answer Citation & Share-of-Voice Tracker', 'AI 回答引用率与声量占有率追踪 (Google AI Overview / ChatGPT)')}
          </h2>
          <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
            {tr(
              'Probes live Google AI Overviews and ChatGPT Web Search to track brand citations, competitors, and Reddit/G2/GitHub authority sources.',
              '实时探测 Google AI Overview 与 ChatGPT 联网搜索中的品牌提及、域名直链引用、竞品分布及 Reddit/G2/GitHub 高权重信源。'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <span
            className={`rounded px-2 py-0.5 ${
              engines.google_ai_overview
                ? 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
            }`}
          >
            Google AI Overview: {aioProvLabel}
          </span>
          <span
            className={`rounded px-2 py-0.5 ${
              engines.chatgpt_web_search
                ? 'bg-[var(--spec-crawler-soft)] text-[var(--spec-crawler)]'
                : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
            }`}
          >
            ChatGPT Web: {engines.chatgpt_web_search ? tr('Active', '已就绪') : tr('Off', '未开启')}
          </span>
          {engines.perplexity_sonar && (
            <span className="rounded bg-[var(--spec-crawler-soft)] px-2 py-0.5 text-[var(--spec-crawler)]">
              Perplexity: {tr('Active', '已就绪')}
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-3.5">
          <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Brand Mention Rate', 'AI 品牌提及率')}</div>
          <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
            {summary ? `${summary.mention_rate_pct}%` : '—'}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)]">
            {summary ? `${summary.mentioned_prompts}/${summary.checked_prompts} ${tr('checked', '已测')}` : ''}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Domain Citation Rate', '域名直链引用率')}</div>
          <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
            {summary ? `${summary.citation_rate_pct}%` : '—'}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)]">
            {summary
              ? `${summary.cited_prompts} ${tr('cited', '获直链')} · ${summary.ai_answer_prompts} ${tr('w/ AI box', '含AI摘要')}`
              : ''}
          </div>
        </div>
        {hasAnyOrganicRank ? (
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Google Top-10 Prompts', 'Google 前10占位词')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--ink-primary)]">
              {summary ? `${summary.organic_top10_prompts}/${summary.total_prompts}` : '—'}
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">{tr('Organic pool feeding AI', 'AI 检索候选池')}</div>
          </div>
        ) : (
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Cited Authority Sources', 'AI 偏好引用信源')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--ink-primary)]">
              {summary ? visibleThirdParty.length : '—'}
            </div>
            <div className="truncate font-mono text-[11px] text-[var(--ink-muted)]">
              {visibleThirdParty.length > 0
                ? visibleThirdParty.slice(0, 2).map((s) => s.domain).join(' · ')
                : tr('GitHub / Reddit / YouTube', 'GitHub / Reddit / YouTube')}
            </div>
          </div>
        )}
        <div className="p-3.5">
          <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('30d AI Referral UV', '30天 AI 真实引流 UV')}</div>
          <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
            {summary ? formatCompact(summary.ai_ref_uv_30d) : '—'}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)]">
            {summary ? `${summary.ai_ref_conversions_30d} ${tr('conversions', '转化')}` : ''}
          </div>
        </div>
      </div>

      {/* Empirical 3-Signal GEO Triad & Auto Cache Hint */}
      <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 p-3.5 text-[12px] text-[var(--ink-secondary)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink-primary)]">
            {tr(
              'Empirical GEO Triad (Built Against Single-Prompt Non-Determinism)',
              '实证 GEO 三联闭环（拒绝玄学单次 Prompt 波动焦虑）'
            )}
          </span>
          <a
            href={`/app/sites/${encodeURIComponent(site.site_id)}?tab=actions`}
            className="font-semibold text-[var(--spec-human)] hover:underline"
          >
            {tr('Convert Citation Gaps to Copilot Fixes →', '直达本周增长行动修复引用缺口 →')}
          </a>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 text-[11.5px]">
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2">
            <strong className="text-[var(--spec-crawler)]">1. {tr('Deterministic Edge Crawls', '1. 真实服务器爬虫抓频')}</strong>
            <div className="mt-0.5">{tr('Verify OAI-SearchBot & ClaudeBot physically fetch your pages first.', '先核验 OAI-SearchBot / ClaudeBot 有没有真正来抓取路径。')}</div>
          </div>
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2">
            <strong className="text-[var(--ink-primary)]">2. {tr('Multi-Engine Stable Gaps', '2. 多引擎持续稳定缺口')}</strong>
            <div className="mt-0.5">{tr('14-day Autopilot sweeps with 24h global cache ($0 repeat hit).', '14 天定期对比 Google AIO / ChatGPT 引用缺口（24h 共享缓存 $0）。')}</div>
          </div>
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2">
            <strong className="text-[var(--spec-human)]">3. {tr('Verified AI Referral RPV', '3. 真实 AI 引流与 RPV 变现')}</strong>
            <div className="mt-0.5">{tr('Measure real human clicks & Stripe/Creem sales from chatgpt.com.', '直连真实人类点击与净营收，只优化能带来付费用户的页面。')}</div>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <form onSubmit={handleAddPrompt} className="flex min-w-[240px] flex-1 flex-wrap items-center gap-2">
          <input
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={tr('e.g. best private pdf compressor without uploading', '输入 AI 提问，例如：best client-side pdf merger')}
            aria-label={tr('Buyer prompt to monitor', '待监测的 AI 提问')}
            className="min-h-[38px] min-w-[220px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[12.5px]"
          />
          <button type="submit" disabled={!!busy || !promptInput.trim()} className="btn-secondary min-h-[38px] text-[12px]">
            <Plus className="h-3.5 w-3.5" />
            {tr('Add Prompt', '添加提问')}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={tr('Select AI Citation engine', '选择 AI 检测引擎')}
            value={engine}
            onChange={(e) => setEngine(e.target.value as typeof engine)}
            className="min-h-[38px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 text-[12px]"
          >
            <option value="auto">
              {engines.google_ai_overview_provider === 'dataforseo'
                ? tr('Auto (Google AI Overview)', '自动（优先 Google AI Overview）')
                : tr('Auto (Best Active Engine)', '自动（优先可用 AI 引擎）')}
            </option>
            <option value="google_ai_overview">
              Google AI Overview
            </option>
            {engines.chatgpt_web_search && (
              <option value="chatgpt_web_search">
                {chatgptLocked ? 'ChatGPT Web Search (Pro Plan)' : 'ChatGPT Web Search'}
              </option>
            )}
            {engines.serper_serp && (
              <option value="serper_serp">{tr('Google Top-10 Competitor Pool', 'Google 前 10 名竞品池')}</option>
            )}
            {engines.perplexity_sonar && (
              <option value="perplexity_sonar">Perplexity Sonar</option>
            )}
          </select>
          <button type="button" disabled={!!busy} onClick={handleAutoSeed} className="btn-secondary min-h-[38px] text-[12px]">
            <Sparkles className="h-3.5 w-3.5" />
            {busy === 'seed' ? tr('Generating...', '生成中...') : tr('Auto-Generate Prompts', '自动生成高意图提问')}
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => handleRunCheck()}
            className="btn-primary min-h-[38px] text-[12px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy === 'check' ? 'animate-spin' : ''}`} />
            {busy === 'check' ? tr('Probing AI Answers...', '正在探测 AI 回答...') : tr('Run AI Citation Check', '立即探测 AI 引用')}
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end text-[11.5px] text-[var(--ink-muted)]">
        <label className="inline-flex cursor-pointer items-center gap-1.5 hover:text-[var(--ink-secondary)]">
          <input
            type="checkbox"
            checked={forceRefresh}
            onChange={(e) => setForceRefresh(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[var(--spec-human)]"
          />
          <span>{tr('Force refresh (bypass 24h cache)', '强制刷新 (绕过 24h 缓存)')}</span>
        </label>
      </div>

      {notice && (
        <div className="rounded-md border border-emerald-500/30 bg-[var(--spec-human-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-human)]">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/30 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-bot)]">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => void loadSummary()} className="underline">
            {tr('Retry', '重试')}
          </button>
        </div>
      )}

      {/* Prompt Table */}
      <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
        <table className="w-full text-left text-[12.5px]">
          <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-2.5">{tr('Monitored AI Prompt', '监测的买家提问')}</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">{tr('AI Box', 'AI 摘要')}</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-center">{tr('Brand / Citation', '品牌提及 / 引用')}</th>
              {hasAnyOrganicRank && (
                <th className="whitespace-nowrap px-3 py-2.5 text-right">{tr('Organic', '自然排名')}</th>
              )}
              <th className="px-3 py-2.5">{tr('Cited Competitors & Authority Sources', '已获引用的竞品与权威平台')}</th>
              <th className="px-3 py-2.5 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {prompts.length === 0 ? (
              <tr>
                <td colSpan={hasAnyOrganicRank ? 6 : 5} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                  {tr(
                    'No prompts tracked yet. Click "Auto-Generate Prompts" or add a buyer question above.',
                    '暂无 AI 引用监测词，点击右上角「自动生成高意图提问」或手动输入测试。'
                  )}
                </td>
              </tr>
            ) : (
              prompts.map((m) => {
                const isExpanded = expandedId === m.id;
                const citedDoms = [
                  ...(m.last_competitor_domains || [])
                    .filter((d) => !isSearchEngineNoiseDomain(d))
                    .map((d) => ({ dom: d, kind: 'comp' as const })),
                  ...(m.last_third_party_sources || []).map((d) => ({ dom: d, kind: 'tp' as const })),
                ].slice(0, 4);
                const visibleCompetitors = (summary?.top_competitors || []).filter((c) => !isSearchEngineNoiseDomain(c.domain));
  const visibleThirdParty = summary?.top_third_party_sources || [];
  const hasAnyOrganicRank = prompts.some((m) => m.last_organic_rank != null);

  return (
                  <React.Fragment key={m.id}>
                    <tr className="hover:bg-[var(--bg-inset)]/40">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-[var(--ink-primary)]">{m.prompt}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                          {m.last_engine && <span>{formatEngineLabel(m.last_engine, lang)}</span>}
                          {m.last_checked_at ? (
                            <span>· {formatRelativeTime(m.last_checked_at, lang)}</span>
                          ) : (
                            <span>· {tr('Not checked yet', '待检测')}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {m.last_checked_at == null ? (
                          <span className="text-[var(--ink-muted)]">—</span>
                        ) : m.last_has_ai_answer ? (
                          <span className="inline-block whitespace-nowrap rounded bg-[var(--spec-crawler-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--spec-crawler)]">
                            {tr('AI Box', '有摘要')}
                          </span>
                        ) : (
                          <span className="inline-block whitespace-nowrap rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                            {tr('SERP', '仅常规')}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {m.last_checked_at == null ? (
                          <span className="text-[var(--ink-muted)]">—</span>
                        ) : m.last_cited ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[var(--spec-human-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--spec-human)]">
                            <CheckCircle2 className="h-3 w-3" />
                            {tr('Cited', '已引用')} {m.last_citation_rank ? `#${m.last_citation_rank}` : ''}
                          </span>
                        ) : m.last_mentioned ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[var(--spec-suspect-soft)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--spec-suspect)]">
                            {tr('Mentioned', '已提及')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-[var(--spec-bot-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--spec-bot)]">
                            <XCircle className="h-3 w-3" />
                            {tr('Not Cited', '未引用')}
                          </span>
                        )}
                      </td>
                      {hasAnyOrganicRank && (
                        <td className="tabular px-3 py-2.5 text-right font-mono">
                          {m.last_organic_rank ? `#${m.last_organic_rank}` : '—'}
                        </td>
                      )}
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {citedDoms.length === 0 ? (
                            <span className="text-[var(--ink-muted)]">—</span>
                          ) : (
                            citedDoms.map((item) => (
                              <span
                                key={`${m.id}-${item.dom}`}
                                className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] ${
                                  item.kind === 'tp'
                                    ? 'bg-[var(--spec-crawler-soft)] text-[var(--spec-crawler)]'
                                    : 'border border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                                }`}
                              >
                                {item.dom}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {m.last_answer_excerpt && (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? '' : m.id)}
                              className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] text-[var(--ink-secondary)]"
                            >
                              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => handleRunCheck([m.id])}
                            title={tr('Recheck prompt', '重新探测')}
                            className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          >
                            <RefreshCw className="h-3 w-3" />
                          </button>
                          <ConfirmActionButton
                            compact
                            disabled={!!busy}
                            onConfirm={() => handleDelete(m.id)}
                            ariaLabel={tr(`Delete prompt ${m.prompt}`, `删除提问 ${m.prompt}`)}
                            title={tr('Delete prompt', '删除提问')}
                            confirmLabel={tr('Confirm?', '确认?')}
                          />
                        </div>
                      </td>
                    </tr>
                    {isExpanded && m.last_answer_excerpt && (
                      <tr className="bg-[var(--bg-inset)]/60">
                        <td colSpan={hasAnyOrganicRank ? 6 : 5} className="space-y-2 px-4 py-3 text-[12px]">
                          <div className="font-semibold text-[var(--ink-secondary)]">
                            {tr('Captured AI Answer / Top SERP Excerpt:', '抓取到的 AI 回答 / 摘要片段：')}
                          </div>
                          <p className="leading-relaxed text-[var(--ink-primary)]">{m.last_answer_excerpt}</p>
                          {(m.last_cited_urls || []).length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                              {(m.last_cited_urls || []).slice(0, 6).map((c) => (
                                <a
                                  key={c.url}
                                  href={c.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--spec-crawler)] underline"
                                >
                                  {c.domain || c.url}
                                </a>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Top Cited Competitors & Third-Party Authority Sources */}
      {summary && (visibleCompetitors.length > 0 || visibleThirdParty.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/40 p-3.5">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {tr('Top Cited Competitors in Answers', 'AI 答案高频引用同类竞品')}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {visibleCompetitors.length === 0 ? (
                <span className="text-[12px] text-[var(--ink-muted)]">
                  {tr('No direct peer competitors cited in this batch yet (search portals filtered).', '暂未检测到直接同类竞品被引用（已自动过滤 Google/Bing 跳转域名）。')}
                </span>
              ) : (
                visibleCompetitors.map((c) => (
                  <span
                    key={c.domain}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11.5px]"
                  >
                    {c.domain} <strong className="text-[var(--spec-bot)]">×{c.count}</strong>
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/40 p-3.5">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {tr('3rd-Party Authority Domains (Reddit / G2 / GitHub)', '高权重第三方声誉源 (建议重点布局)')}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {visibleThirdParty.length === 0 ? (
                <span className="text-[12px] text-[var(--ink-muted)]">
                  {tr('None detected in current batch yet.', '当前批次暂未命中第三方社区信源。')}
                </span>
              ) : (
                visibleThirdParty.map((s) => (
                  <span
                    key={s.domain}
                    className="rounded bg-[var(--spec-crawler-soft)] px-2.5 py-1 font-mono text-[11.5px] text-[var(--spec-crawler)]"
                  >
                    {s.domain} <strong>×{s.count}</strong>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
