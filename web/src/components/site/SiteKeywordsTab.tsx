'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flame,
  Globe2,
  Link2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Unplug,
  Wrench,
} from 'lucide-react';
import { ConfirmActionButton } from '@/components/ConfirmActionButton';
import { GscAiPerformance } from '@/components/site/GscAiPerformance';
import { ReadyCopyPackCard } from '@/components/site/ReadyCopyPackCard';
import { SearchGeoTrendChart } from '@/components/site/SearchGeoTrendChart';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch, formatCompact, formatRelativeTime } from '@/lib/api';
import { buildReadyCopyPack } from '@/lib/localize-ui';
import type {
  GscQueryRow,
  GscSummary,
  GrowthRefreshResponse,
  GrowthTaskRow,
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
  focusPath?: string;
  focusBucketOverride?: 'opportunities' | 'low_fit' | 'all' | '';
  focusNonce?: number;
  onTasksUpdated?: (openCount: number, tasks?: GrowthTaskRow[]) => void;
  onCoachRefresh?: () => void;
  onOpenActions?: () => void;
}

type FocusBucket = 'opportunities' | 'low_fit' | 'all';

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

function normalizePagePath(rawPage: string): string {
  try {
    if (rawPage.startsWith('http://') || rawPage.startsWith('https://')) {
      const u = new URL(rawPage);
      return u.pathname || '/';
    }
  } catch {}
  return rawPage.startsWith('/') ? rawPage : `/${rawPage}`;
}

function missingSignalLabels(kw: SiteKeywordRow, tr: (en: string, zh: string) => string): string[] {
  const sig = kw.last_signals || {};
  const missing: string[] = [];
  if (!sig.in_title) missing.push(tr('Missing Title', '缺 Title'));
  if (!sig.in_h1) missing.push(tr('Missing H1', '缺 H1'));
  if (!sig.in_meta) missing.push(tr('Missing Meta', '缺摘要'));
  if (!sig.in_schema) missing.push(tr('Missing Schema', '缺 Schema'));
  return missing;
}

function buildKeywordAiPrompt(host: string, kw: SiteKeywordRow): string {
  const miss = [];
  const sig = kw.last_signals || {};
  if (!sig.in_title) miss.push('<title>');
  if (!sig.in_h1) miss.push('<h1>');
  if (!sig.in_meta) miss.push('meta description');
  if (!sig.in_schema) miss.push('JSON-LD schema');
  const missTxt = miss.length ? ` Missing signals: ${miss.join(', ')}.` : '';
  const missTokens = Array.isArray(sig.missing_tokens) ? sig.missing_tokens.filter(Boolean) : [];
  const tokenTxt = missTokens.length ? ` Missing modifier term(s): ${missTokens.join(', ')}.` : '';
  return `Optimize SSR SEO & GEO copy on ${host}${kw.target_path || '/'} for target keyword "${kw.keyword}" (currently ${kw.last_match_score ?? 'unscored'}/100 fit).${missTxt}${tokenTxt} Include the exact phrase naturally in <title>, <h1>, opening paragraph, and add 2–3 visible FAQs + matching FAQPage JSON-LD without keyword stuffing.`;
}

function buildQueryAiPrompt(host: string, q: GscQueryRow): string {
  const pagePath = normalizePagePath(q.page || '/');
  return `Optimize ${host}${pagePath} for Google Search Console query "${q.query}" (currently ranked #${q.position} with ${q.impressions} impressions and ${q.ctr_pct}% CTR): refine <title> for higher CTR, cover "${q.query}" cleanly in H1/H2, add 2 concise FAQs with FAQPage JSON-LD, and link to it from the homepage or parent category page.`;
}

