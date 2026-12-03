'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, csvExportUrl, formatCompact } from '@/lib/api';
import type {
  CrawlersResponse,
  GeoAuditRecord,
  KeywordSuggestion,
  PeriodKey,
  SiteConfig,
  SiteKeywordRow,
} from '@/lib/types';

interface SiteGeoTabProps {
  site: SiteConfig;
  period: PeriodKey;
  crawlers: CrawlersResponse | null;
}

function scoreTone(score: number): string {
  if (score >= 75) return 'text-[var(--spec-human)]';
  if (score >= 50) return 'text-[var(--spec-suspect)]';
  return 'text-[var(--spec-bot)]';
}

export function SiteGeoTab({ site, period, crawlers }: SiteGeoTabProps) {
  const { tr } = useI18n();
  const defaultDomain = site.domains[0] || '';
  const [auditUrl, setAuditUrl] = useState(defaultDomain ? `https://${defaultDomain}/` : '');
  const [audits, setAudits] = useState<GeoAuditRecord[]>([]);
  const [selectedAuditId, setSelectedAuditId] = useState('');
  const [auditing, setAuditing] = useState(false);
  const [auditErr, setAuditErr] = useState('');

  const [keywords, setKeywords] = useState<SiteKeywordRow[]>([]);
  const [suggestions, setSuggestions] = useState<KeywordSuggestion[]>([]);
  const [kwInput, setKwInput] = useState('');
  const [kwPath, setKwPath] = useState('/');
  const [kwIntent, setKwIntent] = useState<'commercial' | 'informational' | 'transactional' | 'navigational'>('commercial');
  const [kwNotice, setKwNotice] = useState('');
  const [checkingKw, setCheckingKw] = useState(false);
  const [discovering, setDiscovering] = useState(false);

  const loadGeoState = async () => {
    const [aRes, kRes] = await Promise.all([
      apiFetch<{ audits: GeoAuditRecord[] }>(`/v1/sites/${site.site_id}/geo/audits`),
      apiFetch<{ keywords: SiteKeywordRow[] }>(`/v1/sites/${site.site_id}/keywords?period=${period}`),
    ]);
    setAudits(aRes.audits || []);
    if ((aRes.audits || []).length > 0) {
      setSelectedAuditId((prev) => (aRes.audits.some((a) => a.id === prev) ? prev : aRes.audits[0].id));
    }
    setKeywords(kRes.keywords || []);
  };

  useEffect(() => {
    setAuditUrl(defaultDomain ? `https://${defaultDomain}/` : '');
    loadGeoState().catch(() => {});
  }, [site.site_id, period, defaultDomain]);

  const activeAudit = audits.find((a) => a.id === selectedAuditId) || audits[0] || null;

  const runAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuditing(true);
    setAuditErr('');
    try {
      const res = await apiFetch<{ audit: GeoAuditRecord }>(`/v1/sites/${site.site_id}/geo/audit`, {
        method: 'POST',
        body: JSON.stringify({ url: auditUrl.trim() || undefined }),
      });
      setAudits((prev) => [res.audit, ...prev]);
      setSelectedAuditId(res.audit.id);
    } catch (err: unknown) {
      setAuditErr(err instanceof Error ? err.message : tr('Audit failed', '体检请求失败'));
    } finally {
      setAuditing(false);
    }
  };

  const addKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kwInput.trim()) return;
    setKwNotice('');
    try {
      await apiFetch<{ keywords: SiteKeywordRow[] }>(`/v1/sites/${site.site_id}/keywords`, {
        method: 'POST',
        body: JSON.stringify({
          keyword: kwInput.trim(),
          target_path: kwPath.trim() || '/',
          intent: kwIntent,
        }),
      });
      setKwInput('');
      await loadGeoState();
      setKwNotice(tr('Keyword added to monitor.', '关键词已加入追踪队列。'));
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Add failed', '添加失败'));
    }
  };

  const acceptSuggestion = async (s: KeywordSuggestion) => {
    setKwNotice('');
    try {
      await apiFetch(`/v1/sites/${site.site_id}/keywords`, {
        method: 'POST',
        body: JSON.stringify({
          keyword: s.keyword,
          target_path: s.target_path,
          intent: s.intent,
        }),
      });
      setSuggestions((prev) => prev.filter((x) => x.keyword !== s.keyword));
      await loadGeoState();
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Add failed', '添加失败'));
    }
  };

  const discoverKeywords = async () => {
    setDiscovering(true);
    setKwNotice('');
    try {
      const res = await apiFetch<{ suggestions: KeywordSuggestion[] }>(`/v1/sites/${site.site_id}/keywords/discover`, {
        method: 'POST',
      });
      setSuggestions(res.suggestions || []);
      if ((res.suggestions || []).length === 0) {
        setKwNotice(tr('No extra untracked candidate keywords extracted yet.', '当前页面暂未发现新的候选关键词。'));
      }
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Discover failed', '自动挖掘失败'));
    } finally {
      setDiscovering(false);
    }
  };

  const checkAllKeywords = async () => {
    setCheckingKw(true);
    setKwNotice('');
    try {
      const res = await apiFetch<{ checked: number; keywords: SiteKeywordRow[] }>(
        `/v1/sites/${site.site_id}/keywords/check`,
        { method: 'POST' }
      );
      setKeywords(res.keywords || []);
      setKwNotice(tr(`Evaluated on-page alignment across ${res.checked} keywords.`, `已完成 ${res.checked} 个关键词的着陆页匹配度巡检。`));
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Check failed', '巡检失败'));
    } finally {
      setCheckingKw(false);
    }
  };

  const removeKeyword = async (id: string) => {
    await apiFetch(`/v1/sites/${site.site_id}/keywords/${id}`, { method: 'DELETE' });
    setKeywords((prev) => prev.filter((k) => k.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* 1. Live GEO Citability & AI Readiness Auditor */}
      <section className="panel space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-semibold">
              <Sparkles className="h-4 w-4 text-[var(--spec-crawler)]" />
              {tr('Live GEO Citability & AI Readiness Auditor', 'GEO 可引用度与大模型收录自动体检')}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
              {tr(
                'Audits SSR content density, robots.txt AI crawler access, /llms.txt, JSON-LD schema, and live AI referral telemetry.',
                '实时抓取目标页面 HTML、robots.txt AI 爬虫策略、/llms.txt 与 JSON-LD 结构化数据，叠加 PrismUV 真实 AI 引流给出 100 分诊断。'
              )}
            </p>
          </div>
          {activeAudit && (
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                {tr('GEO Score', 'GEO 综合评分')}
              </div>
              <div className={`font-display tabular text-[2rem] font-bold leading-none ${scoreTone(activeAudit.overall_score)}`}>
                {activeAudit.overall_score}
                <span className="text-[13px] font-normal text-[var(--ink-muted)]">/100</span>
              </div>
            </div>
          )}
        </div>

        <form onSubmit={runAudit} className="flex flex-wrap items-center gap-2.5">
          <input
            value={auditUrl}
            onChange={(e) => setAuditUrl(e.target.value)}
            placeholder={defaultDomain ? `https://${defaultDomain}/` : 'https://example.com/'}
            aria-label={tr('Target URL for GEO audit', '要体检的网页地址')}
            className="min-h-[42px] min-w-[240px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12.5px]"
          />
          <button type="submit" disabled={auditing} className="btn-primary min-h-[42px] text-[12.5px]">
            <Search className="h-3.5 w-3.5" />
            {auditing ? tr('Auditing Live URL...', '正在抓取诊断...') : tr('Run GEO Audit', '运行 GEO 体检')}
          </button>
          {audits.length > 1 && (
            <select
              aria-label={tr('Select historical audit', '历史体检记录')}
              value={activeAudit?.id || ''}
              onChange={(e) => setSelectedAuditId(e.target.value)}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12px]"
            >
              {audits.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.path} · {a.overall_score}/100 ({new Date(a.created_at).toLocaleDateString()})
                </option>
              ))}
            </select>
          )}
        </form>

        {auditErr && (
          <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] text-[var(--spec-bot)]">
            {auditErr}
          </div>
        )}

        {!activeAudit ? (
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-6 text-center text-[13px] text-[var(--ink-muted)]">
            {tr(
              'No GEO audit recorded yet for this site. Click "Run GEO Audit" to inspect live AI citability and remediation steps.',
              '当前站点尚无 GEO 诊断记录，点击上方「运行 GEO 体检」即可生成完整报告与优先改造建议。'
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* 4 Sub-Score Strips */}
            <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              {(
                [
                  [tr('AI Access', 'AI 抓取准入'), activeAudit.access_score],
                  [tr('Schema & Meta', 'Schema 与元数据'), activeAudit.schema_score],
                  [tr('SSR Citability', '文本可引用密度'), activeAudit.citability_score],
                  [tr('Observed Signal', '真实 AI 引流信号'), activeAudit.signal_score],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="space-y-1.5 p-3.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[var(--ink-muted)]">{label}</span>
                    <span className="tabular font-mono font-semibold">{val}/25</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-inset)]">
                    <div
                      className="h-full rounded-full bg-[var(--spec-crawler)]"
                      style={{ width: `${Math.min(100, Math.round((val / 25) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Robots.txt Bot Access + Detected Schemas */}
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-semibold text-[var(--ink-secondary)]">{tr('robots.txt:', '爬虫权限:')}</span>
              {Object.entries(activeAudit.bot_access || {}).map(([bot, st]) => (
                <span
                  key={bot}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                    st === 'blocked'
                      ? 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
                      : 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                  }`}
                >
                  {bot}: {st === 'blocked' ? 'BLOCKED' : 'ALLOW'}
                </span>
              ))}
              {activeAudit.schema_types.length > 0 && (
                <>
                  <span className="ml-2 font-semibold text-[var(--ink-secondary)]">JSON-LD:</span>
                  {activeAudit.schema_types.map((t) => (
                    <span key={t} className="rounded bg-[var(--spec-crawler-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--spec-crawler)]">
                      {t}
                    </span>
                  ))}
                </>
              )}
            </div>

            {/* Checks & Prioritized Action Plan */}
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] text-[12.5px]">
                <div className="bg-[var(--bg-inset)] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr('12-Point Diagnostic Breakdown', '12 项细粒度检查结果')}
                </div>
                {(activeAudit.checks || []).map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5 px-3.5 py-2.5">
                    {c.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--spec-human)]" />
                    ) : c.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--spec-suspect)]" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--spec-bot)]" />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink-primary)]">{c.label}</div>
                      <div className="break-words text-[var(--ink-secondary)]">{c.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] text-[12.5px]">
                <div className="bg-[var(--bg-inset)] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr('Prioritized Optimization Plan', '优先优化建议清单')}
                </div>
                {(activeAudit.recommendations || []).length === 0 ? (
                  <div className="p-4 text-[var(--spec-human)]">
                    {tr('All key GEO & AI readiness checks passed.', '全部核心 GEO 与 AI 抓取检查均已通过！')}
                  </div>
                ) : (
                  (activeAudit.recommendations || []).map((r, i) => (
                    <div key={`${r.title}-${i}`} className="space-y-1 px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase ${
                            r.priority === 'high'
                              ? 'bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
                              : r.priority === 'medium'
                              ? 'bg-[var(--spec-suspect-soft)] text-[var(--spec-suspect)]'
                              : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {r.priority}
                        </span>
                        <span className="font-semibold text-[var(--ink-primary)]">{r.title}</span>
                      </div>
                      <div className="text-[11.5px] font-medium text-[var(--spec-crawler)]">{r.impact}</div>
                      <div className="text-[var(--ink-secondary)]">{r.action}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Keyword & AI Citation Monitor */}
      <section className="panel space-y-4 overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="text-[16px] font-semibold">
              {tr('Keyword & AI Citation Alignment Monitor', '核心关键词匹配度与真实转化监控')}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
              {tr(
                'Correlates tracked keywords and landing paths against Title/H1/Schema alignment, Clean UV, AI crawls, and conversions.',
                '把目标关键词绑定着陆路径，持续体检 Title / H1 / Schema 对齐度，并关联真实人类 UV、AI 引流与转化率。'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={discoverKeywords} disabled={discovering} className="btn-secondary text-[12px]">
              <Bot className="h-3.5 w-3.5" />
              {discovering ? tr('Scanning...', '扫描中...') : tr('Auto-Discover', '自动挖掘候选词')}
            </button>
            <button type="button" onClick={checkAllKeywords} disabled={checkingKw} className="btn-primary text-[12px]">
              <RefreshCw className={`h-3.5 w-3.5 ${checkingKw ? 'animate-spin' : ''}`} />
              {checkingKw ? tr('Checking...', '巡检中...') : tr('Run Alignment Check', '一键巡检匹配度')}
            </button>
          </div>
        </div>

        <form onSubmit={addKeyword} className="grid gap-2.5 sm:grid-cols-12">
          <input
            value={kwInput}
            onChange={(e) => setKwInput(e.target.value)}
            placeholder={tr('Keyword e.g. online pdf redactor', '关键词，如 online pdf compressor')}
            aria-label={tr('Keyword phrase', '关键词短语')}
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[13px] sm:col-span-5"
          />
          <input
            value={kwPath}
            onChange={(e) => setKwPath(e.target.value)}
            placeholder="/tools/..."
            aria-label={tr('Target page path', '目标落地页路径')}
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12.5px] sm:col-span-3"
          />
          <select
            value={kwIntent}
            onChange={(e) => setKwIntent(e.target.value as 'commercial' | 'informational' | 'transactional' | 'navigational')}
            aria-label={tr('Keyword intent', '搜索意图')}
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[13px] sm:col-span-2"
          >
            <option value="commercial">commercial</option>
            <option value="informational">informational</option>
            <option value="transactional">transactional</option>
            <option value="navigational">navigational</option>
          </select>
          <button type="submit" className="btn-secondary min-h-[40px] sm:col-span-2">
            <Plus className="h-3.5 w-3.5" />
            {tr('Track', '添加追踪')}
          </button>
        </form>

        {kwNotice && <div className="text-[12.5px] font-medium text-[var(--spec-human)]">{kwNotice}</div>}

        {suggestions.length > 0 && (
          <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {tr('Click a candidate keyword to track:', '点击以下自动挖掘出的候选词一键加入追踪：')}
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={`${s.keyword}-${s.target_path}`}
                  type="button"
                  onClick={() => acceptSuggestion(s)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-[12px] hover:border-[var(--spec-human)]"
                >
                  <Plus className="h-3 w-3 text-[var(--spec-human)]" />
                  <span>{s.keyword}</span>
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">{s.target_path}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">{tr('Keyword & Path', '关键词与着陆页')}</th>
                <th className="px-3 py-2.5">{tr('Alignment', '页面对齐度')}</th>
                <th className="px-3 py-2.5 text-right">{tr('Clean UV', '人类 UV')}</th>
                <th className="px-3 py-2.5 text-right">{tr('AI / Org', 'AI / 自然')}</th>
                <th className="px-3 py-2.5 text-right">{tr('AI Crawls', 'AI 抓取')}</th>
                <th className="px-3 py-2.5 text-right">{tr('Conv', '转化率')}</th>
                <th className="px-3 py-2.5 text-right">{tr('Action', '操作')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {keywords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                    {tr('No tracked keywords yet. Add one above or click Auto-Discover.', '暂未添加监控关键词，可在上方手动添加或点击「自动挖掘候选词」。')}
                  </td>
                </tr>
              ) : (
                keywords.map((k) => (
                  <tr key={k.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[var(--ink-primary)]">{k.keyword}</div>
                      <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                        {k.target_path} · {k.intent}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {k.last_match_score != null ? (
                        <div className="space-y-1">
                          <span className={`tabular font-mono font-bold ${scoreTone(k.last_match_score)}`}>
                            {k.last_match_score}/100
                          </span>
                          <div className="flex flex-wrap gap-1 font-mono text-[10px]">
                            <span className={k.last_signals?.in_title ? 'text-[var(--spec-human)]' : 'text-[var(--ink-muted)]'}>Title</span>
                            <span className={k.last_signals?.in_h1 ? 'text-[var(--spec-human)]' : 'text-[var(--ink-muted)]'}>H1</span>
                            <span className={k.last_signals?.in_meta ? 'text-[var(--spec-human)]' : 'text-[var(--ink-muted)]'}>Meta</span>
                            <span className={k.last_signals?.in_schema ? 'text-[var(--spec-human)]' : 'text-[var(--ink-muted)]'}>LD</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[12px] text-[var(--ink-muted)]">—</span>
                      )}
                    </td>
                    <td className="tabular px-3 py-2.5 text-right font-semibold">{formatCompact(k.clean_uv)}</td>
                    <td className="tabular px-3 py-2.5 text-right font-mono text-[12px]">
                      <span className="text-[var(--spec-crawler)]">{k.ai_ref_uv}</span> / {k.organic_uv}
                    </td>
                    <td className="tabular px-3 py-2.5 text-right font-mono">{k.ai_crawl_hits}</td>
                    <td className="tabular px-3 py-2.5 text-right font-semibold text-[var(--spec-human)]">
                      {k.conversion_rate}%
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Delete ${k.keyword}`}
                        onClick={() => removeKeyword(k.id)}
                        className="rounded p-1.5 text-[var(--ink-muted)] hover:bg-[var(--spec-bot-soft)] hover:text-[var(--spec-bot)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Existing Edge AI Crawlers + Human Referrals Panels */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h2 className="text-[15.5px] font-semibold">{tr('Edge AI & Search Crawlers', '边缘 AI 与搜索引擎爬虫')}</h2>
            <a href={csvExportUrl(site.site_id, 'crawlers', period)} className="btn-secondary text-[12px]">
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
          </div>
          <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
            {(crawlers?.edge_crawlers || []).map((c) => (
              <div key={c.crawler} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <div className="font-semibold">{c.crawler}</div>
                  <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{c.category} · {c.unique_paths} paths</div>
                </div>
                <div className="tabular font-mono font-semibold text-[var(--spec-crawler)]">{c.hits} hits</div>
              </div>
            ))}
          </div>
        </div>

        <div className="panel overflow-hidden">
          <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h2 className="text-[15.5px] font-semibold">{tr('AI Engine Human Referrals & Conversions', '大模型引用带来的人类访客与转化')}</h2>
          </div>
          <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
            {(crawlers?.ai_referrals || []).map((r) => (
              <div key={r.source} className="flex items-center justify-between px-4 py-2.5">
                <span className="font-semibold capitalize">{r.source}</span>
                <span className="tabular">
                  {formatCompact(r.clean_uv)} UV ·{' '}
                  <span className="font-semibold text-[var(--spec-human)]">{r.conversion_rate}% conv</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
