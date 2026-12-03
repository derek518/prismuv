'use client';

import React, { useEffect, useState } from 'react';
import { Filter, Plus, Target, Trash2 } from 'lucide-react';
import { apiFetch, formatCompact } from '@/lib/api';
import type { FunnelConfig, FunnelReport, GoalRow, PeriodKey } from '@/lib/types';
import { useI18n } from '@/components/I18nProvider';

interface SiteFunnelsTabProps {
  siteId: string;
  period: PeriodKey;
}

export function SiteFunnelsTab({ siteId, period }: SiteFunnelsTabProps) {
  const { tr } = useI18n();
  const [funnels, setFunnels] = useState<FunnelConfig[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [report, setReport] = useState<FunnelReport | null>(null);
  const [goals, setGoals] = useState<GoalRow[]>([]);

  const [fName, setFName] = useState('');
  const [fSteps, setFSteps] = useState('pageview, tool_run_success, tool_download_clicked');
  const [gName, setGName] = useState('');
  const [gEvent, setGEvent] = useState('');
  const [gVal, setGVal] = useState('0');
  const [notice, setNotice] = useState('');

  const loadMeta = async () => {
    const [fRes, gRes] = await Promise.all([
      apiFetch<{ funnels: FunnelConfig[] }>(`/v1/sites/${siteId}/funnels`),
      apiFetch<{ goals: GoalRow[] }>(`/v1/sites/${siteId}/goals?period=${period}`),
    ]);
    setFunnels(fRes.funnels);
    setGoals(gRes.goals);
    if (fRes.funnels.length > 0) {
      setSelectedId((prev) => (fRes.funnels.some((x) => x.id === prev) ? prev : fRes.funnels[0].id));
    } else {
      setSelectedId('');
      setReport(null);
    }
  };

  useEffect(() => {
    loadMeta().catch(() => {});
  }, [siteId, period]);

  useEffect(() => {
    if (!selectedId) return;
    apiFetch<FunnelReport>(`/v1/sites/${siteId}/funnels/${selectedId}/report?period=${period}`)
      .then((res) => setReport(res))
      .catch(() => {});
  }, [siteId, selectedId, period]);

  const handleCreateFunnel = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = fSteps
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!fName.trim() || steps.length < 2) {
      setNotice(tr('Funnel requires a name and at least 2 comma-separated event steps.', '漏斗至少需要填写名称及 2 个以英文逗号分隔的事件步骤。'));
      return;
    }
    const res = await apiFetch<{ funnel: FunnelConfig }>(`/v1/sites/${siteId}/funnels`, {
      method: 'POST',
      body: JSON.stringify({ name: fName.trim(), steps }),
    });
    setFName('');
    setNotice(tr('Funnel saved.', '漏斗已创建并实时计算。'));
    await loadMeta();
    setSelectedId(res.funnel.id);
  };

  const handleDeleteFunnel = async (fid: string) => {
    await apiFetch(`/v1/sites/${siteId}/funnels/${fid}`, { method: 'DELETE' });
    await loadMeta();
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim() || !gEvent.trim()) return;
    await apiFetch(`/v1/sites/${siteId}/goals`, {
      method: 'POST',
      body: JSON.stringify({
        name: gName.trim(),
        event_name: gEvent.trim(),
        default_value_usd: Number.parseFloat(gVal) || 0,
      }),
    });
    setGName('');
    setGEvent('');
    setGVal('0');
    await loadMeta();
  };

  const handleDeleteGoal = async (gid: string) => {
    await apiFetch(`/v1/sites/${siteId}/goals/${gid}`, { method: 'DELETE' });
    await loadMeta();
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-md border border-emerald-500/30 bg-[var(--spec-human-soft)] px-4 py-2 text-[13px] text-[var(--spec-human)]">
          {notice}
        </div>
      )}

      {/* Custom Funnels */}
      <section className="panel space-y-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-2">
            <Filter className="h-5 w-5 text-[var(--spec-human)]" />
            <div>
              <h2 className="text-[16px] font-semibold">{tr('Conversion Funnels (Human-Filtered)', '自定义转化漏斗（已去除机器流量）')}</h2>
              <p className="text-[12.5px] text-[var(--ink-secondary)]">
                {tr('Measure ordered step progression & drop-off strictly across verified human visitors.', '基于纯净真实人类访客，按严格时间序列追踪多步转化率与流失率。')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {funnels.map((f) => (
              <div key={f.id} className="inline-flex items-center overflow-hidden rounded-md border border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`px-3 py-1.5 text-[12.5px] font-medium ${
                    selectedId === f.id
                      ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {f.name}
                </button>
                <button
                  type="button"
                  aria-label={tr(`Delete funnel ${f.name}`, `删除漏斗 ${f.name}`)}
                  onClick={() => handleDeleteFunnel(f.id)}
                  title={tr('Delete funnel', '删除漏斗')}
                  className="inline-flex h-8 w-8 items-center justify-center bg-[var(--bg-inset)] text-[var(--ink-muted)] hover:text-[var(--spec-bot)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Stepped Bars */}
        {report && report.results.length > 0 ? (
          <div className="space-y-3">
            {report.results.map((step) => (
              <div key={step.step_index} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#071A21] font-mono text-[11px] font-bold text-white">
                      {step.step_index}
                    </span>
                    <span className="font-mono font-semibold text-[var(--ink-primary)]">{step.event}</span>
                  </div>
                  <div className="tabular flex items-center gap-4 text-[12.5px]">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {formatCompact(step.visitors)} {tr('visitors', '访客')}
                    </span>
                    <span className="font-semibold text-[var(--spec-human)]">{step.from_start_pct}% {tr('total', '总转化')}</span>
                    {step.step_index > 1 && (
                      <span className="text-[var(--spec-bot)]">-{step.drop_off_pct}% {tr('drop', '流失')}</span>
                    )}
                  </div>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(step.from_start_pct, step.visitors > 0 ? 3 : 0)}%`,
                      background: 'linear-gradient(90deg, var(--spec-human) 0%, var(--spec-crawler) 100%)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-4 text-[13px] text-[var(--ink-muted)]">
            {tr('Create a funnel below to evaluate conversion progression.', '在下方创建一个转化漏斗，即可查看逐步转化明细。')}
          </div>
        )}

        <form onSubmit={handleCreateFunnel} className="grid gap-3 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-12">
          <input
            required
            aria-label={tr('Funnel name', '漏斗名称')}
            value={fName}
            onChange={(e) => setFName(e.target.value)}
            placeholder={tr('Funnel Name (e.g. Tool Usage)', '漏斗名称（如：工具使用全流程）')}
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] outline-none sm:col-span-4"
          />
          <input
            required
            aria-label={tr('Ordered funnel event steps', '漏斗步骤事件序列')}
            value={fSteps}
            onChange={(e) => setFSteps(e.target.value)}
            placeholder="pageview, tool_run_success, tool_download_clicked"
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12px] outline-none sm:col-span-6"
          />
          <button type="submit" className="btn-primary sm:col-span-2">
            <Plus className="h-3.5 w-3.5" />
            {tr('Save Funnel', '添加漏斗')}
          </button>
        </form>
      </section>

      {/* Goals & USD Revenue */}
      <section className="panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <Target className="h-5 w-5 text-[var(--spec-crawler)]" />
          <h2 className="text-[16px] font-semibold">{tr('Conversion Goals & Revenue Attribution', '自定义目标与收入归因')}</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">{tr('Goal Name', '目标名称')}</th>
                <th className="px-4 py-2.5">{tr('Event Key', '触发事件名')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Total Hits', '触发次数')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Unique Converters', '转化访客')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Conv Rate', '转化率')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Revenue ($)', '归因收入')}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {goals.map((g) => (
                <tr key={g.id}>
                  <td className="px-4 py-2.5 font-semibold">{g.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--spec-crawler)]">{g.event_name}</td>
                  <td className="tabular px-4 py-2.5 text-right">{formatCompact(g.hits)}</td>
                  <td className="tabular px-4 py-2.5 text-right">{formatCompact(g.unique_converters)}</td>
                  <td className="tabular px-4 py-2.5 text-right font-semibold text-[var(--spec-human)]">{g.conversion_rate}%</td>
                  <td className="tabular px-4 py-2.5 text-right font-mono">${g.revenue_usd.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={tr(`Delete goal ${g.name}`, `删除目标 ${g.name}`)}
                      onClick={() => handleDeleteGoal(g.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--spec-bot)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleCreateGoal} className="grid gap-3 border-t border-[var(--border-hairline)] p-4 sm:grid-cols-12">
          <input
            required
            aria-label={tr('Goal label', '目标名称')}
            value={gName}
            onChange={(e) => setGName(e.target.value)}
            placeholder={tr('Goal label (e.g. Export File)', '目标名称（如：完成文件导出）')}
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-[13px] sm:col-span-4"
          />
          <input
            required
            aria-label={tr('Goal event key', '目标触发事件名')}
            value={gEvent}
            onChange={(e) => setGEvent(e.target.value)}
            placeholder="tool_download_clicked"
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12px] sm:col-span-4"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            aria-label={tr('Goal default revenue USD', '单次转化价值（美元）')}
            value={gVal}
            onChange={(e) => setGVal(e.target.value)}
            placeholder="0.50 USD"
            className="min-h-[40px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-[12px] sm:col-span-2"
          />
          <button type="submit" className="btn-primary sm:col-span-2">
            <Plus className="h-3.5 w-3.5" />
            {tr('Add Goal', '添加目标')}
          </button>
        </form>
      </section>
    </div>
  );
}