export function SiteKeywordsTab({
  site,
  period,
  focusPath,
  focusBucketOverride,
  focusNonce = 0,
  onTasksUpdated,
  onCoachRefresh,
  onOpenActions,
}: SiteKeywordsTabProps) {
  const { lang, tr } = useI18n();
  const host = (site.domains?.[0] || site.site_id).replace(/^https?:\/\//, '').split('/')[0];

  const [focusBucket, setFocusBucket] = useState<FocusBucket>('opportunities');
  const [oppViewMode, setOppViewMode] = useState<'by_page' | 'by_query'>('by_page');
  const [showAllOppPages, setShowAllOppPages] = useState(false);
  const [showAllOppQueries, setShowAllOppQueries] = useState(false);
  const [allSubTab, setAllSubTab] = useState<'tracked' | 'gsc'>('tracked');
  const [bucketInitialized, setBucketInitialized] = useState(false);

  const [intelStatus, setIntelStatus] = useState<SearchIntelStatus | null>(null);
  const [gscQueries, setGscQueries] = useState<GscQueryRow[]>([]);
  const [gscSummary, setGscSummary] = useState<GscSummary | null>(null);
  const [gscBanner, setGscBanner] = useState<{ kind: 'ok' | 'err'; text: string; enableApi?: boolean } | null>(null);

  const [keywords, setKeywords] = useState<SiteKeywordRow[]>([]);
  const [suggestions, setSuggestions] = useState<KeywordSuggestion[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [kwInput, setKwInput] = useState('');
  const [kwPath, setKwPath] = useState('/');
  const [kwIntent, setKwIntent] = useState<'commercial' | 'informational' | 'transactional' | 'navigational'>('commercial');
  const [kwNotice, setKwNotice] = useState('');
  const [kwError, setKwError] = useState('');
  const [busyAction, setBusyAction] = useState('');

  const [expandedRowKey, setExpandedRowKey] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string>('');
  const [selectedKeywordId, setSelectedKeywordId] = useState('');
  const [kwHistory, setKwHistory] = useState<KeywordHistoryResponse | null>(null);

  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [moreOpen]);

  const loadKeywordsState = async () => {
    const [stRes, kRes, gRes] = await Promise.all([
      apiFetch<SearchIntelStatus>(`/v1/sites/${site.site_id}/search-intel/status`),
      apiFetch<{ keywords: SiteKeywordRow[] }>(`/v1/sites/${site.site_id}/keywords?period=${period}`),
      apiFetch<{ queries: GscQueryRow[]; summary?: GscSummary }>(`/v1/sites/${site.site_id}/gsc/queries?limit=200`),
    ]);
    setIntelStatus(stRes);
    const kwList = kRes.keywords || [];
    const gscList = gRes.queries || [];
    setKeywords(kwList);
    setGscQueries(gscList);
    setGscSummary(gRes.summary || null);

    if (!bucketInitialized) {
      const hasLowFit = kwList.some((k) => k.last_match_score != null && k.last_match_score < 70);
      if (gscList.length > 0) {
        setFocusBucket('opportunities');
      } else if (hasLowFit) {
        setFocusBucket('low_fit');
      } else {
        setFocusBucket('all');
      }
      setBucketInitialized(true);
    }

    if (kwList.length > 0) {
      setSelectedKeywordId((prev) => (kwList.some((k) => k.id === prev) ? prev : kwList[0].id));
    } else {
      setSelectedKeywordId('');
      setKwHistory(null);
    }
  };

  useEffect(() => {
    setBucketInitialized(false);
    setExpandedRowKey('');
    try {
      const qs = new URLSearchParams(window.location.search);
      const gOk = qs.get('gsc');
      const gErr = qs.get('gsc_error');
      if (gOk === 'connected') {
        setFocusBucket('opportunities');
        setGscBanner({ kind: 'ok', text: tr('Google Search Console connected & synced.', 'Google Search Console 授权连接并同步成功！') });
      } else if (gOk === 'no_match') {
        setGscBanner({
          kind: 'err',
          text: tr(
            'Google account connected, but no verified Search Console property matched this domain yet.',
            '已连接 Google 账号，但名下暂无与当前站点域名匹配的已验证 GSC 资源；请先在 Search Console 完成验证或手动切换。'
          ),
        });
      } else if (gErr === 'api_not_enabled') {
        setGscBanner({
          kind: 'err',
          enableApi: true,
          text: tr(
            'Google Search Console API is not enabled in this Google Cloud project yet. Enable it with 1 click, then refresh.',
            '当前 Google Cloud 项目尚未开启 Search Console API：点击右侧链接启用后，再点「一键刷新」即可。'
          ),
        });
      } else if (gErr) {
        setGscBanner({
          kind: 'err',
          text: tr(`Google Search Console connection error: ${gErr}`, `Google Search Console 授权未完成: ${gErr}`),
        });
      }
    } catch {}
    loadKeywordsState()
      .then(() => setKwError(''))
      .catch((err: unknown) => {
        setKwError(
          err instanceof Error
            ? err.message
            : tr('Failed to load keyword & search intelligence', '加载关键词与搜索曝光数据失败')
        );
      });
  }, [site.site_id, period]);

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
      .catch((err: unknown) => {
        if (active) {
          setKwHistory(null);
          setKwError(
            err instanceof Error
              ? err.message
              : tr('Failed to load keyword rank history', '加载关键词历史排名曲线失败')
          );
        }
      });
    return () => {
      active = false;
    };
  }, [site.site_id, selectedKeywordId]);

  const copyPrompt = (id: string, prompt: string) => {
    navigator.clipboard?.writeText(prompt);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  // Primary zero-cost one-click refresh
  const runFreeRefresh = async () => {
    setBusyAction('refresh');
    setKwNotice('');
    setGscBanner(null);
    try {
      const res = await apiFetch<GrowthRefreshResponse>(`/v1/sites/${site.site_id}/growth/refresh`, {
        method: 'POST',
        body: JSON.stringify({ include_install_check: true, max_paths: 12 }),
      });
      await loadKeywordsState();
      onTasksUpdated?.(Number(res.summary?.open ?? 0), res.tasks);
      setKwNotice(
        tr(
          `Synced ${res.gsc_synced_rows} GSC queries, audited ${res.keywords_checked} keyword matches, and refreshed ${res.generated_count} action items ($0 quota used).`,
          `已自动刷新 ${res.gsc_synced_rows} 条 Google 真实搜索词、体检 ${res.keywords_checked} 个页面匹配度，并更新 ${res.generated_count} 条优先优化行动（本次消耗 0 搜索额度）。`
        )
      );
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Refresh failed', '刷新失败'));
    } finally {
      setBusyAction('');
    }
  };

  // Advanced / paid-quota actions neatly tucked in More menu
  const enrichKeywords = async () => {
    setMoreOpen(false);
    setBusyAction('enrich');
    setKwNotice('');
    try {
      const res = await apiFetch<{
        volume_enriched: number;
        serp_checked: number;
        volume_cache_hits?: number;
        serp_cache_hits?: number;
        keywords: SiteKeywordRow[];
      }>(
        `/v1/sites/${site.site_id}/keywords/enrich`,
        { method: 'POST', body: JSON.stringify({ limit: 10, country: 'US' }) }
      );
      setKeywords(res.keywords || []);
      await loadKeywordsState();
      onCoachRefresh?.();
      const cacheCount = (res.volume_cache_hits || 0) + (res.serp_cache_hits || 0);
      setKwNotice(
        tr(
          `Updated ${res.volume_enriched} search volumes & ${res.serp_checked} live Google ranks${cacheCount > 0 ? ` (${cacheCount} global cache hit(s) · $0)` : ''}.`,
          `已查询并补全 ${res.volume_enriched} 个词的月搜索量与单价，并检测 ${res.serp_checked} 个 Google 当前排名${cacheCount > 0 ? `（命中 ${cacheCount} 次全局缓存，$0 零扣费）` : ''}。`
        )
      );
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Search lookup failed', '查询搜索量与排名失败'));
    } finally {
      setBusyAction('');
    }
  };

  const pullRankedKeywords = async () => {
    setMoreOpen(false);
    setBusyAction('pull');
    setKwNotice('');
    try {
      const res = await apiFetch<{ domain: string; fetched: number; cost_usd: number; keywords: SiteKeywordRow[] }>(
        `/v1/sites/${site.site_id}/keywords/pull-ranked`,
        { method: 'POST', body: JSON.stringify({ limit: 30, country: 'US' }) }
      );
      setKeywords(res.keywords || []);
      await loadKeywordsState();
      onCoachRefresh?.();
      setKwNotice(
        res.fetched > 0
          ? tr(`Imported ${res.fetched} currently ranked keywords for ${res.domain}.`, `已扫描并导入 ${res.domain} 当前在 Google 有排名的 ${res.fetched} 个关键词。`)
          : tr(
              `No Top-100 ranked terms in market database for ${res.domain} yet; rely on your Google Search Console opportunities or Extract Terms.`,
              `${res.domain} 暂未进入第三方前 100 收录库；请直接基于上方真实 Google 曝光词与低分待修页开展优化。`
            )
      );
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Domain scan failed', '扫描域名排名词失败'));
    } finally {
      setBusyAction('');
    }
  };

  const discoverKeywords = async () => {
    setMoreOpen(false);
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

  const syncGscOnly = async () => {
    setMoreOpen(false);
    setBusyAction('gsc-sync');
    setGscBanner(null);
    try {
      const res = await apiFetch<{ synced_rows: number; queries: GscQueryRow[] }>(`/v1/sites/${site.site_id}/gsc/sync`, {
        method: 'POST',
      });
      setGscQueries(res.queries || []);
      await loadKeywordsState();
      onCoachRefresh?.();
      setFocusBucket('opportunities');
      setGscBanner({
        kind: 'ok',
        text: tr(`Synced ${res.synced_rows} real Google queries (28d).`, `已同步最近 28 天 ${res.synced_rows} 条 Google 真实搜索词。`),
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
      onCoachRefresh?.();
    } catch (err: unknown) {
      setGscBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Property update failed' });
    } finally {
      setBusyAction('');
    }
  };

  const disconnectGsc = async () => {
    setMoreOpen(false);
    setBusyAction('gsc-del');
    try {
      await apiFetch(`/v1/sites/${site.site_id}/gsc`, { method: 'DELETE' });
      setGscQueries([]);
      await loadKeywordsState();
      onCoachRefresh?.();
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
      setShowAddForm(false);
      await loadKeywordsState();
      setKwNotice(tr('Added to tracked keywords. Click Free Refresh to evaluate page alignment.', '已加入关注词库，点「一键刷新」可立即核验页面匹配度。'));
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Add failed', '添加失败'));
    }
  };

  const trackFromGscQuery = async (q: GscQueryRow) => {
    const targetPath = normalizePagePath(q.page || '/');
    try {
      await apiFetch(`/v1/sites/${site.site_id}/keywords`, {
        method: 'POST',
        body: JSON.stringify({
          keyword: q.query,
          target_path: targetPath,
          intent: 'commercial',
        }),
      });
      await loadKeywordsState();
      setKwNotice(tr(`Added "${q.query}" -> ${targetPath} to tracked focus list.`, `已将「${q.query}」绑定页面 ${targetPath} 加入追踪优化。`));
    } catch (err: unknown) {
      setKwNotice(err instanceof Error ? err.message : tr('Track failed', '添加失败'));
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

  const trackedKeySet = useMemo(
    () => new Set(keywords.map((k) => k.keyword.trim().toLowerCase())),
    [keywords]
  );

  // Prioritized Search Opportunities: strike_zone -> low_ctr -> rising -> remaining by impressions
  const opportunityQueries = useMemo(() => {
    const tierOrder: Record<string, number> = {
      strike_zone: 0,
      low_ctr: 1,
      rising: 2,
      winning: 3,
      discovery: 4,
    };
    const qLower = searchTerm.trim().toLowerCase();
    return [...gscQueries]
      .filter((q) => !qLower || q.query.toLowerCase().includes(qLower) || q.page.toLowerCase().includes(qLower))
      .sort((a, b) => {
        const ta = tierOrder[a.opportunity_tier || (a.quick_win ? 'strike_zone' : 'discovery')] ?? 4;
        const tb = tierOrder[b.opportunity_tier || (b.quick_win ? 'strike_zone' : 'discovery')] ?? 4;
        if (ta !== tb) return ta - tb;
        if (b.impressions !== a.impressions) return b.impressions - a.impressions;
        return a.position - b.position;
      });
  }, [gscQueries, searchTerm]);

  const highPriorityGscCount = useMemo(
    () =>
      gscQueries.filter(
        (q) =>
          q.quick_win ||
          q.opportunity_tier === 'strike_zone' ||
          q.opportunity_tier === 'low_ctr' ||
          q.opportunity_tier === 'rising' ||
          (q.position > 0 && q.position <= 35 && q.impressions >= 3)
      ).length,
    [gscQueries]
  );

  const pageOpportunityGroups = useMemo(() => {
    const byPath = new Map<
      string,
      {
        path: string;
        queries: GscQueryRow[];
        totalImpressions: number;
        totalClicks: number;
        bestPosition: number;
        highPriorityCount: number;
        topQuery: GscQueryRow;
      }
    >();
    for (const q of opportunityQueries) {
      const p = normalizePagePath(q.page || '/');
      const isHigh =
        q.quick_win ||
        q.opportunity_tier === 'strike_zone' ||
        q.opportunity_tier === 'low_ctr' ||
        q.opportunity_tier === 'rising' ||
        (q.position > 0 && q.position <= 35 && q.impressions >= 3);
      const existing = byPath.get(p);
      if (!existing) {
        byPath.set(p, {
          path: p,
          queries: [q],
          totalImpressions: q.impressions || 0,
          totalClicks: q.clicks || 0,
          bestPosition: q.position > 0 ? q.position : 999,
          highPriorityCount: isHigh ? 1 : 0,
          topQuery: q,
        });
      } else {
        existing.queries.push(q);
        existing.totalImpressions += q.impressions || 0;
        existing.totalClicks += q.clicks || 0;
        if (q.position > 0 && q.position < existing.bestPosition) existing.bestPosition = q.position;
        if (isHigh) existing.highPriorityCount += 1;
        if ((q.impressions || 0) > (existing.topQuery.impressions || 0)) existing.topQuery = q;
      }
    }
    const tierRank: Record<string, number> = {
      strike_zone: 0,
      low_ctr: 1,
      rising: 2,
      winning: 3,
      discovery: 4,
    };
    const qTier = (q: GscQueryRow) =>
      q.opportunity_tier || (q.quick_win ? 'strike_zone' : q.position <= 35 && q.impressions >= 3 ? 'rising' : 'discovery');
    const pickBestQuery = (list: GscQueryRow[]) => {
      return [...list].sort((a, b) => {
        const ra = tierRank[qTier(a)] ?? 4;
        const rb = tierRank[qTier(b)] ?? 4;
        if (ra !== rb) return ra - rb;
        return (b.impressions || 0) - (a.impressions || 0);
      })[0];
    };
    return Array.from(byPath.values())
      .map((g) => {
        const sortedQ = [...g.queries].sort((a, b) => (b.impressions || 0) - (a.impressions || 0));
        return {
          ...g,
          queries: sortedQ,
          topQuery: sortedQ[0] || g.topQuery,
          bestTierQuery: pickBestQuery(sortedQ) || g.topQuery,
        };
      })
      .sort((a, b) => {
        const ha = a.highPriorityCount > 0 ? 1 : 0;
        const hb = b.highPriorityCount > 0 ? 1 : 0;
        if (hb !== ha) return hb - ha;
        if (b.totalImpressions !== a.totalImpressions) return b.totalImpressions - a.totalImpressions;
        return a.bestPosition - b.bestPosition;
      });
  }, [opportunityQueries]);

  useEffect(() => {
    if (!focusNonce) return;
    if (focusBucketOverride === 'low_fit') {
      setFocusBucket('low_fit');
      return;
    }
    if (focusPath && pageOpportunityGroups.length > 0) {
      const idx = pageOpportunityGroups.findIndex((g) => g.path === focusPath);
      if (idx >= 0) {
        if (idx >= 10) setShowAllOppPages(true);
        setFocusBucket('opportunities');
        setOppViewMode('by_page');
        setExpandedRowKey(`page:${focusPath}`);
        requestAnimationFrame(() => {
          document.getElementById(`opp-row-${focusPath}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
      }
    }
  }, [focusNonce, focusPath, focusBucketOverride, pageOpportunityGroups]);

  // Low-fit pages requiring topical Title/H1/Schema alignment (<70 match score), worst first
  const lowFitKeywords = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return keywords
      .filter((k) => k.last_match_score != null && k.last_match_score < 70)
      .filter((k) => !qLower || k.keyword.toLowerCase().includes(qLower) || k.target_path.toLowerCase().includes(qLower))
      .sort((a, b) => (a.last_match_score ?? 100) - (b.last_match_score ?? 100));
  }, [keywords, searchTerm]);

  const filteredTracked = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return keywords.filter(
      (k) => !qLower || k.keyword.toLowerCase().includes(qLower) || k.target_path.toLowerCase().includes(qLower)
    );
  }, [keywords, searchTerm]);

  const paaPool = useMemo(
    () => keywords.flatMap((k) => (k.paa_questions || []).map((q) => ({ keyword: k.keyword, ...q }))).slice(0, 6),
    [keywords]
  );

  const gscPropertyMatchesSite = intelStatus?.gsc.connected
    ? gscPropertyMatchesDomains(intelStatus.gsc.property_url, site.domains)
    : true;

  const getTierBadge = (q: GscQueryRow) => {
    const tier = q.opportunity_tier || (q.quick_win ? 'strike_zone' : q.position <= 35 ? 'rising' : 'discovery');
    switch (tier) {
      case 'strike_zone':
        return {
          label: tr('Strike Zone · #4-#20', '差一点进首页前3'),
          cls: 'bg-[var(--spec-human-soft)] text-[var(--spec-human)] border-emerald-500/30',
        };
      case 'low_ctr':
        return {
          label: tr('Boost Title CTR', '高曝光低点击'),
          cls: 'bg-[var(--spec-suspect-soft)] text-[var(--spec-suspect)] border-amber-500/30',
        };
      case 'rising':
        return {
          label: tr('Rising Page 2–3', '第 2-3 页可冲刺'),
          cls: 'bg-[var(--spec-crawler-soft)] text-[var(--spec-crawler)] border-cyan-500/30',
        };
      case 'winning':
        return {
          label: tr('Top 3 Winner', '首页前 3 赢家'),
          cls: 'bg-[var(--spec-human-soft)] text-[var(--spec-human)] border-emerald-500/20',
        };
      default:
        return {
          label: tr('Has Impressions', '已有真实曝光'),
          cls: 'bg-[var(--bg-inset)] text-[var(--ink-secondary)] border-[var(--border-hairline)]',
        };
    }
  };

  return (
    <div className="space-y-5">
      <section className="panel space-y-5 p-5 sm:p-6">
        {/* Clean Customer-Centric Header (Zero Internal Vendor Badges) */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--ink-primary)]">
                <TrendingUp className="h-4 w-4 text-[var(--spec-human)]" />
                {tr('Google Search Exposure & Growth Opportunities', 'Google 曝光与关键词增长机会')}
              </h2>
              {intelStatus?.gsc.connected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-[var(--spec-human-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--spec-human)]">
                  {tr('Google Search Console Connected', 'GSC 已连接 · 自动同步')}
                  {intelStatus.gsc.last_synced_at
                    ? ` · ${formatRelativeTime(intelStatus.gsc.last_synced_at, lang)}`
                    : ''}
                </span>
              ) : (
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  {tr('GSC Not Connected Yet', '尚未连接 GSC')}
                </span>
              )}
            </div>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              {tr(
                'Surfaces real Google queries closest to Page 1 and flags landing pages with missing Titles, H1s, or FAQ Schema—plus ready-to-paste AI fix instructions.',
                '自动聚合 Google 真实曝光词与页面匹配度体检，直接告诉你改哪些页面的 Title / H1 / FAQ 最容易涨访问量。'
              )}
            </p>
          </div>

          {/* Minimal Action Bar: 1 Primary Action + Compact Add + Overflow More Menu */}
          <div className="flex flex-wrap items-center gap-2">
            {!intelStatus?.gsc.connected ? (
              <a
                href={`/v1/sites/${encodeURIComponent(site.site_id)}/gsc/start`}
                className="btn-primary text-[12px]"
              >
                <Link2 className="h-3.5 w-3.5" />
                {tr('Connect Google Search Console', '连接 Google Search Console')}
              </a>
            ) : (
              <button
                type="button"
                disabled={!!busyAction}
                onClick={runFreeRefresh}
                className="btn-primary text-[12px]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
                {busyAction === 'refresh'
                  ? tr('Refreshing & Checking...', '体检刷新中...')
                  : tr('Free One-Click Refresh', '一键刷新曝光与体检（免费）')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="btn-secondary text-[12px]"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr('Add Keyword', '添加关注词')}
            </button>

            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
                className="btn-secondary px-2.5 text-[12px]"
              >
                <MoreHorizontal className="h-4 w-4" />
                <span>{tr('More', '更多操作')}</span>
              </button>

              {moreOpen && (
                <div className="absolute right-0 z-30 mt-2 w-72 space-y-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 shadow-xl">
                  <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    {tr('On-Demand Search Tools', '按需深度扫描工具')}
                  </div>
                  <button
                    type="button"
                    disabled={!!busyAction || keywords.length === 0}
                    onClick={enrichKeywords}
                    className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-[var(--bg-inset)] disabled:opacity-45"
                  >
                    <span className="flex items-start gap-2">
                      <Search className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--spec-crawler)]" />
                      <span>
                        <span className="block font-medium text-[var(--ink-primary)]">
                          {tr('Fetch Vol, CPC & Live Rank', '查搜索量、单价与实时排名')}
                        </span>
                        <span className="block text-[10.5px] text-[var(--ink-muted)]">
                          {tr('Use once after adding words · 30d global cache = $0', '新加词时点 1 次 · 30天全局缓存命中 $0')}
                        </span>
                      </span>
                    </span>
                    {intelStatus && (
                      <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                        {intelStatus.serp_checks_today}/{intelStatus.serp_checks_limit}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!!busyAction}
                    onClick={pullRankedKeywords}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-[var(--bg-inset)] disabled:opacity-45"
                  >
                    <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--spec-human)]" />
                    <span>
                      <span className="block font-medium text-[var(--ink-primary)]">
                        {tr('Import Ranked Domain Terms', '扫描全站已进入前100词')}
                      </span>
                      <span className="block text-[10.5px] text-[var(--ink-muted)]">
                        {tr('Run monthly once domain is 2+ weeks old', '域名上线满 2 周后每月点 1 次')}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!!busyAction}
                    onClick={discoverKeywords}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-[var(--bg-inset)] disabled:opacity-45"
                  >
                    <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--spec-crawler)]" />
                    <span>
                      <span className="block font-medium text-[var(--ink-primary)]">
                        {tr('Extract Keywords From Pages', '从网页 HTML 提取候选词')}
                      </span>
                      <span className="block text-[10.5px] text-[var(--ink-muted)]">
                        {tr('Free helper when unsure what to track', '不知追踪什么词时点 · 免费')}
                      </span>
                    </span>
                  </button>

                  {intelStatus?.gsc.connected && (
                    <>
                      <div className="my-1 border-t border-[var(--border-hairline)]" />
                      <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        Google Search Console
                      </div>
                      {(intelStatus.gsc.available_properties || []).length > 0 && (
                        <div className="px-2 py-1">
                          <select
                            aria-label={tr('Select Search Console property', '选择 GSC 资源域名')}
                            value={intelStatus.gsc.property_url}
                            onChange={(e) => changeGscProperty(e.target.value)}
                            className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1.5 font-mono text-[11px]"
                          >
                            {!intelStatus.gsc.property_url && (
                              <option value="" disabled>
                                {tr('-- Select property --', '-- 请选择 GSC 资源 --')}
                              </option>
                            )}
                            {intelStatus.gsc.available_properties.map((p) => (
                              <option key={p.site_url} value={p.site_url}>
                                {p.site_url}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={!!busyAction}
                        onClick={syncGscOnly}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {tr('Sync GSC Queries Only', '仅手动同步 GSC')}
                      </button>
                      <div className="flex items-center justify-between px-2.5 py-1 text-[11px] text-[var(--ink-muted)]">
                        <span className="truncate">{intelStatus.gsc.google_email || 'GSC'}</span>
                        <ConfirmActionButton
                          compact
                          disabled={!!busyAction}
                          onConfirm={disconnectGsc}
                          icon={<Unplug className="h-3.5 w-3.5 shrink-0" />}
                          ariaLabel={tr('Disconnect GSC', '断开 GSC 授权')}
                          title={tr('Disconnect GSC', '断开 GSC 授权')}
                          confirmLabel={tr('Disconnect?', '确认断开?')}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Status / Alert Banners */}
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
                {tr('Enable Google Search Console API', '前往 Google Cloud 开启 Search Console API')}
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
                    `No verified GSC property matches ${host} yet.`,
                    `当前 Google 账号下尚未验证 ${host} 对应的 GSC 资源，请从「更多操作」选择或前往 GSC 验证。`
                  )
                : tr(
                    `Selected GSC property (${intelStatus.gsc.property_url}) does not match ${host}.`,
                    `当前选中的 GSC 资源（${intelStatus.gsc.property_url}）与站点域名 ${host} 不匹配。`
                  )}
            </span>
            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              {tr('Open Search Console', '前往 Search Console')}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {kwError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-bot)]">
            <span>{kwError}</span>
            <button
              type="button"
              onClick={() => {
                setKwError('');
                void loadKeywordsState().catch((err: unknown) => {
                  setKwError(err instanceof Error ? err.message : tr('Reload failed', '重新加载失败'));
                });
              }}
              className="underline"
            >
              {tr('Retry', '重试')}
            </button>
          </div>
        )}

        {kwNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/30 bg-[var(--spec-human-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--spec-human)]">
            <span>{kwNotice}</span>
            {onOpenActions && (
              <button type="button" onClick={onOpenActions} className="inline-flex items-center gap-1 font-semibold underline">
                {tr('Open Growth Plan →', '查看行动清单 →')}
              </button>
            )}
          </div>
        )}

        {/* Collapsible Add Keyword Drawer */}
        {showAddForm && (
          <form onSubmit={addKeyword} className="grid gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 sm:grid-cols-12">
            <input
              value={kwInput}
              onChange={(e) => setKwInput(e.target.value)}
              placeholder={tr('Target keyword e.g. online bingo cards', '输入关注关键词，例如 online bingo cards')}
              aria-label={tr('Keyword phrase', '关键词短语')}
              className="min-h-[38px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] sm:col-span-5"
            />
            <input
              value={kwPath}
              onChange={(e) => setKwPath(e.target.value)}
              placeholder="/landing-page"
              aria-label={tr('Target page path', '目标着陆页路径')}
              className="min-h-[38px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[12.5px] sm:col-span-3"
            />
            <select
              value={kwIntent}
              onChange={(e) => setKwIntent(e.target.value as typeof kwIntent)}
              aria-label={tr('Keyword intent', '搜索意图')}
              className="min-h-[38px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] sm:col-span-2"
            >
              <option value="commercial">commercial</option>
              <option value="informational">informational</option>
              <option value="transactional">transactional</option>
              <option value="navigational">navigational</option>
            </select>
            <button type="submit" className="btn-primary min-h-[38px] sm:col-span-2">
              <Plus className="h-3.5 w-3.5" />
              {tr('Track', '添加')}
            </button>
          </form>
        )}

        {suggestions.length > 0 && (
          <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3">
            <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {tr('Extracted from your site HTML (click to track):', '从网站页面自动识别的核心词（点击加入追踪）：')}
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

        {/* 28-Day Google Search Summary KPI Strip */}
        {intelStatus?.gsc.connected && gscSummary && (
          <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Google 28d Impressions', 'Google 28天总展示')}</div>
              <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
                {formatCompact(gscSummary.total_impressions)}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                {(gscSummary.anonymized_impressions ?? 0) > 0
                  ? tr(
                      `${gscSummary.query_count} queries · incl. ${formatCompact(gscSummary.anonymized_impressions!)} anonymized`,
                      `${gscSummary.query_count} 个展示词 · 含 ${formatCompact(gscSummary.anonymized_impressions!)} 匿名长尾`
                    )
                  : `${gscSummary.query_count} ${tr('queries indexed', '个展示词')}`}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Google Clicks / CTR', '总点击与点击率')}</div>
              <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
                {formatCompact(gscSummary.total_clicks)}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                {(gscSummary.anonymized_clicks ?? 0) > 0
                  ? tr(
                      `${gscSummary.avg_ctr_pct}% avg CTR · incl. ${gscSummary.anonymized_clicks} anon`,
                      `${gscSummary.avg_ctr_pct}% 平均 CTR · 含 ${gscSummary.anonymized_clicks} 匿名点击`
                    )
                  : `${gscSummary.avg_ctr_pct}% ${tr('avg CTR', '平均 CTR')}`}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('GSC positions 1–10', 'GSC 排名 1–10 的词')}</div>
              <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--ink-primary)]">
                {gscSummary.top10_queries}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                {tr('Avg rank', '平均排名')} #{gscSummary.avg_position || '—'}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Page 2–3 Striking (#11–30)', '第 2–3 页潜力词')}</div>
              <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-suspect)]">
                {gscSummary.page2_3_queries}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">{tr('Ready to push onto Page 1', '重点冲刺首页池')}</div>
            </div>
          </div>
        )}

        {intelStatus?.site_id === site.site_id && intelStatus.gsc.connected && gscPropertyMatchesSite && (
          <GscAiPerformance key={site.site_id + ':' + intelStatus.gsc.property_url} siteId={site.site_id} />
        )}

        {/* Decision Bucket Selector + Quick Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 text-[12px]">
            <button
              type="button"
              onClick={() => setFocusBucket('opportunities')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                focusBucket === 'opportunities'
                  ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              {tr(
                `Page-1 Opportunities (${highPriorityGscCount || gscQueries.length})`,
                `冲首页与上升机会 (${highPriorityGscCount || gscQueries.length})`
              )}
            </button>
            <button
              type="button"
              onClick={() => setFocusBucket('low_fit')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                focusBucket === 'low_fit'
                  ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              {tr(`Low-Fit Pages to Fix (${lowFitKeywords.length})`, `主题跑偏待修复 (${lowFitKeywords.length})`)}
            </button>
            <button
              type="button"
              onClick={() => setFocusBucket('all')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                focusBucket === 'all'
                  ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tr(`All Keywords & Trends (${keywords.length})`, `全部词库与 90 天走势 (${keywords.length})`)}
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[12px]">
            <Search className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <input
              aria-label={tr('Filter keywords or paths', '筛选关键词或着陆页')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={tr('Filter keyword or URL...', '搜关键词或路径...')}
              className="w-40 bg-transparent text-[12.5px] outline-none"
            />
          </div>
        </div>

        {/* BUCKET 1: GSC PAGE-1 OPPORTUNITIES */}
        {focusBucket === 'opportunities' && (
          <div className="space-y-3">
            {opportunityQueries.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setOppViewMode('by_page')}
                    className={`rounded px-3 py-1 font-medium transition-colors ${
                      oppViewMode === 'by_page'
                        ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tr(`Group by Landing Page (${pageOpportunityGroups.length} pages)`, `按着陆页合并改 (${pageOpportunityGroups.length} 页)`)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOppViewMode('by_query')}
                    className={`rounded px-3 py-1 font-medium transition-colors ${
                      oppViewMode === 'by_query'
                        ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tr(`Individual Queries (${opportunityQueries.length})`, `按单个搜索词 (${opportunityQueries.length})`)}
                  </button>
                </div>
                <span className="text-[11.5px] text-[var(--ink-muted)]">
                  {oppViewMode === 'by_page'
                    ? tr('Bundles multiple search terms hitting the same URL so you edit once per page.', '自动把命中同一页面的多个搜索词打包合并，改一次页面同时撬动整批词。')
                    : tr('Sorted closest to Page 1 first.', '按最容易冲上首页前 3 名排序。')}
                </span>
              </div>
            )}

            {opportunityQueries.length === 0 ? (
              <div className="rounded-lg border border-[var(--border-hairline)] px-4 py-8 text-center text-[13px] text-[var(--ink-muted)]">
                {intelStatus?.gsc.connected
                  ? tr(
                      'No Search Console impressions synced yet. Click "Free One-Click Refresh" above or give Google a few days after indexing.',
                      '暂未拉取到 Google 曝光词。点击上方「一键刷新曝光与体检」，或等待新页面被 Google 收录曝光。'
                    )
                  : tr(
                      'Connect Google Search Console above to unlock real Google queries sorted by closest Page-1 opportunities.',
                      '先点击右上角「连接 Google Search Console」，系统会自动按「最容易冲首页/高曝光低点击」排序展示真实增长机会。'
                    )}
              </div>
            ) : oppViewMode === 'by_page' ? (
              <div className="space-y-3">
                {(showAllOppPages ? pageOpportunityGroups : pageOpportunityGroups.slice(0, 10)).map((group) => {
                  const rowKey = `page:${group.path}`;
                  const isOpen = expandedRowKey === rowKey;
                  const badge = getTierBadge(group.bestTierQuery);
                  const copyPack = isOpen
                    ? buildReadyCopyPack({
                        siteName: site.name,
                        host,
                        path: group.path,
                        keyword: group.topQuery.query,
                        extraKeywords: group.queries.slice(1, 3).map((q) => q.query),
                        lang,
                      })
                    : null;
                  const bundledPrompt = `Optimize ${host}${group.path} for its top Google Search Console queries: ${group.queries
                    .slice(0, 4)
                    .map((q) => `"${q.query}" (#${q.position}, ${q.impressions} impr)`)
                    .join(', ')}. Align <title>, <h1>, opening copy, and add 2-3 concise FAQs with FAQPage JSON-LD.`;
                  return (
                    <div key={group.path} id={`opp-row-${group.path}`} className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[13.5px] font-semibold text-[var(--ink-primary)]">{group.path}</span>
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="rounded bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                              {tr(`${group.queries.length} queries`, `汇聚 ${group.queries.length} 个曝光词`)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {group.queries.slice(0, 3).map((q) => (
                              <span
                                key={`${group.path}-${q.query}`}
                                className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 text-[11.5px] text-[var(--ink-secondary)]"
                              >
                                {q.query} <span className="font-mono text-[var(--ink-muted)]">#{q.position} · {q.impressions}展</span>
                              </span>
                            ))}
                            {group.queries.length > 3 && (
                              <span className="px-1 py-0.5 text-[11.5px] text-[var(--ink-muted)]">
                                +{group.queries.length - 3}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-4">
                          <div className="text-right font-mono text-[12px]">
                            <div className="font-semibold text-[var(--ink-primary)]">
                              {formatCompact(group.totalImpressions)} {tr('impr', '展示')} ·{' '}
                              <span className="text-[var(--spec-human)]">{formatCompact(group.totalClicks)} {tr('clk', '点击')}</span>
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)]">
                              {tr('Best rank', '最佳排名')} #{group.bestPosition === 999 ? '—' : group.bestPosition}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setExpandedRowKey(isOpen ? '' : rowKey)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--spec-human)]/45 bg-[var(--spec-human-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--spec-human)] transition-colors hover:bg-[var(--spec-human-soft)]/80"
                          >
                            {isOpen ? tr('Hide Copy', '收起方案') : tr('How to Fix', '怎么改')}
                            {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>
                      {isOpen && copyPack && (
                        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-inset)]/40 p-4">
                          <ReadyCopyPackCard pack={copyPack} aiPrompt={bundledPrompt} />
                        </div>
                      )}
                    </div>
                  );
                })}
                {pageOpportunityGroups.length > 10 && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllOppPages((v) => !v)}
                      className="btn-secondary text-[12px]"
                    >
                      {showAllOppPages
                        ? tr('Show Top 10 Pages Only', '仅显示前 10 个核心页面')
                        : tr(`Show All ${pageOpportunityGroups.length} Landing Pages`, `展开全部 ${pageOpportunityGroups.length} 个曝光页面`)}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)]">
                  <table className="w-full min-w-[680px] text-left text-[13px]">
                    <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                      <tr>
                        <th className="px-4 py-2.5">{tr('Real Google Search Query & Page', '真实搜索词与着陆页')}</th>
                        <th className="px-3 py-2.5">{tr('Opportunity', '机会诊断')}</th>
                        <th className="px-3 py-2.5 text-right">{tr('Pos', '排名')}</th>
                        <th className="px-3 py-2.5 text-right">{tr('Impr / Clicks', '曝光 / 点击')}</th>
                        <th className="px-3 py-2.5 text-right">{tr('Next Action', '下一步怎么干')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {(showAllOppQueries ? opportunityQueries : opportunityQueries.slice(0, 15)).map((q, idx) => {
                        const rowKey = `opp:${q.query}:${q.page}:${idx}`;
                        const isOpen = expandedRowKey === rowKey;
                        const badge = getTierBadge(q);
                        const alreadyTracked = trackedKeySet.has(q.query.trim().toLowerCase());
                        const pagePath = normalizePagePath(q.page || '/');
                        const copyPack = isOpen
                          ? buildReadyCopyPack({
                              siteName: site.name,
                              host,
                              path: pagePath,
                              keyword: q.query,
                              lang,
                            })
                          : null;
                        return (
                          <React.Fragment key={rowKey}>
                            <tr className="hover:bg-[var(--bg-inset)]/50">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-[var(--ink-primary)]">{q.query}</div>
                                <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{pagePath}</div>
                              </td>
                              <td className="px-3 py-3">
                                <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </td>
                              <td className="tabular px-3 py-3 text-right font-mono font-bold text-[var(--ink-primary)]">
                                #{q.position}
                              </td>
                              <td className="tabular px-3 py-3 text-right font-mono">
                                <span className="font-semibold text-[var(--ink-primary)]">{formatCompact(q.impressions)}</span>
                                <span className="mx-1 text-[var(--ink-muted)]">/</span>
                                <span className="text-[var(--spec-human)]">{formatCompact(q.clicks)}</span>
                                <div className="text-[10.5px] text-[var(--ink-muted)]">{q.ctr_pct}% CTR</div>
                              </td>
                              <td className="px-3 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {alreadyTracked ? (
                                    <span className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--spec-human)]">
                                      <Check className="h-3 w-3" />
                                      {tr('Tracked', '已追踪')}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => trackFromGscQuery(q)}
                                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-1 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                                    >
                                      + {tr('Track', '追踪')}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setExpandedRowKey(isOpen ? '' : rowKey)}
                                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--spec-human)] hover:border-[var(--spec-human)]"
                                  >
                                    {tr('How to boost', '怎么优化')}
                                    {isOpen ? <ChevronUp className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isOpen && copyPack && (
                              <tr className="bg-[var(--bg-inset)]/40">
                                <td colSpan={5} className="px-4 py-3.5">
                                  <ReadyCopyPackCard pack={copyPack} aiPrompt={buildQueryAiPrompt(host, q)} />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {opportunityQueries.length > 15 && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAllOppQueries((v) => !v)}
                      className="btn-secondary text-[12px]"
                    >
                      {showAllOppQueries
                        ? tr('Show Top 15 Only', '收起仅看前 15 个重点词')
                        : tr(`Load All ${opportunityQueries.length} Queries`, `展开查看全部 ${opportunityQueries.length} 个词`)}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* BUCKET 2: LOW-FIT TRACKED PAGES WITH INLINE FIX GUIDES */}
        {focusBucket === 'low_fit' && (
          <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)]">
            <table className="w-full min-w-[680px] text-left text-[13px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">{tr('Target Keyword & Landing Page', '目标关键词与着陆页')}</th>
                  <th className="px-3 py-2.5">{tr('Fit Score', '页面匹配分')}</th>
                  <th className="px-3 py-2.5">{tr('What Is Missing (Plain Diagnosis)', '到底缺了什么')}</th>
                  <th className="px-3 py-2.5 text-right">{tr('Fix & Clean Up', '怎么改 / 删除')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {lowFitKeywords.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[var(--ink-muted)]">
                      {keywords.length === 0
                        ? tr('No tracked keywords yet. Track a keyword above or from Google Search Opportunities.', '暂无追踪词库；可从上方「冲首页与上升机会」一键追踪。')
                        : tr('Great news — none of your checked landing pages scored below 70/100!', '太棒了！当前已体检页面的关键词匹配度均已达到 70/100 以上。')}
                    </td>
                  </tr>
                ) : (
                  lowFitKeywords.map((k) => {
                    const rowKey = `fix:${k.id}`;
                    const isOpen = expandedRowKey === rowKey;
                    const missBadges = missingSignalLabels(k, tr);
                    const missTokens = Array.isArray(k.last_signals?.missing_tokens)
                      ? k.last_signals.missing_tokens.filter(Boolean)
                      : [];
                    return (
                      <React.Fragment key={k.id}>
                        <tr className="hover:bg-[var(--bg-inset)]/50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[var(--ink-primary)]">{k.keyword}</div>
                            <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{k.target_path}</div>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`tabular font-mono text-[14px] font-bold ${scoreTone(k.last_match_score ?? 0)}`}>
                              {k.last_match_score}/100
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1">
                              {missTokens.length > 0 && (
                                <span className="rounded border border-amber-500/35 bg-[var(--spec-suspect-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--spec-suspect)]">
                                  {tr(`Missing term: ${missTokens.join(', ')}`, `缺少词：${missTokens.join(' / ')}`)}
                                </span>
                              )}
                              {missBadges.map((m) => (
                                <span
                                  key={m}
                                  className="rounded border border-rose-500/30 bg-[var(--spec-bot-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--spec-bot)]"
                                >
                                  {m}
                                </span>
                              ))}
                              {missBadges.length === 0 && missTokens.length === 0 && (
                                <span className="text-[12px] text-[var(--ink-secondary)]">
                                  {tr('Needs stronger keyword depth in H2/copy', '正文 H2/段落相关性偏弱')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setExpandedRowKey(isOpen ? '' : rowKey)}
                                className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--spec-human)] hover:border-[var(--spec-human)]"
                              >
                                {tr('See how to fix', '查看怎么改')}
                                {isOpen ? <ChevronUp className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                              </button>
                              <ConfirmActionButton
                                compact
                                ariaLabel={tr(`Delete keyword ${k.keyword}`, `删除关键词 ${k.keyword}`)}
                                confirmLabel={tr('Confirm?', '确认?')}
                                onConfirm={() => removeKeyword(k.id)}
                              />
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-[var(--bg-inset)]/70">
                            <td colSpan={4} className="px-4 py-3.5">
                              <div className="flex flex-wrap items-start justify-between gap-4">
                                <div className="max-w-2xl space-y-1.5 text-[12.5px] text-[var(--ink-secondary)]">
                                  <div className="font-semibold text-[var(--ink-primary)]">
                                    {tr(
                                      `Why ${k.target_path} scored ${k.last_match_score}/100 for "${k.keyword}":`,
                                      `为什么「${k.target_path}」仅匹配 ${k.last_match_score}/100：`
                                    )}
                                  </div>
                                  <p className="m-0">
                                    {tr(
                                      `Target page ${k.target_path} is missing "${k.keyword}"${missTokens.length ? ` (especially modifier term${missTokens.length > 1 ? 's' : ''}: ${missTokens.join(', ')})` : ''} across: ${missBadges.join(', ') || 'heading & body density'}. If "${k.keyword}" belongs on this page, update its Title/H1; if it is a separate topic, point it to a dedicated sub-page instead.`,
                                      `当前落地页 ${k.target_path} 在 ${missBadges.join('、') || '正文相关性'} 中没有清晰覆盖「${k.keyword}」${missTokens.length ? `（标题/H1 当前缺少限定词：${missTokens.join(' / ')}）` : ''}。如果这就是该页核心词，请直接按下面指令修正；如果是长尾分支词，建议新建子页或补充 H2 专题。`
                                    )}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => copyPrompt(rowKey, buildKeywordAiPrompt(host, k))}
                                  className="btn-primary shrink-0 text-[12px]"
                                >
                                  {copiedId === rowKey ? <Check className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                                  {copiedId === rowKey ? tr('Copied Prompt ✓', '已复制指令 ✓') : tr('Copy AI Fix Prompt', '复制给 AI 自动修')}
                                </button>
                              </div>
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
        )}

        {/* BUCKET 3: ALL TRACKED KEYWORDS, TREND CHART & ALL GSC QUERIES */}
        {focusBucket === 'all' && (
          <div className="space-y-4">
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setAllSubTab('tracked')}
                className={`rounded px-3 py-1 font-medium ${
                  allSubTab === 'tracked' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                }`}
              >
                {tr(`Tracked Focus List (${filteredTracked.length})`, `追踪词库 (${filteredTracked.length})`)}
              </button>
              <button
                type="button"
                onClick={() => setAllSubTab('gsc')}
                className={`rounded px-3 py-1 font-medium ${
                  allSubTab === 'gsc' ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                }`}
              >
                {tr(`All GSC Queries (${opportunityQueries.length})`, `全部 GSC 进站词 (${opportunityQueries.length})`)}
              </button>
            </div>

            {allSubTab === 'tracked' ? (
              <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)]">
                <table className="w-full min-w-[680px] text-left text-[13px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">{tr('Keyword & Landing Page', '关键词与着陆页')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('Google Rank', 'Google 排名')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('Vol & CPC', '月搜索量 / 单价')}</th>
                      <th className="px-3 py-2.5">{tr('Page Fit', '页面匹配度')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('UV & Conv', '人类 UV / 转化')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('AI Crawls', 'AI 抓取')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('Del', '删除')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {filteredTracked.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                          {tr('No tracked keywords match this filter.', '当前筛选暂无追踪词。')}
                        </td>
                      </tr>
                    ) : (
                      filteredTracked.map((k) => (
                        <tr
                          key={k.id}
                          onClick={() => setSelectedKeywordId(k.id)}
                          className={`cursor-pointer transition-colors hover:bg-[var(--bg-inset)] ${
                            selectedKeywordId === k.id ? 'bg-[var(--bg-inset)]/80' : ''
                          }`}
                        >
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-[var(--ink-primary)]">{k.keyword}</div>
                            <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{k.target_path}</div>
                          </td>
                          <td className="tabular px-3 py-2.5 text-right font-mono">
                            {k.google_rank != null ? `#${k.google_rank}` : '—'}
                          </td>
                          <td className="tabular px-3 py-2.5 text-right font-mono">
                            {k.search_volume != null ? (
                              <span>
                                {formatCompact(k.search_volume)}/mo
                                {k.cpc_usd != null ? ` · $${k.cpc_usd.toFixed(2)}` : ''}
                              </span>
                            ) : (
                              <span className="text-[var(--ink-muted)]">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {k.last_match_score != null ? (
                              <span className={`tabular font-mono font-bold ${scoreTone(k.last_match_score)}`}>
                                {k.last_match_score}/100
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="tabular px-3 py-2.5 text-right">
                            {formatCompact(k.clean_uv)} <span className="text-[11px] text-[var(--spec-human)]">({k.conversion_rate}%)</span>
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
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)]">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">{tr('Incoming Search Query', '真实 Google 进站词')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('Pos', '平均排名')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('Clicks', '点击数')}</th>
                      <th className="px-3 py-2.5 text-right">{tr('Impressions', '曝光数')}</th>
                      <th className="px-3 py-2.5 text-right">CTR</th>
                      <th className="px-3 py-2.5 text-right">{tr('Clean UV & Conv', '人类 UV / 转化')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {opportunityQueries.map((q, idx) => (
                      <tr key={`${q.query}-${q.page}-${idx}`}>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[var(--ink-primary)]">{q.query}</div>
                          <div className="font-mono text-[11.5px] text-[var(--ink-muted)]">{q.page}</div>
                        </td>
                        <td className="tabular px-3 py-2.5 text-right font-mono font-semibold">#{q.position}</td>
                        <td className="tabular px-3 py-2.5 text-right font-semibold text-[var(--spec-crawler)]">{formatCompact(q.clicks)}</td>
                        <td className="tabular px-3 py-2.5 text-right font-mono">{formatCompact(q.impressions)}</td>
                        <td className="tabular px-3 py-2.5 text-right font-mono">{q.ctr_pct}%</td>
                        <td className="tabular px-3 py-2.5 text-right">
                          {formatCompact(q.clean_uv)} <span className="text-[11px] text-[var(--spec-human)]">({q.conversion_rate}%)</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {paaPool.length > 0 && (
              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-[12.5px]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr('Real User Follow-Up Questions to Answer in FAQs:', 'Google 高频真实追问（直接加进正文 FAQ 有助抢占 AI 引用与精选摘要）：')}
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
                subtitle={tr('Click any keyword row above to inspect its multi-day trend and release pins', '点击上方任意追踪词即可切换历史曲线与发版节点对比')}
                keywordPoints={kwHistory.points}
                releases={kwHistory.releases}
              />
            )}
          </div>
        )}
      </section>
    </div>
  );
}
