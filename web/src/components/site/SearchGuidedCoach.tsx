'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Bot, CheckCircle2, Circle, Compass, Link2, PauseCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import type { SearchAutopilotStatus, SearchCoachResponse } from '@/lib/types';

interface SearchGuidedCoachProps {
  siteId: string;
  activeSubTab: 'keywords' | 'ai' | 'geo';
  onSelectSubTab: (
    sub: 'keywords' | 'ai' | 'geo',
    opts?: { focusPath?: string; focusBucket?: 'opportunities' | 'low_fit' | 'all' | '' }
  ) => void;
  refreshKey?: number;
}

export function SearchGuidedCoach({
  siteId,
  activeSubTab,
  onSelectSubTab,
  refreshKey = 0,
}: SearchGuidedCoachProps) {
  const { lang, tr } = useI18n();
  const [coach, setCoach] = useState<SearchCoachResponse | null>(null);
  const [savingAp, setSavingAp] = useState(false);
  const [apError, setApError] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoadErr('');
    apiFetch<SearchCoachResponse>(`/v1/sites/${siteId}/search-intel/coach`)
      .then((res) => {
        if (active) {
          setCoach(res);
          setLoadErr('');
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setCoach(null);
          setLoadErr(err instanceof Error ? err.message : tr('Failed to load search coach', '加载搜索向导失败'));
        }
      });
    return () => {
      active = false;
    };
  }, [siteId, refreshKey, reloadTick, tr]);

  async function handlePatchAutopilot(
    patch: Partial<Pick<SearchAutopilotStatus, 'enabled' | 'weekly_geo_sitemap' | 'paid_intel_enabled'>>
  ) {
    if (!coach || savingAp) return;
    setSavingAp(true);
    setApError('');
    try {
      const res = await apiFetch<{ site_id: string; autopilot: SearchAutopilotStatus }>(
        `/v1/sites/${encodeURIComponent(siteId)}/autopilot`,
        { method: 'PATCH', body: JSON.stringify(patch) }
      );
      setCoach((prev) => (prev ? { ...prev, autopilot: res.autopilot } : prev));
    } catch (err: unknown) {
      setApError(err instanceof Error ? err.message : tr('Failed to update autopilot settings', '更新托管开关失败'));
    } finally {
      setSavingAp(false);
    }
  }

  if (loadErr && !coach) {
    return (
      <section className="panel flex flex-wrap items-center justify-between gap-3 border-rose-500/35 bg-[var(--spec-bot-soft)]/30 p-4">
        <div className="text-[12.5px] text-[var(--spec-bot)]">
          {tr('Guided Search Coach failed to load:', '智能引导加载失败：')} {loadErr}
        </div>
        <button
          type="button"
          onClick={() => {
            setLoadErr('');
            setReloadTick((v) => v + 1);
          }}
          className="btn-secondary text-[12px]"
        >
          {tr('Retry', '重试')}
        </button>
      </section>
    );
  }
  if (!coach) return null;

  const act = coach.primary_action;
  const ap = coach.autopilot;
  const isAllClear = act.action_id === 'all_clear';
  const costText =
    act.cost_label === 'quota_cached'
      ? tr('Bi-weekly auto · 24h global cache', '每14天自动巡检 · 全局缓存命中 $0')
      : act.est_minutes > 0
      ? tr(`Free ($0) · ~${act.est_minutes} min`, `免费 ($0) · 约 ${act.est_minutes} 分钟`)
      : tr('Autopilot ON · Daily 03:30 UTC', '全自动托管 · 每日 11:30 巡检');

  return (
    <section
      aria-label={tr('Guided Search & AI Action Coach', '站长搜索与 AI 曝光傻瓜式指引')}
      className="panel min-w-0 overflow-hidden border-[var(--spec-human)]/25 bg-gradient-to-br from-[var(--bg-surface)] to-[var(--spec-human-soft)]/20 p-4 sm:p-5"
    >
      <div className="flex min-w-0 flex-col items-start justify-between gap-3.5 md:flex-row md:items-center">
        <div className="w-full min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-[var(--spec-human-soft)] px-2.5 py-0.5 font-semibold text-[var(--spec-human)]">
              <Compass className="h-3 w-3 shrink-0" />
              {isAllClear ? tr('Autopilot Active', '当前状态健康') : tr('Recommended Next Step', '此刻最该做这 1 件事')}
            </span>
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-medium text-[var(--ink-secondary)]">
              {costText}
            </span>
          </div>
          <h2 className="break-words [overflow-wrap:anywhere] text-[15.5px] font-bold text-[var(--ink-primary)]">
            {lang === 'zh' ? act.title_zh : act.title_en}
          </h2>
          <p className="max-w-[74ch] break-words [overflow-wrap:anywhere] text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
            {lang === 'zh' ? act.reason_zh : act.reason_en}
          </p>
        </div>

        <div className="flex w-full shrink-0 flex-wrap items-center gap-2 md:w-auto">
          {act.action_id === 'connect_gsc' ? (
            <a href={`/v1/sites/${encodeURIComponent(siteId)}/gsc/start`} className="btn-primary text-[12.5px]">
              <Link2 className="h-3.5 w-3.5" />
              {lang === 'zh' ? act.cta_zh : act.cta_en}
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                onSelectSubTab(act.target_tab, {
                  focusPath: act.focus_path || undefined,
                  focusBucket: act.focus_bucket || undefined,
                })
              }
              className={isAllClear ? 'btn-secondary text-[12.5px]' : 'btn-primary text-[12.5px]'}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {lang === 'zh' ? act.cta_zh : act.cta_en}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4-Stage Guided Progress Checklist */}
      <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
          {coach.checklist.map((step) => {
            const isActiveTab = activeSubTab === step.target_tab;
            const isDone = step.status === 'done';
            const isRec = step.status === 'recommended';
            return (
              <button
                key={step.step_id}
                type="button"
                onClick={() => onSelectSubTab(step.target_tab)}
                className={`flex min-w-0 items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  isRec
                    ? 'border-[var(--spec-human)]/50 bg-[var(--spec-human-soft)]/50'
                    : isActiveTab
                    ? 'border-[var(--border-strong)] bg-[var(--bg-inset)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 hover:border-[var(--border-strong)]'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--spec-human)]" />
                ) : isRec ? (
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--spec-human)]" />
                ) : (
                  <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                )}
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-semibold text-[var(--ink-primary)]">
                    {lang === 'zh' ? step.label_zh : step.label_en}
                  </div>
                  <div className="truncate font-mono text-[10.5px] text-[var(--ink-muted)]">
                    {lang === 'zh' ? step.metric_zh : step.metric_en}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Option-B Low-Cost Full Autopilot Control & Cache Guard Strip */}
        <div className="mt-3 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)]/80 pt-2.5 text-[11px]">
          {ap ? (
            <>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="autopilot-master-toggle"
                  aria-pressed={ap.enabled}
                  disabled={savingAp}
                  onClick={() => handlePatchAutopilot({ enabled: !ap.enabled })}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    ap.enabled
                      ? 'border-emerald-500/40 bg-[var(--spec-human-soft)] text-[var(--spec-human)] hover:bg-emerald-500/20'
                      : 'border-[var(--border-strong)] bg-[var(--bg-inset)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  } ${savingAp ? 'opacity-60' : ''}`}
                >
                  {ap.enabled ? <Bot className="h-3.5 w-3.5 shrink-0" /> : <PauseCircle className="h-3.5 w-3.5 shrink-0" />}
                  {ap.enabled ? tr('Autopilot ON', '全自动托管 ON') : tr('Autopilot Paused', '自动托管已暂停')}
                </button>
                <span className="min-w-0 break-words [overflow-wrap:anywhere] text-[var(--ink-secondary)]">
                  {!ap.enabled
                    ? tr(
                        'Manual mode only: background GEO/Sitemap, AI Overview & consolidated volume checks are paused.',
                        '已暂停后台巡检（仅保留手动触发或按需查看）。'
                      )
                    : ap.paid_tier_eligible
                    ? ap.paid_intel_enabled
                      ? tr(
                          `Daily 03:30 UTC: weekly GEO/Sitemap+IndexNow ($0) · ${ap.ai_interval_days}d AI Overview · ${ap.volume_interval_days}d batch volumes · global cache $0 (~$${ap.est_monthly_usd.toFixed(2)}/site/mo)`,
                          `每日 11:30 巡检 · 每周 GEO/Sitemap+IndexNow ($0) · 每${ap.ai_interval_days}天 AI 探测 · 每${ap.volume_interval_days}天合批词量 · 跨站缓存命中 $0（预估 ≈$${ap.est_monthly_usd.toFixed(2)}/站/月）`
                        )
                      : tr(
                          'Free autopilot active (daily GSC + weekly GEO/IndexNow $0). Paid AI/volume auto-probes OFF (global cache hits still $0).',
                          '免费项全自动（GSC + 每周 GEO/Sitemap+IndexNow $0）· 付费 AI/词量自动探测已关闭（仍免费蹭全局缓存）'
                        )
                    : tr(
                        'Free autopilot ON (GSC + weekly GEO/IndexNow + free global cache hits $0). Pro unlocks automated AI & batch volume probes.',
                        '免费项全自动（GSC + 每周 GEO/IndexNow + 免费蹭跨站缓存 $0）· 升级 Pro 解锁 AI 与合批词量自动巡检'
                      )}
                </span>
              </div>

              {ap.enabled && ap.paid_tier_eligible && (
                <button
                  type="button"
                  data-testid="autopilot-paid-toggle"
                  aria-pressed={ap.paid_intel_enabled}
                  disabled={savingAp}
                  onClick={() => handlePatchAutopilot({ paid_intel_enabled: !ap.paid_intel_enabled })}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    ap.paid_intel_enabled
                      ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--spec-human)]/50'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--ink-muted)]'
                  } ${savingAp ? 'opacity-60' : ''}`}
                >
                  <ShieldCheck className="h-3 w-3 shrink-0 text-[var(--spec-human)]" />
                  {ap.paid_intel_enabled
                    ? tr('Paid Low-Freq Probes: ON', '付费低频探测: ON')
                    : tr('Paid Low-Freq Probes: OFF', '付费低频探测: OFF')}
                </button>
              )}
              {ap.last_auto_summary && (
                <span className="w-full break-words [overflow-wrap:anywhere] font-mono text-[10.5px] text-[var(--ink-muted)]">
                  {tr('Last autopilot run:', '最近自动巡检:')} {ap.last_auto_summary}
                </span>
              )}
              {apError && (
                <span role="alert" className="w-full text-[11px] font-medium text-[var(--spec-bot)]">
                  {apError}
                </span>
              )}
            </>
          ) : (
            <div className="flex items-center gap-1.5 text-[var(--ink-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--spec-human)]" />
              <span>
                {tr(
                  `Global cross-site cache ON (${coach.cache_policy.volume_ttl_days}d vol/CPC · ${coach.cache_policy.ai_citation_ttl_hours}h AI & SERP = $0 hit)`,
                  `跨站全局缓存已开启：搜索量/CPC ${coach.cache_policy.volume_ttl_days}天共享 · AI 引用 ${coach.cache_policy.ai_citation_ttl_hours}h 共享（命中 $0 零扣费）`
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
