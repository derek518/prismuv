'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, Compass, Link2, ShieldCheck, Sparkles } from 'lucide-react';
import { useI18n } from '@/components/I18nProvider';
import { apiFetch } from '@/lib/api';
import type { SearchCoachResponse } from '@/lib/types';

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

  useEffect(() => {
    let active = true;
    apiFetch<SearchCoachResponse>(`/v1/sites/${siteId}/search-intel/coach`)
      .then((res) => {
        if (active) setCoach(res);
      })
      .catch(() => {
        if (active) setCoach(null);
      });
    return () => {
      active = false;
    };
  }, [siteId, refreshKey]);

  if (!coach) return null;

  const act = coach.primary_action;
  const isAllClear = act.action_id === 'all_clear';
  const costText =
    act.cost_label === 'quota_cached'
      ? tr('Bi-weekly check · 24h global cache', '双周复盘 · 全局缓存命中 $0')
      : act.est_minutes > 0
      ? tr(`Free ($0) · ~${act.est_minutes} min`, `免费 ($0) · 约 ${act.est_minutes} 分钟`)
      : tr('Autopilot · Daily 03:30 UTC', '自动盯盘 · 每日 11:30 更新');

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

      {/* 4-Stage Guided Progress Checklist + Cross-Site Cache Policy */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-hairline)] pt-3">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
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

        <div className="flex w-full items-center gap-1.5 text-[11px] text-[var(--ink-muted)] xl:w-auto xl:justify-end">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--spec-human)]" />
          <span>
            {tr(
              `Global cross-site cache ON (${coach.cache_policy.volume_ttl_days}d vol/CPC · ${coach.cache_policy.ai_citation_ttl_hours}h AI & SERP = $0 hit)`,
              `跨站全局缓存已开启：搜索量/CPC ${coach.cache_policy.volume_ttl_days}天共享 · AI 引用 ${coach.cache_policy.ai_citation_ttl_hours}h 共享（命中 $0 零扣费）`
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
