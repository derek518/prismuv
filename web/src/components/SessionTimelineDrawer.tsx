'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Clock, ShieldAlert, X } from 'lucide-react';
import { apiFetch, formatDuration } from '@/lib/api';
import type { SessionTimelineResponse } from '@/lib/types';
import { useI18n } from '@/components/I18nProvider';
import { useDialogFocus } from '@/lib/useDialogFocus';

interface SessionTimelineDrawerProps {
  siteId: string;
  sessionId: string | null;
  onClose: () => void;
}

export function SessionTimelineDrawer({ siteId, sessionId, onClose }: SessionTimelineDrawerProps) {
  const { tr } = useI18n();
  const [data, setData] = useState<SessionTimelineResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useDialogFocus(Boolean(sessionId), drawerRef, onClose, true);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setLoading(true);
    setErr('');
    apiFetch<SessionTimelineResponse>(`/v1/sites/${siteId}/sessions/${encodeURIComponent(sessionId)}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((e: Error) => {
        if (active) setErr(e.message || 'Failed to load session');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [siteId, sessionId]);

  if (!sessionId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-drawer-title"
        className="flex h-full w-full max-w-xl flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[#071A21] px-5 py-4 text-[#EBF4F3]">
          <div>
            <div id="session-drawer-title" className="text-[12px] font-semibold uppercase tracking-wider text-emerald-300">
              {tr('Session Optical Audit', '会话光学行为回溯')}
            </div>
            <div className="font-mono text-[13px] font-medium text-white">{sessionId}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session drawer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#8DB2BA] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[var(--ink-muted)]">
              {tr('Loading chronological event stream...', '正在加载完整会话事件链...')}
            </div>
          ) : err ? (
            <div className="rounded-md border border-rose-500/40 bg-[var(--spec-bot-soft)] p-4 text-[13px] text-[var(--spec-bot)]">
              {err}
            </div>
          ) : data ? (
            <div className="space-y-5">
              {/* Summary Grid */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-[13px] sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">{tr('Verdict', '判定')}</div>
                  <div className="font-semibold uppercase text-[var(--ink-primary)]">
                    {data.session.verdict} ({data.session.bot_score})
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">{tr('Duration', '停留')}</div>
                  <div className="tabular font-semibold">{formatDuration(data.session.duration_ms)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">{tr('Origin', '国家/终端')}</div>
                  <div className="font-medium">
                    {data.session.country || 'XX'} · {data.session.device_type || 'desktop'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">{tr('Max Scroll', '最大滚动')}</div>
                  <div className="tabular font-semibold">{data.session.max_scroll}%</div>
                </div>
              </div>

              {/* Risk Flags */}
              {data.session.flags.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-[var(--spec-suspect-soft)] p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--spec-suspect)]">
                    <ShieldAlert className="h-4 w-4" />
                    {tr('Triggered IVT Risk Signals', '触发的风控信号')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {data.session.flags.map((f) => (
                      <span
                        key={f}
                        className="rounded border border-amber-500/40 bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-primary)]"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Chronological Events */}
              <div>
                <h4 className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-secondary)]">
                  <Clock className="h-4 w-4" />
                  {tr('Chronological Events', '时间轴事件')} ({data.events.length})
                </h4>
                <ol className="relative ml-2 space-y-4 border-l-2 border-[var(--border-hairline)] pl-5">
                  {data.events.map((ev) => (
                    <li key={ev.id} className="relative">
                      <span
                        className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-[var(--bg-surface)]"
                        style={{
                          backgroundColor:
                            ev.verdict === 'clean'
                              ? 'var(--spec-human)'
                              : ev.verdict === 'bot'
                              ? 'var(--spec-bot)'
                              : 'var(--spec-crawler)',
                        }}
                      />
                      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <span className="font-mono font-semibold text-[var(--ink-primary)]">
                            {ev.event}
                          </span>
                          <span className="tabular font-mono text-[11px] text-[var(--ink-muted)]">
                            {new Date(ev.ts).toLocaleTimeString()}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[12px] text-[var(--ink-secondary)]">
                          {ev.path}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-[var(--ink-muted)]">
                          {ev.lcp_ms != null && <span>LCP {ev.lcp_ms}ms</span>}
                          {ev.inp_ms != null && <span>INP {ev.inp_ms}ms</span>}
                          {ev.cls_score != null && <span>CLS {ev.cls_score}</span>}
                          {ev.duration_ms != null && <span>{formatDuration(ev.duration_ms)}</span>}
                        </div>
                        {Object.keys(ev.props || {}).length > 0 && (
                          <pre className="mt-2 overflow-x-auto rounded bg-[var(--bg-inset)] p-2 font-mono text-[11px] text-[var(--ink-secondary)]">
                            {JSON.stringify(ev.props)}
                          </pre>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
