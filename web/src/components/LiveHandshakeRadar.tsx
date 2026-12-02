'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Radio } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useI18n } from '@/components/I18nProvider';

interface LiveHandshakeRadarProps {
  siteId: string;
}

export function LiveHandshakeRadar({ siteId }: LiveHandshakeRadarProps) {
  const { tr } = useI18n();
  const [connected, setConnected] = useState(false);
  const [totalEvents, setTotalEvents] = useState(0);
  const [lastSeen, setLastSeen] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await apiFetch<{ connected: boolean; total_events: number; last_event_at: string | null }>(
          `/v1/sites/${siteId}/verify-handshake`
        );
        if (!active) return;
        setConnected(res.connected);
        setTotalEvents(res.total_events);
        setLastSeen(res.last_event_at);
      } catch {}
    };
    poll();
    const timer = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [siteId]);

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {connected ? (
            <CheckCircle2 className="h-7 w-7 shrink-0 text-[var(--spec-human)]" />
          ) : (
            <Radio className="h-7 w-7 shrink-0 animate-pulse text-[var(--spec-crawler)]" />
          )}
          <div>
            <div className="text-[15px] font-semibold text-[var(--ink-primary)]">
              {connected
                ? tr(`Live telemetry received (${totalEvents} events)`, `已成功接收实时信标 (${totalEvents} 条事件)`)
                : tr('Listening for first beacon from your site...', '正在实时监听您站点的首条接入信标...')}
            </div>
            <div className="text-[13px] text-[var(--ink-secondary)]">
              {connected && lastSeen
                ? tr(`Latest hit ingested at ${new Date(lastSeen).toLocaleString()}`, `最近一次接收时间：${new Date(lastSeen).toLocaleString()}`)
                : tr('Paste the snippet into <head> and load any page to confirm handshake.', '将代码粘贴至网站 <head> 并刷新访问一次即可自动确认连通。')}
            </div>
          </div>
        </div>

        <Link href={`/app/sites/${siteId}`} className={connected ? 'btn-primary' : 'btn-secondary'}>
          {tr('Open Observatory', '进入站点观测台')}
        </Link>
      </div>
    </div>
  );
}
