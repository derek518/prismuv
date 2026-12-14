'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Pause, Play, RefreshCw } from 'lucide-react';
import { apiFetch, formatRelativeTime } from '@/lib/api';
import type { RealtimeResponse } from '@/lib/types';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useI18n } from '@/components/I18nProvider';

interface LiveTrafficMonitorProps {
  siteId: string;
  onSelectSession?: (sessionId: string) => void;
}

const VERDICT_BADGE: Record<string, string> = {
  clean: 'border-emerald-500/30 bg-[var(--spec-human-soft)] text-[var(--spec-human)]',
  crawler: 'border-sky-500/30 bg-[var(--spec-crawler-soft)] text-[var(--spec-crawler)]',
  suspect: 'border-amber-500/30 bg-[var(--spec-suspect-soft)] text-[var(--spec-suspect)]',
  bot: 'border-rose-500/30 bg-[var(--spec-bot-soft)] text-[var(--spec-bot)]',
};

export function LiveTrafficMonitor({ siteId, onSelectSession }: LiveTrafficMonitorProps) {
  const { lang, tr } = useI18n();
  const [data, setData] = useState<RealtimeResponse | null>(null);
  const [paused, setPaused] = useState(false);
  const [hoverBar, setHoverBar] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<RealtimeResponse>(`/v1/sites/${siteId}/realtime`);
      setData(res);
    } catch {}
  }, [siteId]);

  useEffect(() => {
    load();
    if (paused) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load, paused]);

  const series = data?.minute_series || [];
  const maxBar = Math.max(
    4,
    ...series.map((m) => m.clean + m.crawler + m.bot)
  );
  const activeMinute = hoverBar !== null ? series[hoverBar] : null;

  return (
    <div className="space-y-5">
      {/* Live Header + Controls */}
      <div className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              {!paused && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--spec-human)] opacity-75" />
              )}
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--spec-human)]" />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--ink-primary)]">
                {tr('30-Minute Live Optical Equalizer', '30 分钟实时光学脉冲监视器')}
              </h2>
              <p className="text-[12px] text-[var(--ink-secondary)]">
                {paused
                  ? tr('Streaming paused by operator.', '已暂停自动轮询。')
                  : tr('Auto-polling every 4s. Click any stream hit below to inspect its session timeline.', '每 4 秒自动刷新。点击下方任意实时命中即可展开完整会话轨迹。')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={load} className="btn-secondary text-[12px]">
              <RefreshCw className="h-3.5 w-3.5" />
              {tr('Refresh', '刷新')}
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="btn-secondary text-[12px]"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? tr('Resume', '继续实时') : tr('Pause', '暂停')}
            </button>
          </div>
        </div>

        {/* Hairline 4-KPI live pulse row */}
        <div className="mt-4 grid grid-cols-2 divide-x divide-[var(--border-hairline)] sm:grid-cols-4">
          <div className="pr-3">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Active Humans (30m)', '活跃真实访客 (30m)')}</div>
            <div className="font-display mt-0.5 text-[1.75rem] font-bold text-[var(--spec-human)]">
              <AnimatedNumber value={data?.active_human_uv ?? 0} />
            </div>
          </div>
          <div className="px-3">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('Clean Views (30m)', '纯净浏览 (30m)')}</div>
            <div className="font-display mt-0.5 text-[1.75rem] font-bold text-[var(--ink-primary)]">
              <AnimatedNumber value={data?.human_pv_30m ?? 0} />
            </div>
          </div>
          <div className="px-3">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('AI Crawlers (30m)', 'AI 爬虫抓取 (30m)')}</div>
            <div className="font-display mt-0.5 text-[1.75rem] font-bold text-[var(--spec-crawler)]">
              <AnimatedNumber value={data?.crawler_30m ?? 0} />
            </div>
          </div>
          <div className="pl-3">
            <div className="text-[12px] text-[var(--ink-muted)]">{tr('IVT Flagged (30m)', '拦截机器命中 (30m)')}</div>
            <div className="font-display mt-0.5 text-[1.75rem] font-bold text-[var(--spec-bot)]">
              <AnimatedNumber value={data?.blocked_30m ?? 0} />
            </div>
          </div>
        </div>

        {/* 30m Stacked Minute Equalizer */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[var(--spec-human)]" />
              {tr('Per-minute hits by verdict spectrum', '每分钟光谱脉冲分布')}
            </span>
            {activeMinute && (
              <span className="tabular font-mono text-[12px] text-[var(--ink-primary)]">
                {activeMinute.label} — {activeMinute.clean} {tr('human', '人')} · {activeMinute.crawler} AI · {activeMinute.bot} bot
              </span>
            )}
          </div>

          <div
            className="flex h-28 items-end gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5"
            onMouseLeave={() => setHoverBar(null)}
          >
            {series.length === 0 ? (
              <div className="m-auto text-[12px] text-[var(--ink-muted)]">
                {tr('Loading live pulse bars...', '正在加载分钟脉冲数据...')}
              </div>
            ) : (
              series.map((m, idx) => {
                const total = m.clean + m.crawler + m.bot;
                const hPct = total === 0 ? 4 : Math.max(10, Math.round((total / maxBar) * 100));
                const cleanShare = total ? (m.clean / total) * 100 : 100;
                const crawlerShare = total ? (m.crawler / total) * 100 : 0;
                const botShare = total ? (m.bot / total) * 100 : 0;
                return (
                  <div
                    key={m.minute}
                    onMouseEnter={() => setHoverBar(idx)}
                    className="group flex h-full flex-1 cursor-pointer flex-col justify-end"
                    title={`${m.label}: ${m.clean} clean, ${m.crawler} crawler, ${m.bot} bot`}
                  >
                    <div
                      className="flex w-full flex-col-reverse overflow-hidden rounded-t-[2px] transition-[filter,opacity] duration-300 group-hover:brightness-110"
                      style={{ height: `${hPct}%` }}
                    >
                      {total === 0 ? (
                        <div className="h-full w-full bg-[var(--border-strong)] opacity-35" />
                      ) : (
                        <>
                          {cleanShare > 0 && (
                            <div style={{ height: `${cleanShare}%`, backgroundColor: 'var(--spec-human)' }} />
                          )}
                          {crawlerShare > 0 && (
                            <div style={{ height: `${crawlerShare}%`, backgroundColor: 'var(--spec-crawler)' }} />
                          )}
                          {botShare > 0 && (
                            <div style={{ height: `${botShare}%`, backgroundColor: 'var(--spec-bot)' }} />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Live Streaming Feed */}
      <div className="panel overflow-hidden">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h3 className="text-[15px] font-semibold text-[var(--ink-primary)]">
            {tr('Live Telemetry Stream (24h Recent Events)', '实时信标事件流')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">{tr('When', '时间')}</th>
                <th className="px-4 py-2.5">{tr('Verdict', '光学判定')}</th>
                <th className="px-4 py-2.5">{tr('Event', '事件')}</th>
                <th className="px-4 py-2.5">{tr('Path', '页面路径')}</th>
                <th className="px-4 py-2.5">{tr('Origin', '来源')}</th>
                <th className="px-4 py-2.5">{tr('Client', '终端')}</th>
                <th className="px-4 py-2.5 text-right">{tr('Bot Score', '风险分')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {(data?.recent_events || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--ink-muted)]">
                    {tr('No recent hits captured yet.', '暂无最近事件记录。')}
                  </td>
                </tr>
              ) : (
                (data?.recent_events || []).map((ev) => (
                  <tr
                    key={ev.id}
                    tabIndex={ev.session_id ? 0 : undefined}
                    onClick={() => ev.session_id && onSelectSession?.(ev.session_id)}
                    onKeyDown={(e) => {
                      if (ev.session_id && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectSession?.(ev.session_id);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-inset)]"
                  >
                    <td className="tabular whitespace-nowrap px-4 py-2.5 text-[var(--ink-muted)]">
                      {formatRelativeTime(ev.ts, lang)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          VERDICT_BADGE[ev.verdict] || VERDICT_BADGE.clean
                        }`}
                      >
                        {ev.verdict}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-[var(--ink-primary)]">
                      {ev.event}
                    </td>
                    <td className="max-w-[240px] truncate px-4 py-2.5 font-mono text-[12px] text-[var(--ink-primary)]">
                      {ev.path}
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[var(--ink-secondary)]">
                      {ev.country} · {ev.source}
                    </td>
                    <td className="px-4 py-2.5 text-[12px] text-[var(--ink-secondary)]">
                      {ev.browser} / {ev.os}
                    </td>
                    <td className="tabular px-4 py-2.5 text-right font-mono font-semibold text-[var(--ink-primary)]">
                      {ev.bot_score}
                    </td>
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
