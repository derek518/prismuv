'use client';

import React from 'react';
import { Download, FileText, ShieldCheck } from 'lucide-react';
import { AdGuardSimulator } from '@/components/AdGuardSimulator';
import { useI18n } from '@/components/I18nProvider';
import { formatCompact, ivtEvidenceExportUrl } from '@/lib/api';
import { localizeIvtSignal } from '@/lib/localize-ui';
import type {
  AdGuardMode,
  AdGuardSimulation,
  PeriodKey,
  QualityResponse,
  SiteConfig,
  SiteOverviewResponse,
} from '@/lib/types';

interface SiteIvtTabProps {
  site: SiteConfig;
  period?: PeriodKey;
  overview: SiteOverviewResponse | null;
  quality: QualityResponse | null;
  sim: AdGuardSimulation | null;
  onModeSaved: (mode: AdGuardMode) => void;
  onSelectSession: (sessionId: string) => void;
}

export function SiteIvtTab({
  site,
  period = '7d',
  overview,
  quality,
  sim,
  onModeSaved,
  onSelectSession,
}: SiteIvtTabProps) {
  const { lang, tr } = useI18n();

  return (
    <div className="space-y-6">
      <div className="panel grid grid-cols-2 divide-y divide-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Optical Purity', '流量纯净度')}</div>
          <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold text-[var(--spec-human)]">
            {overview?.purity_pct ?? 100}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Clean Human Hits', '干净人类 PV')}</div>
          <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold">
            {formatCompact(quality?.verdicts.clean ?? overview?.clean_pv ?? 0)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Suspect Proxies', '灰产可疑代理')}</div>
          <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold text-[var(--spec-suspect)]">
            {formatCompact(quality?.verdicts.suspect ?? overview?.suspect_pv ?? 0)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[12px] text-[var(--ink-muted)]">{tr('Confirmed Bots', '确认拦截机器')}</div>
          <div className="font-display tabular mt-0.5 text-[1.5rem] font-bold text-[var(--spec-bot)]">
            {formatCompact(quality?.verdicts.bot ?? overview?.bot_pv ?? 0)}
          </div>
        </div>
      </div>

      {sim && (
        <AdGuardSimulator
          siteId={site.site_id}
          currentMode={site.adguard_mode}
          simulation={sim}
          onModeSaved={onModeSaved}
        />
      )}

      {/* AdSense IVT Compliance & Anomaly Evidence Pack */}
      <div className="panel space-y-3 border border-emerald-500/30 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--spec-human)]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{tr('AdSense Compliance & Appeal Evidence Pack', 'AdSense 无效流量自查与辅助申诉取证包')}</span>
            </div>
            <h2 className="text-[15.5px] font-semibold text-[var(--ink-primary)]">
              {tr('Export Non-Human ASNs, Burst /24 Clusters & Protected Mediapartners Logs', '一键导出机房 ASN Top 分布、高爆发 /24 网段与 AdSense 爬虫放行日志')}
            </h2>
            <p className="text-[12.5px] text-[var(--ink-secondary)]">
              {tr(
                'Self-audit diagnostic report summarizing blocked bot spikes, hourly anomaly windows, and verified Mediapartners-Google exemptions across the selected window (zero plaintext IPs).',
                '自动汇总所选周期内的异常峰值时段、高风险 ASN、封禁网段指纹与 Mediapartners-Google 保护记录（脱敏无明文 IP），供站长排查异常来源页面或提交申诉作辅助举证。'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['md', tr('Markdown Report (.md)', 'Markdown 取证报告')],
                ['csv', tr('CSV Ledger (.csv)', 'CSV 举证明细表')],
                ['json', tr('JSON Payload (.json)', '原始 JSON 取证包')],
              ] as const
            ).map(([fmt, lbl]) => (
              <a
                key={fmt}
                href={ivtEvidenceExportUrl(site.site_id, period, fmt)}
                download
                className="btn-secondary min-h-[38px] text-[12px]"
              >
                {fmt === 'md' ? <FileText className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                <span>{lbl}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel space-y-3 p-5">
          <h2 className="text-[15.5px] font-semibold">{tr('Bot Score Distribution', '风险评分分布直方图')}</h2>
          {(quality?.histogram || []).length === 0 ? (
            <div className="py-6 text-[13px] text-[var(--ink-muted)]">
              {tr('No score buckets recorded in this window yet.', '当前窗口暂无风险评分分布记录。')}
            </div>
          ) : (
            (quality?.histogram || []).map((h) => {
              const maxH = Math.max(1, ...(quality?.histogram || []).map((x) => x.count));
              const bandStart = Number.parseInt(String(h.band).split('-')[0], 10);
              const barClass =
                Number.isFinite(bandStart) && bandStart >= 70
                  ? 'bg-[var(--spec-bot)]'
                  : Number.isFinite(bandStart) && bandStart >= 30
                    ? 'bg-[var(--spec-suspect)]'
                    : 'bg-[var(--spec-human)]';
              return (
                <div key={h.band} className="space-y-1 text-[12.5px]">
                  <div className="flex justify-between">
                    <span className="font-mono font-medium">{h.band} pts</span>
                    <span className="tabular font-semibold">{h.count}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                    <div
                      className={`h-full rounded-full ${barClass}`}
                      style={{ width: `${Math.round((h.count / maxH) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="panel space-y-3 p-5">
          <h2 className="text-[15.5px] font-semibold">{tr('Triggered IVT Signals', '命中的机器识别特征')}</h2>
          {(quality?.signals || []).length === 0 ? (
            <div className="py-6 text-[13px] text-[var(--ink-muted)]">{tr('No risk signals triggered.', '暂无高风险信号触发。')}</div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
              {(quality?.signals || []).map((s) => (
                <div key={s.bit} className="flex items-center justify-between py-2">
                  <span>{localizeIvtSignal(s.label, lang)}</span>
                  <span className="tabular font-mono font-semibold text-[var(--spec-suspect)]">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-[15.5px] font-semibold">
            {tr('Suspicious & Blocked Sessions (Click row to audit)', '高风险可疑会话列表（点击回溯详情）')}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">Session</th>
                <th className="px-4 py-2.5">{tr('Entry Path', '入口页面')}</th>
                <th className="px-4 py-2.5">{tr('Signals', '风险特征')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Score', '评分')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {(quality?.suspicious_sessions || []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[var(--ink-muted)]">
                    {tr('No suspicious sessions flagged in this period.', '当前时段无异常高风险会话。')}
                  </td>
                </tr>
              ) : (
                (quality?.suspicious_sessions || []).map((s) => (
                  <tr
                    key={s.session_id}
                    tabIndex={0}
                    onClick={() => onSelectSession(s.session_id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSession(s.session_id);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-inset)]"
                  >
                    <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--spec-crawler)]">{s.session_id}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px]">
                      <span className="break-words [overflow-wrap:anywhere]">{s.entry_page}</span>
                      <span className="ml-1.5 inline-block rounded bg-[var(--bg-inset)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                        {s.country}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[var(--ink-secondary)]">
                      {s.flags.map((f) => localizeIvtSignal(f, lang)).join(' · ')}
                    </td>
                    <td className="tabular px-4 py-2.5 text-right font-mono font-bold text-[var(--spec-bot)]">{s.bot_score}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
