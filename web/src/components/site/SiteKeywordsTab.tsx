'use client';

import React, { useEffect, useState } from 'react';
import { Bot, ExternalLink, Globe2, Link2, Plus, RefreshCw, Search, TrendingUp, Unplug } from 'lucide-react';
import { ConfirmActionButton } from '@/components/ConfirmActionButton';
import { SearchGeoTrendChart } from '@/components/site/SearchGeoTrendChart';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import type {
  GscQueryRow,
  KeywordHistoryResponse,
  KeywordSuggestion,
  PeriodKey,
  SearchIntelStatus,
  SiteConfig,
  SiteKeywordRow,
} from '@/lib/types';

interface SiteKeywordsTabProps {
  site: SiteConfig;
  period: PeriodKey;
}

function scoreTone(score: number): string {
  if (score >= 75) return 'text-[var(--spec-human)]';
  if (score >= 50) return 'text-[var(--spec-suspect)]';
  return 'text-[var(--spec-bot)]';
}

function gscPropertyMatchesDomains(propertyUrl: string, domains: string[]): boolean {
  if (!propertyUrl || !domains?.length) return false;
  const cleanProp = propertyUrl
    .trim()
    .toLowerCase()
    .replace(/^sc-domain:/, '')
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/^www\./, '');
  return domains.some((d) => {
    const cleanDom = String(d || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^www\./, '');
    return Boolean(cleanDom) && (cleanProp === cleanDom || cleanProp.endsWith(`.${cleanDom}`));
  });
}

