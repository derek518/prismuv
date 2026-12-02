'use client';

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiFetch, formatCompact } from '@/lib/api';

interface AdGuardSimulation {
  total_pv: number;
  modes: Record<
    'shadow' | 'loose' | 'balanced' | 'strict',
    { blocked_pv: number; blocked_pct: number; est_false_positive_pct: number }
  >;
  top_blocked_asns: { asn_org: string; hits: number }[];
}

interface AdGuardSimulatorProps {
  siteId: string;
  currentMode: 'off' | 'shadow' | 'loose' | 'balanced' | 'strict';
  simulation: AdGuardSimulation;
  onModeSaved: (mode: 'off' | 'shadow' | 'loose' | 'balanced' | 'strict') => void;
}

const MODES: { key: 'shadow' | 'loose' | 'balanced' | 'strict'; label: string; desc: string }[] = [
  { key: 'shadow', label: 'Shadow', desc: 'Log verdicts without gating AdSense scripts' },
  { key: 'loose', label: 'Loose', desc: 'Block score >= 70 & declared crawlers' },
  { key: 'balanced', label: 'Balanced', desc: 'Recommended: block bots + suspect traffic' },
  { key: 'strict', label: 'Strict', desc: 'High-protection: allow strictly verified humans (<15)' },
];

export function AdGuardSimulator({ siteId, currentMode, simulation, onModeSaved }: AdGuardSimulatorProps) {
  const initialSelected = currentMode === 'off' ? 'shadow' : currentMode;
  const [selected, setSelected] = useState<'shadow' | 'loose' | 'balanced' | 'strict'>(initialSelected);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const activeStats = simulation.modes[selected] || simulation.modes.shadow;

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice('');
    try {
      await apiFetch(`/v1/sites/${siteId}`, {
        method: 'PATCH',
        body: JSON.stringify({ adguard_mode: selected }),
      });
      onModeSaved(selected);
      setSavedNotice(`AdGuard policy set to ${selected}`);
    } catch (e: any) {
      setSavedNotice(e?.message || 'Save failed');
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
            <h3 className="text-[16px] font-semibold text-[var(--ink-primary)]">
              Fail-Open AdGuard Policy Simulator
            </h3>
            <p className="text-[13px] text-[var(--ink-secondary)]">
              Simulate historical invalid-traffic gating impact before enforcing on AdSense slots.
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="AdGuard enforcement tier"
          className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[13px]"
        >
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                setSelected(m.key);
                setSavedNotice('');
              }}
              className={`rounded px-3 py-1.5 font-medium transition-colors ${
                selected === m.key
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-3">
        <div className="panel-inset p-4">
          <div className="text-[13px] text-[var(--ink-secondary)]">Blocked Invalid Requests</div>
          <div className="mt-1 font-display text-[1.75rem] font-bold tabular" style={{ color: 'var(--spec-bot)' }}>
            {activeStats.blocked_pct}%
          </div>
          <div className="mt-1 text-[13px] text-[var(--ink-muted)] tabular">
            {formatCompact(activeStats.blocked_pv)} of {formatCompact(simulation.total_pv)} pageviews gated
          </div>
        </div>

        <div className="panel-inset p-4">
          <div className="text-[13px] text-[var(--ink-secondary)]">Est. Human False-Positive</div>
          <div className="mt-1 font-display text-[1.75rem] font-bold tabular" style={{ color: 'var(--spec-human)' }}>
            {activeStats.est_false_positive_pct}%
          </div>
          <div className="mt-1 text-[13px] text-[var(--ink-muted)]">
            {MODES.find((m) => m.key === selected)?.desc}
          </div>
        </div>

        <div className="panel-inset flex flex-col justify-between p-4">
          <div>
            <div className="text-[13px] text-[var(--ink-secondary)]">Active Site Mode</div>
            <div className="mt-1 text-[15px] font-semibold capitalize text-[var(--ink-primary)]">
              {currentMode}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : `Apply ${selected}`}
            </button>
            {savedNotice && <span className="text-[13px] text-[var(--spec-human)]">{savedNotice}</span>}
          </div>
        </div>
      </div>

      {simulation.top_blocked_asns.length > 0 && (
        <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
          <div className="mb-2 text-[13px] font-semibold text-[var(--ink-secondary)]">
            Top Datacenter / High-Risk ASNs Filtered
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {simulation.top_blocked_asns.map((asn) => (
              <div
                key={asn.asn_org}
                className="flex items-center justify-between rounded border border-[var(--border-hairline)] px-3 py-2 text-[13px]"
              >
                <span className="truncate font-medium text-[var(--ink-primary)]">{asn.asn_org}</span>
                <span className="tabular font-semibold text-[var(--spec-bot)]">{formatCompact(asn.hits)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
