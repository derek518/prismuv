'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, Sparkles, XCircle } from 'lucide-react';
import { SearchGeoTrendChart } from '@/components/site/SearchGeoTrendChart';
import { GeoAssetsStudio } from '@/components/site/GeoAssetsStudio';
import { SitemapAuditPanel } from '@/components/site/SitemapAuditPanel';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import { localizeGeoCheckLabel, localizeGeoPriority, localizeGeoRecommendation } from '@/lib/localize-ui';
import type { GeoAuditRecord, GeoTrendResponse, SiteConfig } from '@/lib/types';

interface SiteGeoAuditTabProps {
  site: SiteConfig;
  onCoachRefresh?: () => void;
}

function scoreTone(score: number): string {
  if (score >= 75) return 'text-[var(--spec-human)]';
  if (score >= 50) return 'text-[var(--spec-suspect)]';
  return 'text-[var(--spec-bot)]';
}

export function SiteGeoAuditTab({ site, onCoachRefresh }: SiteGeoAuditTabProps) {
  const { lang, tr } = useI18n();
  const defaultDomain = site.domains[0] || '';

  const [auditUrl, setAuditUrl] = useState(defaultDomain ? `https://${defaultDomain}/` : '');
  const [audits, setAudits] = useState<GeoAuditRecord[]>([]);
  const [selectedAuditId, setSelectedAuditId] = useState('');
  const [auditing, setAuditing] = useState(false);
  const [auditErr, setAuditErr] = useState('');
  const [geoTrend, setGeoTrend] = useState<GeoTrendResponse | null>(null);

  useEffect(() => {
    setAuditUrl(defaultDomain ? `https://${defaultDomain}/` : '');
    let active = true;
    Promise.allSettled([
      apiFetch<{ audits: GeoAuditRecord[] }>(`/v1/sites/${site.site_id}/geo/audits`),
      apiFetch<GeoTrendResponse>(`/v1/sites/${site.site_id}/geo/trend?days=90`),
    ]).then(([aRes, gtRes]) => {
      if (!active) return;
      if (aRes.status === 'fulfilled') {
        const list = aRes.value.audits || [];
        setAudits(list);
        if (list.length > 0) {
          const hp = list.find((a) => (a.path || '/') === '/') || list[0];
          setSelectedAuditId((prev) => (list.some((a) => a.id === prev) ? prev : hp.id));
          if (hp.url) {
            setAuditUrl(hp.url);
          }
        }
      } else {
        setAuditErr(
          aRes.reason instanceof Error
            ? aRes.reason.message
            : tr('Failed to load GEO audit history', '加载 GEO 体检历史失败')
        );
      }
      if (gtRes.status === 'fulfilled') {
        setGeoTrend(gtRes.value);
      } else {
        setAuditErr((prev) =>
          prev ||
          (gtRes.reason instanceof Error
            ? gtRes.reason.message
            : tr('Failed to load GEO score trend', '加载 GEO 趋势失败'))
        );
      }
    });
    return () => {
      active = false;
    };
  }, [site.site_id, defaultDomain]);

  const activeAudit = audits.find((a) => a.id === selectedAuditId) || audits[0] || null;
  const homepageAudit = audits.find((a) => (a.path || '/') === '/') || activeAudit;
  const hpChecks = homepageAudit?.checks || [];
  const hasLlmsTxt = hpChecks.some((c) => c.id === 'llms_txt' && c.status === 'pass');
  const hasJsonLd =
    hpChecks.some((c) => c.id === 'json_ld' && c.status === 'pass') ||
    (homepageAudit?.schema_types?.length ?? 0) > 0;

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
      onCoachRefresh?.();
      apiFetch<GeoTrendResponse>(`/v1/sites/${site.site_id}/geo/trend?days=90`)
        .then((gt) => setGeoTrend(gt))
        .catch((err: unknown) => {
          setAuditErr((prev) =>
            prev || (err instanceof Error ? err.message : tr('Failed to refresh GEO trend', '刷新 GEO 趋势失败'))
          );
        });
    } catch (err: unknown) {
      setAuditErr(err instanceof Error ? err.message : tr('Audit failed', '体检请求失败'));
    } finally {
      setAuditing(false);
    }
  };

  const checksCount = activeAudit?.checks?.length ?? 0;
  const passedChecks = (activeAudit?.checks || []).filter((c) => c.status === 'pass');
  const warnOrFailChecks = (activeAudit?.checks || []).filter((c) => c.status !== 'pass');

  return (
    <div className="space-y-6">
      {/* 1. Site-Wide /sitemap.xml Batch GEO Audit + IndexNow */}
      <SitemapAuditPanel site={site} onCoachRefresh={onCoachRefresh} />

      {/* 2. Live Single-URL GEO Auditor */}
      <section className="panel space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-semibold">
              <Sparkles className="h-4 w-4 text-[var(--spec-crawler)]" />
              {tr('Live GEO Citability & AI Readiness Auditor', 'GEO 可引用度与大模型收录自动体检')}
            </h2>
            <p className="mt-1 text-[13px] text-[var(--ink-secondary)]">
              {tr(
                'Audits SSR content density, robots.txt AI crawler access, /llms.txt <= 8 KB budget, /llms-full.txt, /press, JSON-LD standalone objects, and live AI referral telemetry.',
                '实时抓取目标页面 HTML、robots.txt AI 爬虫策略、/llms.txt <= 8 KB 预算、/llms-full.txt、/press 与独立 JSON-LD，叠加真实 AI 引流给出 100 分诊断。'
              )}
            </p>
          </div>
          {activeAudit && (
            <div className="flex flex-col items-end gap-1 text-right">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                  {tr('Viewing', '当前报告')}: {activeAudit.path}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr('GEO Score', 'GEO 综合评分')}
                </span>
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
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedAuditId(nextId);
                const found = audits.find((a) => a.id === nextId);
                if (found?.url) setAuditUrl(found.url);
              }}
              className="min-h-[42px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12px]"
            >
              {audits.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.path} · {a.overall_score}/100 ({new Date(a.created_at).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US')})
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

            <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] text-[12.5px]">
                <div className="bg-[var(--bg-inset)] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {tr(`${checksCount}-Point Diagnostic Breakdown`, `${checksCount} 项细粒度检查结果`)}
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
                      <div className="font-semibold text-[var(--ink-primary)]">
                        {localizeGeoCheckLabel(c.id, c.label, lang)}
                      </div>
                      <div className="break-words [overflow-wrap:anywhere] text-[var(--ink-secondary)]">{c.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-4">
                <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] text-[12.5px]">
                  <div className="bg-[var(--bg-inset)] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    {tr('Prioritized Optimization Plan', '优先优化建议清单')}
                  </div>
                  {(activeAudit.recommendations || []).length === 0 ? (
                    <div className="p-4 text-[var(--spec-human)]">
                      {tr('All key GEO & AI readiness checks passed.', '全部核心 GEO 与 AI 抓取检查均已通过！')}
                    </div>
                  ) : (
                    (activeAudit.recommendations || []).map((r, i) => {
                      const locRec = localizeGeoRecommendation(r, lang);
                      return (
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
                              {localizeGeoPriority(r.priority, lang)}
                            </span>
                            <span className="font-semibold text-[var(--ink-primary)]">{locRec.title}</span>
                          </div>
                          <div className="text-[11.5px] font-medium text-[var(--spec-crawler)]">{locRec.impact}</div>
                          <div className="text-[var(--ink-secondary)]">{locRec.action}</div>
                        </div>
                      );
                    })
                  )}
                </div>

                {(activeAudit.recommendations || []).length <= 2 && (
                  <div className="rounded-md border border-emerald-500/25 bg-[var(--spec-human-soft)]/40 p-4 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ink-primary)]">
                        {tr('AI Readiness Summary', 'GEO 基础就绪总览')}
                      </span>
                      <span className="tabular rounded-full bg-[var(--spec-human-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--spec-human)]">
                        {passedChecks.length}/{checksCount} {tr('Passed', '项已通过')}
                      </span>
                    </div>
                    <p className="mt-2 leading-relaxed text-[var(--ink-secondary)]">
                      {warnOrFailChecks.length === 0
                        ? tr(
                            'Technical crawlability, schema, and SSR citability are clean. Next, monitor buyer prompts in AI Visibility and track Google clicks.',
                            '该页在技术抓取、Schema 结构化数据与正文密度方面已达到优秀标准。建议前往「AI 引用与爬虫」跟踪买家提问命中率，或通过上方全站批量体检推送新改版页面。'
                          )
                        : tr(
                            'Core technical foundation is solid. Resolve the remaining items above or push updated tool URLs via IndexNow to accelerate re-indexing.',
                            '绝大多数核心检查已绿灯通过。完成上方少量改进建议后，可直接点击全站体检区的 IndexNow 按钮加速 Google 与 AI 引擎重抓收录。'
                          )}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {geoTrend && geoTrend.points.length > 0 && (
              <SearchGeoTrendChart
                mode="geo"
                title={tr('90d GEO Citability Score Trend', '90 天 GEO 评分历史变化曲线')}
                subtitle={tr('Tracks overall score changes across site audits & deployed releases', '追踪每次页面改造与发版后的 GEO 综合评分走势')}
                geoPoints={geoTrend.points}
                releases={geoTrend.releases}
              />
            )}
          </div>
        )}
      </section>

      {/* 3. Deployable llms.txt & JSON-LD Assets (Auto-collapsed if already live) */}
      <GeoAssetsStudio site={site} hasLlmsTxt={hasLlmsTxt} hasJsonLd={hasJsonLd} />
    </div>
  );
}