export function SiteKeywordsTab({ site, period }: SiteKeywordsTabProps) {
  const { lang, tr } = useI18n();

  const [kwView, setKwView] = useState<'tracked' | 'gsc'>('tracked');
  const [intelStatus, setIntelStatus] = useState<SearchIntelStatus | null>(null);
  const [gscQueries, setGscQueries] = useState<GscQueryRow[]>([]);
  const [gscBanner, setGscBanner] = useState<{ kind: 'ok' | 'err'; text: string; enableApi?: boolean } | null>(null);

  const [keywords, setKeywords] = useState<SiteKeywordRow[]>([]);
  const [suggestions, setSuggestions] = useState<KeywordSuggestion[]>([]);
  const [kwInput, setKwInput] = useState('');
  const [kwPath, setKwPath] = useState('/');
  const [kwIntent, setKwIntent] = useState<'commercial' | 'informational' | 'transactional' | 'navigational'>('commercial');
  const [kwNotice, setKwNotice] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const [selectedKeywordId, setSelectedKeywordId] = useState('');
  const [kwHistory, setKwHistory] = useState<KeywordHistoryResponse | null>(null);

  const loadKeywordsState = async () => {
    const [stRes, kRes, gRes] = await Promise.all([
      apiFetch<SearchIntelStatus>(`/v1/sites/${site.site_id}/search-intel/status`),
      apiFetch<{ keywords: SiteKeywordRow[] }>(`/v1/sites/${site.site_id}/keywords?period=${period}`),
      apiFetch<{ queries: GscQueryRow[] }>(`/v1/sites/${site.site_id}/gsc/queries?limit=100`),
    ]);
    setIntelStatus(stRes);
    const kwList = kRes.keywords || [];
    setKeywords(kwList);
    if (kwList.length > 0) {
      setSelectedKeywordId((prev) => (kwList.some((k) => k.id === prev) ? prev : kwList[0].id));
    } else {
      setSelectedKeywordId('');
      setKwHistory(null);
    }
    setGscQueries(gRes.queries || []);
  };

  useEffect(() => {
    if (!selectedKeywordId) {
      setKwHistory(null);
      return;
    }
    let active = true;
    apiFetch<KeywordHistoryResponse>(`/v1/sites/${site.site_id}/keywords/${selectedKeywordId}/history?days=90`)
      .then((res) => {
        if (active) setKwHistory(res);
      })
      .catch(() => {
        if (active) setKwHistory(null);
      });
    return () => {
      active = false;
    };
  }, [site.site_id, selectedKeywordId]);

  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const gOk = qs.get('gsc');
      const gErr = qs.get('gsc_error');
      if (gOk === 'connected') {
        setKwView('gsc');
        setGscBanner({ kind: 'ok', text: tr('Google Search Console connected & synced.', 'Google Search Console 授权连接并同步成功！') });
      } else if (gOk === 'no_match') {
        setGscBanner({
          kind: 'err',
          text: tr(
            'Google account connected, but no verified Search Console property matched this site domain yet.',
            '已连接 Google 账号，但名下暂无与当前站点域名匹配的已验证 GSC 资源；请先在 Search Console 完成验证，或手动选择资源。'
          ),
        });
      } else if (gErr === 'api_not_enabled') {
        setGscBanner({
          kind: 'err',
          enableApi: true,
          text: tr(
            'Google Search Console API is not enabled in this Google Cloud project yet. Enable it with 1 click, then click Sync.',
            '当前 Google Cloud 项目尚未开启 Search Console API：点击右侧链接启用后，再点「同步进站词」即可。'
          ),
        });
      } else if (gErr) {
        setGscBanner({
          kind: 'err',
          text: tr(`Google Search Console connection error: ${gErr}`, `Google Search Console 授权未完成: ${gErr}`),
        });
      }
    } catch {}
    loadKeywordsState().catch(() => {});
  }, [site.site_id, period]);

  const pullRankedKeywords = async () => {
    setBusyAction('pull');
    setKwNotice('');
    try {
      const res = await apiFetch<{ domain: string; fetched: number; cost_usd: number; keywords: SiteKeywordRow[] }>(
        `/v1/sites/${site.site_id}/keywords/pull-ranked`,
        { method: 'POST', body: JSON.stringify({ limit: 30, country: 'US' }) }
      );
      setKeywords(res.keywords || []);
      await loadKeywordsState();
      setKwNotice(
        res.fetched > 0
          ? tr(
              `Pulled ${res.fetched} Google ranked keywords for ${res.domain} via DataForSEO ($${res.cost_usd.toFixed(4)}).`,
              `已通过 DataForSEO 拉取 ${res.domain} 当前在 Google 有排名的 ${res.fetched} 个词（本次成本 $${res.cost_usd.toFixed(4)}）。`
            )
          : tr(
              `DataForSEO has 0 indexed Top-100 keywords for ${res.domain} yet. Add seed keywords below or connect GSC.`,
              `DataForSEO 暂未收录 ${res.domain} 的 Google 前 100 名词，可下方点击「提取页面核心词」或连接 GSC 查看真实曝光词。`
            )
      );
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('DataForSEO pull failed', '拉取排名词失败'));
    } finally {
      setBusyAction('');
    }
  };

  const enrichKeywords = async () => {
    setBusyAction('enrich');
    setKwNotice('');
    try {
      const res = await apiFetch<{ volume_enriched: number; serp_checked: number; keywords: SiteKeywordRow[] }>(
        `/v1/sites/${site.site_id}/keywords/enrich`,
        { method: 'POST', body: JSON.stringify({ limit: 10, country: 'US' }) }
      );
      setKeywords(res.keywords || []);
      await loadKeywordsState();
      setKwNotice(
        tr(
          `Updated ${res.volume_enriched} search volumes/CPC & ${res.serp_checked} live Google SERP ranks.`,
          `已刷新 ${res.volume_enriched} 个词的月搜索量与 CPC 单价，并实时检测 ${res.serp_checked} 个 Google 当前排名。`
        )
      );
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Enrichment failed', '查询搜索量与排名失败'));
    } finally {
      setBusyAction('');
    }
  };

  const syncGscNow = async () => {
    setBusyAction('gsc-sync');
    setGscBanner(null);
    try {
      const res = await apiFetch<{ synced_rows: number; queries: GscQueryRow[] }>(
        `/v1/sites/${site.site_id}/gsc/sync`,
        { method: 'POST' }
      );
      setGscQueries(res.queries || []);
      await loadKeywordsState();
      setKwView('gsc');
      setGscBanner({
        kind: 'ok',
        text: tr(`Synced ${res.synced_rows} real Google search queries (28d).`, `已同步最近 28 天 ${res.synced_rows} 条 Google 真实进站搜索词。`),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : tr('GSC sync failed', '同步失败');
      setGscBanner({
        kind: 'err',
        enableApi: msg.toLowerCase().includes('search console api') || msg.toLowerCase().includes('disabled'),
        text: msg,
      });
    } finally {
      setBusyAction('');
    }
  };

  const changeGscProperty = async (propUrl: string) => {
    if (!propUrl) return;
    setBusyAction('gsc-prop');
    try {
      const res = await apiFetch<{ queries: GscQueryRow[] }>(`/v1/sites/${site.site_id}/gsc/property`, {
        method: 'PATCH',
        body: JSON.stringify({ property_url: propUrl }),
      });
      setGscQueries(res.queries || []);
      await loadKeywordsState();
    } catch (err: unknown) {
      setGscBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Property update failed' });
    } finally {
      setBusyAction('');
    }
  };

  const disconnectGsc = async () => {
    setBusyAction('gsc-del');
    try {
      await apiFetch(`/v1/sites/${site.site_id}/gsc`, { method: 'DELETE' });
      setGscQueries([]);
      await loadKeywordsState();
    } finally {
      setBusyAction('');
    }
  };

  const addKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kwInput.trim()) return;
    setKwNotice('');
    try {
      await apiFetch(`/v1/sites/${site.site_id}/keywords`, {
        method: 'POST',
        body: JSON.stringify({
          keyword: kwInput.trim(),
          target_path: kwPath.trim() || '/',
          intent: kwIntent,
        }),
      });
      setKwInput('');
      await loadKeywordsState();
      setKwNotice(tr('Keyword added. Click "Check Vol / CPC / Rank" to populate live Google metrics.', '关键词已添加，点击「查搜索量 / CPC / 实时排名」即可拉取真实数据。'));
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Add failed', '添加失败'));
    }
  };

  const acceptSuggestion = async (s: KeywordSuggestion) => {
    try {
      await apiFetch(`/v1/sites/${site.site_id}/keywords`, {
        method: 'POST',
        body: JSON.stringify({ keyword: s.keyword, target_path: s.target_path, intent: s.intent }),
      });
      setSuggestions((prev) => prev.filter((x) => x.keyword !== s.keyword));
      await loadKeywordsState();
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Add failed', '添加失败'));
    }
  };

  const discoverKeywords = async () => {
    setBusyAction('discover');
    setKwNotice('');
    try {
      const res = await apiFetch<{ suggestions: KeywordSuggestion[] }>(`/v1/sites/${site.site_id}/keywords/discover`, {
        method: 'POST',
      });
      setSuggestions(res.suggestions || []);
      if ((res.suggestions || []).length === 0) {
        setKwNotice(tr('No new candidate terms extracted from page HTML.', '当前页面未发现额外新词。'));
      }
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Discover failed', '提取失败'));
    } finally {
      setBusyAction('');
    }
  };

  const checkAllKeywords = async () => {
    setBusyAction('check-page');
    setKwNotice('');
    try {
      const res = await apiFetch<{ checked: number; keywords: SiteKeywordRow[] }>(
        `/v1/sites/${site.site_id}/keywords/check`,
        { method: 'POST' }
      );
      setKeywords(res.keywords || []);
      setKwNotice(tr(`Evaluated on-page alignment across ${res.checked} keywords.`, `已完成 ${res.checked} 个词的页面标题/H1/Schema 匹配度检查。`));
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Check failed', '页面体检失败'));
    } finally {
      setBusyAction('');
    }
  };

  const removeKeyword = async (id: string) => {
    try {
      await apiFetch(`/v1/sites/${site.site_id}/keywords/${id}`, { method: 'DELETE' });
      const remaining = keywords.filter((k) => k.id !== id);
      setKeywords(remaining);
      if (selectedKeywordId === id) {
        setSelectedKeywordId(remaining[0]?.id || '');
      }
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Delete failed', '删除失败'));
    }
  };

  const paaPool = keywords
    .flatMap((k) => (k.paa_questions || []).map((q) => ({ keyword: k.keyword, ...q })))
    .slice(0, 6);
  const gscPropertyMatchesSite = intelStatus?.gsc.connected
    ? gscPropertyMatchesDomains(intelStatus.gsc.property_url, site.domains)
    : true;

  return (
    <div className="space-y-6">
      <section className="panel space-y-5 overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-semibold">
              <TrendingUp className="h-4 w-4 text-[var(--spec-human)]" />
              {tr('Google Search Intelligence, Keyword Volume & Incoming Queries', 'Google 真实进站关键词 · 搜索量 / CPC / 实时排名')}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
              {tr(
                'Zero-auth DataForSEO + Serper metrics (monthly searches, $ CPC, live Google rank, competitors) plus optional Google Search Console incoming queries.',
                '免客户授权直出 DataForSEO 月搜索量与广告单价 CPC + Serper 实时 Google 排名，也可连接 Google Search Console 拉取真实进站搜索词。'
              )}
            </p>
          </div>
          {intelStatus && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <span className={`rounded px-2 py-0.5 ${intelStatus.dataforseo_enabled ? 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]' : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'}`}>
                DataForSEO: {intelStatus.dataforseo_enabled ? 'READY' : 'OFF'}
              </span>
              <span className={`rounded px-2 py-0.5 ${intelStatus.serper_enabled ? 'bg-[var(--spec-human-soft)] text-[var(--spec-human)]' : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'}`}>
                Serper: {intelStatus.serper_enabled ? 'READY' : 'OFF'}
              </span>
              <span className={`rounded px-2 py-0.5 ${intelStatus.gsc.connected ? 'bg-[var(--spec-crawler-soft)] text-[var(--spec-crawler)]' : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'}`}>
                GSC: {intelStatus.gsc.connected ? 'CONNECTED' : 'OPTIONAL'}
              </span>
              <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 text-[var(--ink-secondary)]">
                Quota: {intelStatus.serp_checks_today}/{intelStatus.serp_checks_limit}
              </span>
            </div>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!!busyAction} onClick={pullRankedKeywords} className="btn-primary text-[12px]">
              <Globe2 className="h-3.5 w-3.5" />
              {busyAction === 'pull'
                ? tr('Pulling Domain Ranks...', '正在拉取域名排名词...')
                : tr('Pull Ranked Keywords (DataForSEO)', '拉取域名已排名词 (DataForSEO)')}
            </button>
            <button type="button" disabled={!!busyAction || keywords.length === 0} onClick={enrichKeywords} className="btn-secondary text-[12px]">
              <Search className="h-3.5 w-3.5" />
              {busyAction === 'enrich' ? tr('Querying Vol/CPC/SERP...', '查询搜索量与排名...') : tr('Check Vol / CPC / Rank', '查搜索量 / CPC / 实时排名')}
            </button>
            <button type="button" disabled={!!busyAction || keywords.length === 0} onClick={checkAllKeywords} className="btn-secondary text-[12px]">
              <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'check-page' ? 'animate-spin' : ''}`} />
              {tr('Check On-Page', '页面标题体检')}
            </button>
            <button type="button" disabled={!!busyAction} onClick={discoverKeywords} className="btn-secondary text-[12px]">
              <Bot className="h-3.5 w-3.5" />
              {busyAction === 'discover' ? tr('Scanning...', '扫描中...') : tr('Extract Page Terms', '提取页面核心词')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!intelStatus?.gsc.connected ? (
              <a
                href={`/v1/sites/${encodeURIComponent(site.site_id)}/gsc/start`}
                className="btn-secondary border-[var(--spec-crawler)] text-[12px] text-[var(--spec-crawler)]"
              >
                <Link2 className="h-3.5 w-3.5" />
                {tr('Connect Google Search Console', '连接 Google Search Console')}
              </a>
            ) : (
              <>
                {(intelStatus.gsc.available_properties || []).length > 0 && (
                  <select
                    aria-label={tr('Select Search Console property', '选择 GSC 资源域名')}
                    value={intelStatus.gsc.property_url}
                    onChange={(e) => changeGscProperty(e.target.value)}
                    className="min-h-[36px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 font-mono text-[11.5px]"
                  >
                    {!intelStatus.gsc.property_url && (
                      <option value="" disabled>
                        {tr('-- Select matching GSC property --', '-- 请选择匹配的 GSC 资源 --')}
                      </option>
                    )}
                    {intelStatus.gsc.available_properties.map((p) => (
                      <option key={p.site_url} value={p.site_url}>
                        {p.site_url}
                      </option>
                    ))}
                  </select>
                )}
                <button type="button" disabled={!!busyAction} onClick={syncGscNow} className="btn-secondary text-[12px]">
                  <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'gsc-sync' ? 'animate-spin' : ''}`} />
                  {tr('Sync GSC Queries', '同步进站词')}
                </button>
                <ConfirmActionButton
                  compact
                  disabled={!!busyAction}
                  onConfirm={disconnectGsc}
                  icon={<Unplug className="h-3.5 w-3.5 shrink-0" />}
                  ariaLabel={tr('Disconnect GSC', '断开 GSC 授权')}
                  title={tr('Disconnect GSC', '断开 GSC 授权')}
                  confirmLabel={tr('Disconnect?', '确认断开?')}
                />
              </>
            )}
          </div>
        </div>

        {gscBanner && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-[12.5px] ${
              gscBanner.kind === 'ok'
                ? 'border-emerald-500/40 bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
                : 'border-rose-500/40 bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
            }`}
          >
            <span>{gscBanner.text}</span>
            {gscBanner.enableApi && (
              <a
                href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                {tr('Open Google Cloud API Console', '前往 Google Cloud 一键开启 Search Console API')}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {intelStatus?.gsc.connected && !gscPropertyMatchesSite && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-[var(--spec-suspect-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--spec-suspect)]">
            <span>
              {!intelStatus.gsc.property_url
                ? tr(
                    `No verified GSC property matches ${site.domains[0] || site.site_id} yet.`,
                    `当前 Google 账号下尚未验证 ${site.domains[0] || site.site_id} 对应的 GSC 资源，系统已阻止自动绑定其他域名。`
                  )
                : tr(
                    `Selected GSC property (${intelStatus.gsc.property_url}) does not match ${site.domains[0] || site.site_id}.`,
                    `当前选中的 GSC 资源（${intelStatus.gsc.property_url}）与站点域名 ${site.domains[0] || site.site_id} 不匹配。`
                  )}
            </span>
            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              {tr('Open Google Search Console', '前往 Google Search Console 验证')}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {kwNotice && <div className="text-[12.5px] font-medium text-[var(--spec-human)]">{kwNotice}</div>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
            <button
              type="button"
              onClick={() => setKwView('tracked')}
              className={`rounded px-3 py-1.5 font-medium ${
                kwView === 'tracked' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              {tr(`Market Keywords · Vol / CPC / Rank (${keywords.length})`, `追踪词库 · 搜索量 / 单价 / 排名 (${keywords.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setKwView('gsc')}
              className={`rounded px-3 py-1.5 font-medium ${
                kwView === 'gsc' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
              }`}
            >
              {tr(`GSC Real Search Queries (${gscQueries.length})`, `Google 真实进站词 (${gscQueries.length})`)}
            </button>
          </div>
          {intelStatus?.gsc.last_synced_at && (
            <span className="font-mono text-[11.5px] text-[var(--ink-muted)]">
              GSC {tr('synced', '上次同步')}: {formatRelativeTime(intelStatus.gsc.last_synced_at, lang)}
              {intelStatus.gsc.google_email ? ` · ${intelStatus.gsc.google_email}` : ''}
            </span>
          )}
        </div>

        {kwView === 'tracked' ? (
          <div className="space-y-4">
            <form onSubmit={addKeyword} className="grid gap-2.5 sm:grid-cols-12">
              <input
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                placeholder={tr('Add target keyword e.g. online pdf compressor', '输入想查搜索量或排名的词，如 online pdf compressor')}
                aria-label={tr('Keyword phrase', '关键词短语')}
                className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 text-[13px] sm:col-span-5"
              />
              <input
                value={kwPath}
                onChange={(e) => setKwPath(e.target.value)}
                placeholder="/"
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

            {suggestions.length > 0 && (
              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
                <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr('Extracted from site pages (click to track):', '从网站页面提取的候选词（点击加入追踪）：')}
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
                    <th className="px-4 py-2.5">{tr('Keyword & Landing Page', '关键词与着陆页')}</th>
                    <th className="px-3 py-2.5 text-right">{tr('Google Rank', 'Google 排名')}</th>
                    <th className="px-3 py-2.5 text-right">{tr('Monthly Vol & CPC', '月搜索量 & 单价')}</th>
                    <th className="px-3 py-2.5">{tr('Page Fit', '页面匹配度')}</th>
                    <th className="px-3 py-2.5 text-right">{tr('UV & Conv', '人类 UV / 转化')}</th>
                    <th className="px-3 py-2.5 text-right">{tr('AI Crawls', 'AI 抓取')}</th>
                    <th className="px-3 py-2.5 text-right">{tr('Del', '删除')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {keywords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                        {tr(
                          'No keywords yet. Click "Pull Ranked Keywords (DataForSEO)" or add terms above.',
                          '暂无关键词数据。点击「拉取域名已排名词 (DataForSEO)」或手动添加关键词即可查搜索量、CPC 与排名。'
                        )}
                      </td>
                    </tr>
                  ) : (
                    keywords.map((k) => (
                      <tr
                        key={k.id}
                        tabIndex={0}
                        onClick={() => setSelectedKeywordId(k.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedKeywordId(k.id);
                          }
                        }}
                        className={`cursor-pointer transition-colors hover:bg-[var(--bg-inset)] ${
                          selectedKeywordId === k.id ? 'bg-[var(--bg-inset)]/80' : ''
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                            <span>{k.keyword}</span>
                            {k.source && k.source !== 'manual' && (
                              <span className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[10px] font-normal text-[var(--spec-crawler)]">
                                {k.source === 'dataforseo_ranked' ? 'ranked' : k.source}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                            {k.target_path}
                            {(k.top_competitors || []).length > 0 && (
                              <> · vs {k.top_competitors!.slice(0, 2).map((c) => `#${c.position} ${c.domain}`).join(', ')}</>
                            )}
                          </div>
                        </td>
                        <td className="tabular px-3 py-2.5 text-right font-mono">
                          {k.google_rank != null ? (
                            <span className={k.google_rank <= 3 ? 'font-bold text-[var(--spec-human)]' : k.google_rank <= 10 ? 'font-semibold text-[var(--spec-crawler)]' : 'font-semibold text-[var(--spec-suspect)]'}>
                              #{k.google_rank}
                              {k.rank_delta != null && k.rank_delta !== 0 && (
                                <span className={`ml-1 text-[10.5px] ${k.rank_delta > 0 ? 'text-[var(--spec-human)]' : 'text-[var(--spec-bot)]'}`}>
                                  {k.rank_delta > 0 ? `+${k.rank_delta}` : k.rank_delta}
                                </span>
                              )}
                            </span>
                          ) : k.serp_checked_at ? (
                            <span className="text-[11.5px] text-[var(--ink-muted)]">{tr('>20', '前20外')}</span>
                          ) : (
                            <span className="text-[12px] text-[var(--ink-muted)]">—</span>
                          )}
                        </td>
                        <td className="tabular px-3 py-2.5 text-right">
                          {k.search_volume != null ? (
                            <div>
                              <div className="font-mono font-semibold text-[var(--ink-primary)]">
                                {formatCompact(k.search_volume)}/mo
                              </div>
                              <div className="font-mono text-[11px] text-[var(--spec-human)]">
                                {k.cpc_usd != null ? `$${k.cpc_usd.toFixed(2)} CPC` : ''}
                                {k.keyword_difficulty != null ? ` · KD ${k.keyword_difficulty}` : ''}
                              </div>
                            </div>
                          ) : (
                            <span className="font-mono text-[12px] text-[var(--ink-muted)]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {k.last_match_score != null ? (
                            <div className="space-y-0.5">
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
                        <td className="tabular px-3 py-2.5 text-right">
                          <span className="font-semibold">{formatCompact(k.clean_uv)}</span>
                          <span className="ml-1 font-mono text-[11px] text-[var(--spec-human)]">({k.conversion_rate}%)</span>
                        </td>
                        <td className="tabular px-3 py-2.5 text-right font-mono">{k.ai_crawl_hits}</td>
                        <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <ConfirmActionButton
                            compact
                            ariaLabel={tr(`Delete keyword ${k.keyword}`, `删除关键词 ${k.keyword}`)}
                            confirmLabel={tr('Confirm?', '确认?')}
                            onConfirm={() => removeKeyword(k.id)}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {paaPool.length > 0 && (
              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-[12.5px]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr('Google "People Also Ask" Questions to Answer for AI Citations & SEO:', 'Google 真实用户高频追问（可直接补充到页面 H2 / FAQ 抢占 AI 回答引用）：')}
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {paaPool.map((q, idx) => (
                    <div key={`${q.question}-${idx}`} className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
                      <div className="font-semibold text-[var(--ink-primary)]">{q.question}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-[var(--spec-crawler)]">seed: {q.keyword}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {keywords.length > 0 && kwHistory && (
              <SearchGeoTrendChart
                mode="keyword"
                title={tr(`90d Rank & Fit Trend · "${kwHistory.keyword}"`, `90 天排名与页面匹配走势 · 「${kwHistory.keyword}」`)}
                subtitle={tr('Click any keyword row above to inspect its multi-day trend and release pins', '点击上方任意关键词行即可切换查看该词历史排名与发版对比')}
                keywordPoints={kwHistory.points}
                releases={kwHistory.releases}
              />
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">{tr('Incoming Search Query', '真实 Google 进站搜索词')}</th>
                  <th className="px-3 py-2.5 text-right">{tr('Position', '平均排名')}</th>
                  <th className="px-3 py-2.5 text-right">{tr('Clicks', '点击数')}</th>
                  <th className="px-3 py-2.5 text-right">{tr('Impressions', '曝光数')}</th>
                  <th className="px-3 py-2.5 text-right">CTR</th>
                  <th className="px-3 py-2.5 text-right">{tr('Clean UV & Conv', '人类 UV / 转化')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {gscQueries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                      {intelStatus?.gsc.connected
                        ? tr('No Search Console queries synced for this property yet. Click "Sync GSC Queries".', '当前资源暂未拉取到搜索词数据，可点击右上角「同步进站词」。')
                        : tr('Click "Connect Google Search Console" above to import real Google queries, clicks, impressions, and CTR.', '点击右上角「连接 Google Search Console」授权站点后即可同步真实进站查询词。')}
                    </td>
                  </tr>
                ) : (
                  gscQueries.map((q, idx) => (
                    <tr key={`${q.query}-${q.page}-${idx}`}>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--ink-primary)]">
                          <span>{q.query}</span>
                          {q.quick_win && (
                            <span className="rounded bg-[var(--spec-human-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--spec-human)]">
                              Quick Win · #4-#20
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{q.page}</div>
                      </td>
                      <td className="tabular px-3 py-2.5 text-right font-mono font-semibold">#{q.position}</td>
                      <td className="tabular px-3 py-2.5 text-right font-semibold text-[var(--spec-crawler)]">{formatCompact(q.clicks)}</td>
                      <td className="tabular px-3 py-2.5 text-right font-mono">{formatCompact(q.impressions)}</td>
                      <td className="tabular px-3 py-2.5 text-right font-mono">{q.ctr_pct}%</td>
                      <td className="tabular px-3 py-2.5 text-right">
                        <span className="font-semibold">{formatCompact(q.clean_uv)}</span>
                        <span className="ml-1 font-mono text-[11px] text-[var(--spec-human)]">({q.conversion_rate}%)</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
