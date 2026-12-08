'use client';

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiFetch, formatCompact } from '@/lib/api';
import type { AdGuardMode, AdGuardSimulation } from '@/lib/types';
import { useI18n } from '@/components/I18nProvider';

interface AdGuardSimulatorProps {
  siteId: string;
  currentMode: AdGuardMode;
  simulation: AdGuardSimulation;
  onModeSaved: (mode: AdGuardMode) => void;
}

export function AdGuardSimulator({
  siteId,
  currentMode,
  simulation,
  onModeSaved,
}: AdGuardSimulatorProps) {
  const { tr } = useI18n();
  const initialSelected = currentMode === 'off' ? 'shadow' : currentMode;
  const [selected, setSelected] = useState<'shadow' | 'loose' | 'balanced' | 'strict'>(initialSelected);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const MODES: { key: 'shadow' | 'loose' | 'balanced' | 'strict'; label: string; desc: string }[] = [
    {
      key: 'shadow',
      label: tr('Shadow', '影子审计'),
      desc: tr('Score & log hits without gating AdSense units', '仅后台评分审计，不拦截广告位加载'),
    },
    {
      key: 'loose',
      label: tr('Loose', '宽松防护'),
      desc: tr('Block score >= 70 & declared crawlers', '拦截高危机器分数 >= 70 与声明爬虫'),
    },
    {
      key: 'balanced',
      label: tr('Balanced', '均衡推荐'),
      desc: tr('Recommended: block confirmed bots + suspect proxies', '推荐：阻断机器流量与高风险代理网段'),
    },
    {
      key: 'strict',
      label: tr('Strict', '严格防护'),
      desc: tr('Allow verified interactive humans only (<15 risk)', '严格模式：仅向高可信真实人类渲染广告'),
    },
  ];

  const activeModeLabel = MODES.find((m) => m.key === currentMode)?.label || currentMode;
  const selectedModeLabel = MODES.find((m) => m.key === selected)?.label || selected;
  const isAlreadyActive = selected === currentMode;

  const activeStats = simulation.modes?.[selected] || simulation.modes?.shadow || {
    blocked_pv: 0,
    blocked_pct: 0,
    est_false_positive_pct: 0,
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice('');
    try {
      await apiFetch(`/v1/sites/${siteId}`, {
        method: 'PATCH',
        body: JSON.stringify({ adguard_mode: selected }),
      });
      onModeSaved(selected);
      setSavedNotice(tr(`Policy switched to ${selectedModeLabel}`, `策略已生效为 ${selectedModeLabel}`));
    } catch (e: unknown) {
      setSavedNotice(e instanceof Error ? e.message : tr('Save failed', '保存失败'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[var(--spec-human)]" />
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">
              {tr('Fail-Open AdGuard Policy Simulator', 'Fail-Open AdSense 保护反事实模拟器')}
            </h2>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              {tr(
                'Preview invalid-traffic AdSense protection thresholds on historical data before enforcing.',
                '基于历史真实流量模拟不同拦截等级的误伤率与挡截收益，确认后再一键下发策略。'
              )}
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="AdGuard enforcement tier"
          className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 text-[13px]"
        >
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setSelected(m.key);
                setSavedNotice('');
              }}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                selected === m.key
                  ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Hairline-divided 3-column metrics */}
      <div className="mt-5 grid divide-y divide-[var(--border-hairline)] rounded-lg bg-[var(--bg-inset)] md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="p-4">
          <div className="text-[12.5px] text-[var(--ink-secondary)]">
            {tr('Invalid Requests Gated', '将屏蔽的无效广告请求')}
          </div>
          <div className="font-display tabular mt-1 text-[1.75rem] font-bold text-[var(--spec-bot)]">
            {activeStats.blocked_pct}%
          </div>
          <div className="tabular mt-1 text-[12.5px] text-[var(--ink-muted)]">
            {formatCompact(activeStats.blocked_pv)} / {formatCompact(simulation.total_pv)} {tr('pageviews', '次浏览')}
          </div>
        </div>

        <div className="p-4">
          <div className="text-[12.5px] text-[var(--ink-secondary)]">
            {tr('Est. Human False-Positive', '预估真实人类误判率')}
          </div>
          <div className="font-display tabular mt-1 text-[1.75rem] font-bold text-[var(--spec-human)]">
            {activeStats.est_false_positive_pct}%
          </div>
          <div className="mt-1 text-[12.5px] text-[var(--ink-muted)]">
            {MODES.find((m) => m.key === selected)?.desc}
          </div>
        </div>

        <div className="flex flex-col justify-between p-4">
          <div>
            <div className="text-[12.5px] text-[var(--ink-secondary)]">
              {tr('Active Policy', '当前生效策略')}
            </div>
            <div className="mt-1 text-[15px] font-semibold text-[var(--ink-primary)]">
              {activeModeLabel}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || isAlreadyActive}
              className={isAlreadyActive ? 'btn-secondary cursor-default opacity-80' : 'btn-primary'}
            >
              {saving
                ? tr('Saving...', '保存中...')
                : isAlreadyActive
                  ? tr(`✓ Active (${activeModeLabel})`, `✓ 当前已生效 (${activeModeLabel})`)
                  : tr(`Apply ${selectedModeLabel}`, `应用 ${selectedModeLabel}`)}
            </button>
            {savedNotice && <span className="text-[12.5px] font-medium text-[var(--spec-human)]">{savedNotice}</span>}
          </div>
        </div>
      </div>

      {(simulation.top_blocked_asns || []).length > 0 && (
        <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
          <div className="mb-2.5 text-[12.5px] font-semibold text-[var(--ink-secondary)]">
            {tr('Top Datacenter / High-Risk ASNs Filtered', '拦截最多的机房 / 高危 ASN 网络')}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(simulation.top_blocked_asns || []).map((asn) => (
              <div
                key={asn.asn_org}
                className="flex items-center justify-between rounded-md border border-[var(--border-hairline)] px-3 py-2 text-[12.5px]"
              >
                <span className="truncate font-medium text-[var(--ink-primary)]">{asn.asn_org}</span>
                <span className="tabular font-mono font-semibold text-[var(--spec-bot)]">
                  {formatCompact(asn.hits)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
