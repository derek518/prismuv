'use client';

import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, DollarSign, Filter, Plus, Target } from 'lucide-react';
import { ConfirmActionButton } from '@/components/ConfirmActionButton';
import { apiFetch, formatCompact, formatDuration, formatRelativeTime } from '@/lib/api';
import type {
  FunnelConfig,
  FunnelReport,
  GoalRow,
  PaymentConnectorRow,
  PeriodKey,
  RevenueSummaryResponse,
  SitePageRow,
} from '@/lib/types';
import { useI18n } from '@/components/I18nProvider';

interface SiteFunnelsTabProps {
  siteId: string;
  period: PeriodKey;
  pages?: SitePageRow[];
}

export function SiteFunnelsTab({ siteId, period, pages = [] }: SiteFunnelsTabProps) {
  const { lang, tr } = useI18n();
  const [funnels, setFunnels] = useState<FunnelConfig[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [report, setReport] = useState<FunnelReport | null>(null);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [connectors, setConnectors] = useState<PaymentConnectorRow[]>([]);
  const [revSummary, setRevSummary] = useState<RevenueSummaryResponse | null>(null);
  const [payProvider, setPayProvider] = useState<'creem' | 'stripe'>('creem');
  const [paySecret, setPaySecret] = useState('');
  const [origin, setOrigin] = useState('https://prismuv.com');
  const [copiedKey, setCopiedKey] = useState('');

  const [fName, setFName] = useState('');
  const [fSteps, setFSteps] = useState('pageview, tool_run_success, tool_download_clicked');
  const [gName, setGName] = useState('');
  const [gEvent, setGEvent] = useState('');
  const [gVal, setGVal] = useState('0');
  const [showNewFunnel, setShowNewFunnel] = useState(false);
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [fallbackPages, setFallbackPages] = useState<SitePageRow[]>([]);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [loadErr, setLoadErr] = useState('');

  const loadMeta = async () => {
    const [fRes, gRes, cRes, rRes] = await Promise.allSettled([
      apiFetch<{ funnels: FunnelConfig[] }>(`/v1/sites/${siteId}/funnels`),
      apiFetch<{ goals: GoalRow[] }>(`/v1/sites/${siteId}/goals?period=${period}`),
      apiFetch<{ connectors: PaymentConnectorRow[] }>(`/v1/sites/${siteId}/revenue/connectors`),
      apiFetch<RevenueSummaryResponse>(`/v1/sites/${siteId}/revenue/summary?period=${period}`),
    ]);
    const failures: string[] = [];

    if (fRes.status === 'fulfilled') {
      setFunnels(fRes.value.funnels);
      if (fRes.value.funnels.length > 0) {
        setSelectedId((prev) => (fRes.value.funnels.some((x) => x.id === prev) ? prev : fRes.value.funnels[0].id));
      } else {
        setSelectedId('');
        setReport(null);
      }
    } else {
      failures.push('funnels');
    }

    if (gRes.status === 'fulfilled') {
      setGoals(gRes.value.goals);
    } else {
      failures.push('goals');
    }

    if (cRes.status === 'fulfilled') {
      setConnectors(cRes.value.connectors || []);
    } else {
      setConnectors([]);
      failures.push('connectors');
    }

    if (rRes.status === 'fulfilled') {
      setRevSummary(rRes.value);
    } else {
      setRevSummary(null);
      failures.push('revenue');
    }

    if (failures.length > 0) {
      setLoadErr(
        tr(
          `Partial load failure (${failures.join(', ')}).`,
          `部分模块数据加载失败（${failures.join(', ')}）。`
        )
      );
    } else {
      setLoadErr('');
    }
  };

  useEffect(() => {
    try {
      setOrigin(window.location.origin);
    } catch {}
    loadMeta().catch((err: unknown) => {
      setLoadErr(err instanceof Error ? err.message : tr('Failed to load funnels & revenue', '加载漏斗与营收数据失败'));
    });
    if (pages.length === 0) {
      apiFetch<{ pages: SitePageRow[] }>(`/v1/sites/${siteId}/pages?period=${period}&limit=12`)
        .then((res) => setFallbackPages(res.pages || []))
        .catch((err: unknown) => {
          setLoadErr((prev) => prev || (err instanceof Error ? err.message : tr('Failed to load page drop-off metrics', '加载页面流失数据失败')));
        });
    }
  }, [siteId, period, pages.length]);

  const copyText = (k: string, val: string) => {
    navigator.clipboard?.writeText(val);
    setCopiedKey(k);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const savePayConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch(`/v1/sites/${siteId}/revenue/connectors/${payProvider}`, {
        method: 'PUT',
        body: JSON.stringify({ webhook_secret: paySecret.trim(), enabled: true }),
      });
      setPaySecret('');
      setNotice({
        kind: 'ok',
        text: tr(`${payProvider.toUpperCase()} revenue webhook connector saved.`, `${payProvider.toUpperCase()} 真实支付 Webhook 归因已保存启用。`),
      });
      await loadMeta();
    } catch (err: unknown) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Save failed', '保存失败') });
    }
  };

  const removePayConnector = async (provider: 'creem' | 'stripe') => {
    setNotice(null);
    try {
      await apiFetch(`/v1/sites/${siteId}/revenue/connectors/${provider}`, { method: 'DELETE' });
      setNotice({ kind: 'ok', text: tr(`${provider.toUpperCase()} connector removed.`, `${provider.toUpperCase()} 支付连接器已移除。`) });
      await loadMeta();
    } catch (err: unknown) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Remove failed', '移除失败') });
    }
  };

  const activeConn = connectors.find((c) => c.provider === payProvider);
  const webhookUrl = `${origin}/t/pay/${siteId}/${payProvider}`;
  const checkoutSnippet = `// Pass PrismUV visitor ID into ${payProvider === 'creem' ? 'Creem' : 'Stripe'} Checkout metadata\nmetadata: {\n  prism_vid: window.prismuv?.vid?.() || undefined,\n}`;

  useEffect(() => {
    if (!selectedId) return;
    apiFetch<FunnelReport>(`/v1/sites/${siteId}/funnels/${selectedId}/report?period=${period}`)
      .then((res) => setReport(res))
      .catch((err: unknown) => {
        setLoadErr((prev) => prev || (err instanceof Error ? err.message : tr('Failed to load funnel report', '加载漏斗步骤明细失败')));
      });
  }, [siteId, selectedId, period]);

  const handleCreateFunnel = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const steps = fSteps
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!fName.trim() || steps.length < 2) {
      setNotice({
        kind: 'err',
        text: tr('Funnel requires a name and at least 2 comma-separated event steps.', '漏斗至少需要填写名称及 2 个以英文逗号分隔的事件步骤。'),
      });
      return;
    }
    try {
      const res = await apiFetch<{ funnel: FunnelConfig }>(`/v1/sites/${siteId}/funnels`, {
        method: 'POST',
        body: JSON.stringify({ name: fName.trim(), steps }),
      });
      setFName('');
      setNotice({ kind: 'ok', text: tr('Funnel saved.', '漏斗已创建并实时计算。') });
      await loadMeta();
      setSelectedId(res.funnel.id);
    } catch (err: unknown) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Failed to create funnel', '创建漏斗失败') });
    }
  };

  const handleDeleteFunnel = async (fid: string) => {
    setNotice(null);
    try {
      await apiFetch(`/v1/sites/${siteId}/funnels/${fid}`, { method: 'DELETE' });
      await loadMeta();
    } catch (err: unknown) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Failed to delete funnel', '删除漏斗失败') });
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim() || !gEvent.trim()) return;
    setNotice(null);
    try {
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
      setNotice({ kind: 'ok', text: tr('Conversion goal saved.', '转化目标已添加。') });
      await loadMeta();
    } catch (err: unknown) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Failed to create goal', '添加目标失败') });
    }
  };

  const handleDeleteGoal = async (gid: string) => {
    setNotice(null);
    try {
      await apiFetch(`/v1/sites/${siteId}/goals/${gid}`, { method: 'DELETE' });
      await loadMeta();
    } catch (err: unknown) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : tr('Failed to delete goal', '删除目标失败') });
    }
  };

  const hasRevenue = connectors.length > 0 || (revSummary?.verified_revenue_usd ?? 0) > 0;
  const effectivePages = pages.length > 0 ? pages : fallbackPages;
  const hasNonRootTraffic = effectivePages.some((p) => p.path !== '/' && p.clean_uv >= 2);
  const dropoffPages = effectivePages
    .filter((p) => {
      if (p.clean_uv < 2 || p.conversion_rate !== 0) return false;
      if (/^\/(about|contact|privacy|terms|legal|reveal|sitemap)/i.test(p.path)) return false;
      if (hasNonRootTraffic && p.path === '/') return false;
      return true;
    })
    .slice(0, 3);
  const revenueTitle = tr(
    'Verified Payment Revenue Attribution & RPV (Creem / Stripe)',
    '真实支付归因与每访客收入 RPV (Creem / Stripe)'
  );

  const revenueBody = (
    <>
      <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Verified Net Revenue', '净确认收入')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-human)]">
              ${(revSummary?.verified_revenue_usd ?? 0).toFixed(2)}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Revenue / Visitor (RPV)', '每人类访客收入 RPV')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold text-[var(--spec-crawler)]">
              ${(revSummary?.rpv_usd ?? 0).toFixed(2)}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Paid Orders', '成交笔数')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold">
              {revSummary?.payments_count ?? 0}
              {(revSummary?.refunds_count ?? 0) > 0 && (
                <span className="ml-1.5 text-[11.5px] font-normal text-[var(--spec-bot)]">
                  (-{revSummary?.refunds_count} {tr('refund', '退款')})
                </span>
              )}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11.5px] text-[var(--ink-muted)]">{tr('Visitor Attributed', '成功归因率')}</div>
            <div className="font-display tabular mt-0.5 text-[1.45rem] font-bold">
              {revSummary?.attributed_pct ?? 0}%
            </div>
          </div>
        </div>

        {revSummary && revSummary.by_source.length > 0 && (
          <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)]">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2">{tr('Attributed Source', '归因来源')}</th>
                  <th className="px-3 py-2 text-right">{tr('Human UV', '人类 UV')}</th>
                  <th className="px-3 py-2 text-right">{tr('Orders', '订单')}</th>
                  <th className="px-3 py-2 text-right">{tr('Net Revenue ($)', '净收入')}</th>
                  <th className="px-4 py-2 text-right">{tr('RPV ($/UV)', '每访客收入 RPV')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {revSummary.by_source.map((row) => (
                  <tr key={row.source}>
                    <td className="px-4 py-2 font-mono font-semibold">{row.source}</td>
                    <td className="tabular px-3 py-2 text-right">{formatCompact(row.clean_uv)}</td>
                    <td className="tabular px-3 py-2 text-right">{row.payments}</td>
                    <td className="tabular px-3 py-2 text-right font-mono font-semibold text-[var(--spec-human)]">
                      ${row.revenue_usd.toFixed(2)}
                    </td>
                    <td className="tabular px-4 py-2 text-right font-mono font-semibold text-[var(--spec-crawler)]">
                      ${row.rpv_usd.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Collapsible Setup Drawer (open automatically when unconfigured) */}
        <details open={connectors.length === 0} className="group rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)]/50">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-[13px] font-semibold text-[var(--ink-primary)] [&::-webkit-details-marker]:hidden">
            <span>{tr('Configure Creem / Stripe Webhook & Checkout Visitor ID', '配置 Creem / Stripe Webhook 签名与结账归因代码')}</span>
            <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 border-t border-[var(--border-hairline)] p-4">
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[12px]">
              {(
                [
                  ['creem', tr('Creem (Alipay/MoR)', 'Creem (支持支付宝提现)')],
                  ['stripe', 'Stripe'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPayProvider(k)}
                  className={`rounded px-2.5 py-1 font-medium ${
                    payProvider === k ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-12">
              <form onSubmit={savePayConnector} className="space-y-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {tr(`1. Paste Webhook URL into ${payProvider.toUpperCase()}`, `1. 在 ${payProvider.toUpperCase()} 后台填入此 Webhook 地址`)}
                  </span>
                  {activeConn?.has_secret && (
                    <span className="rounded bg-[var(--spec-human-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--spec-human)]">
                      {tr(`Active · ${activeConn.total_events} events`, `已连通 · ${activeConn.total_events} 笔`)}
                      {activeConn.last_event_at ? ` · ${formatRelativeTime(activeConn.last_event_at, lang)}` : ''}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">{webhookUrl}</span>
                  <button type="button" onClick={() => copyText('pay-wh', webhookUrl)} className="btn-secondary shrink-0 px-2.5 py-1 text-[11px]">
                    {copiedKey === 'pay-wh' ? <Check className="h-3 w-3 text-[var(--spec-human)]" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'pay-wh' ? tr('Copied', '已复制') : tr('Copy', '复制')}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    value={paySecret}
                    onChange={(e) => setPaySecret(e.target.value)}
                    placeholder={
                      activeConn?.has_secret
                        ? tr('Enter new webhook secret to rotate...', '输入新 Webhook Signing Secret 进行轮换...')
                        : tr(`Paste ${payProvider.toUpperCase()} webhook signing secret...`, `粘贴 ${payProvider.toUpperCase()} Webhook Signing Secret...`)
                    }
                    className="min-h-[38px] min-w-[200px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 font-mono text-[12px]"
                  />
                  <button type="submit" disabled={!paySecret.trim() && !activeConn?.has_secret} className="btn-primary text-[12px]">
                    {activeConn?.has_secret ? tr('Update Secret', '更新密钥') : tr('Save Connector', '保存连接器')}
                  </button>
                  {activeConn && (
                    <ConfirmActionButton
                      compact
                      ariaLabel={tr(`Remove ${payProvider} connector`, `删除 ${payProvider} 支付连接器`)}
                      confirmLabel={tr('Remove?', '确认移除?')}
                      onConfirm={() => removePayConnector(payProvider)}
                    />
                  )}
                </div>
              </form>

              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {tr('2. Pass visitor ID at checkout', '2. 结账时附带访客 ID (实现渠道归因)')}
                  </span>
                  <button type="button" onClick={() => copyText('pay-code', checkoutSnippet)} className="btn-secondary px-2 py-1 text-[11px]">
                    {copiedKey === 'pay-code' ? <Check className="h-3 w-3 text-[var(--spec-human)]" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'pay-code' ? tr('Copied', '已复制') : tr('Copy JS', '复制')}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded border border-[var(--border-hairline)] bg-[#040812] p-3 font-mono text-[11px] leading-relaxed text-[#D8EAE7]">
                  {checkoutSnippet}
                </pre>
              </div>
            </div>
          </div>
        </details>
    </>
  );

  const revenueSection = hasRevenue ? (
    <section className="panel space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
        <div className="flex items-center gap-2">
          <DollarSign className="h-5 w-5 text-[var(--spec-human)]" />
          <div>
            <h2 className="text-[16px] font-semibold">{revenueTitle}</h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              {tr(
                'Signed Creem & Stripe webhook reconciliation deducting refunds automatically to compute Net USD RPV by source and AI engine.',
                '接收 Creem / Stripe 签名回调，自动扣除退款，直接算出 Google、ChatGPT 与各落地页的真实净收入与 RPV。'
              )}
            </p>
          </div>
        </div>
        {connectors.length > 0 && (
          <span className="rounded-full bg-[var(--spec-human-soft)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--spec-human)]">
            {connectors.map((c) => c.provider.toUpperCase()).join(' + ')} {tr('CONNECTED', '已接入')}
          </span>
        )}
      </div>
      {revenueBody}
    </section>
  ) : (
    <details className="panel group overflow-hidden">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-2.5">
          <DollarSign className="h-4 w-4 text-[var(--spec-human)]" />
          <span className="text-[14.5px] font-semibold text-[var(--ink-primary)]">{revenueTitle}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
            {tr('Optional · Not connected', '可选 · 未接入')}
          </span>
          <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
        </div>
      </summary>
      <div className="space-y-5 border-t border-[var(--border-hairline)] p-5">{revenueBody}</div>
    </details>
  );

  const funnelsSection = (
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

          <div className="flex flex-wrap items-center gap-1.5">
            {funnels.map((f) => (
              <div key={f.id} className="inline-flex items-center gap-1 overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className={`rounded px-3 py-1.5 text-[12.5px] font-medium ${
                    selectedId === f.id
                      ? 'bg-[var(--accent-ink)] text-[var(--accent-ink-fg)]'
                      : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {f.name}
                </button>
                <ConfirmActionButton
                  compact
                  ariaLabel={tr(`Delete funnel ${f.name}`, `删除漏斗 ${f.name}`)}
                  title={tr('Delete funnel', '删除漏斗')}
                  confirmLabel={tr('Del?', '删?')}
                  onConfirm={() => handleDeleteFunnel(f.id)}
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() => setShowNewFunnel((v) => !v)}
              className="btn-secondary px-2.5 py-1.5 text-[12px]"
            >
              <Plus className="h-3.5 w-3.5" />
              {showNewFunnel ? tr('Cancel', '收起') : tr('New Funnel', '新建漏斗')}
            </button>
          </div>
        </div>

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
                    <span className="font-semibold text-[var(--spec-human)]">
                      {step.from_start_pct}% {tr('total', '总转化')}
                    </span>
                    {step.step_index > 1 && (
                      <span className="text-[var(--spec-bot)]">
                        -{step.drop_off_pct}% {tr('drop', '流失')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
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

        {dropoffPages.length > 0 && (
          <div className="rounded-lg border border-amber-500/25 bg-[var(--spec-suspect-soft)]/35 p-4 text-[12.5px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--ink-primary)]">
                {tr('High-Traffic Pages With 0% Conversion (Check First)', '有访客但尚未转化的重点页面（建议优先检查按钮与首屏引导）')}
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                {tr('Visitors arrived but did not trigger your primary goal event.', '真实人类已进入这些页面，但未完成核心使用/转化动作')}
              </span>
            </div>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
              {dropoffPages.map((pg) => (
                <div key={pg.path} className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2">
                  <div className="truncate font-mono text-[12px] font-semibold text-[var(--ink-primary)]">{pg.path}</div>
                  <div className="mt-0.5 tabular text-[11.5px] text-[var(--ink-secondary)]">
                    <span className="font-semibold text-[var(--spec-human)]">{pg.clean_uv} UV</span> · 0% ·{' '}
                    {tr('dwell', '停留')} {formatDuration(pg.avg_duration_ms)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {showNewFunnel && (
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
              {tr('Save Funnel', '保存漏斗')}
            </button>
          </form>
        )}
      </section>
  );

  const goalsSection = (
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-[var(--spec-crawler)]" />
            <h2 className="text-[16px] font-semibold">{tr('Conversion Goals & Event Valuation', '自定义目标事件与价值估值')}</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowNewGoal((v) => !v)}
            className="btn-secondary px-2.5 py-1.5 text-[12px]"
          >
            <Plus className="h-3.5 w-3.5" />
            {showNewGoal ? tr('Cancel', '收起') : tr('Add Goal', '添加目标')}
          </button>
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
                <th className="px-4 py-2.5 text-right">{tr('Est. Value ($)', '估算价值')}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {goals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                    {tr('No custom goals configured yet. Add one below.', '暂未设置额外自定义转化目标，可在下方添加。')}
                  </td>
                </tr>
              ) : (
                goals.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2.5 font-semibold">{g.name}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--spec-crawler)]">{g.event_name}</td>
                    <td className="tabular px-4 py-2.5 text-right">{formatCompact(g.hits)}</td>
                    <td className="tabular px-4 py-2.5 text-right">{formatCompact(g.unique_converters)}</td>
                    <td className="tabular px-4 py-2.5 text-right font-semibold text-[var(--spec-human)]">{g.conversion_rate}%</td>
                    <td className="tabular px-4 py-2.5 text-right font-mono">${g.revenue_usd.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <ConfirmActionButton
                        compact
                        ariaLabel={tr(`Delete goal ${g.name}`, `删除目标 ${g.name}`)}
                        confirmLabel={tr('Confirm?', '确认?')}
                        onConfirm={() => handleDeleteGoal(g.id)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {showNewGoal && (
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
              {tr('Add Goal', '保存目标')}
            </button>
          </form>
        )}
      </section>
  );

  return (
    <div className="space-y-6">
      {loadErr && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-500/35 bg-[var(--spec-bot-soft)] px-4 py-2.5 text-[13px] font-medium text-[var(--spec-bot)]">
          <span>{loadErr}</span>
          <button type="button" onClick={() => void loadMeta()} className="underline">
            {tr('Retry', '重试')}
          </button>
        </div>
      )}
      {notice && (
        <div
          className={`rounded-md border px-4 py-2.5 text-[13px] font-medium ${
            notice.kind === 'ok'
              ? 'border-emerald-500/30 bg-[var(--spec-human-soft)] text-[var(--spec-human)]'
              : 'border-rose-500/30 bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]'
          }`}
        >
          {notice.text}
        </div>
      )}
      {hasRevenue ? (
        <>
          {revenueSection}
          {funnelsSection}
          {goalsSection}
        </>
      ) : (
        <>
          {funnelsSection}
          {goalsSection}
          {revenueSection}
        </>
      )}
    </div>
  );
}
