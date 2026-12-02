'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Radio } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface LiveHandshakeRadarProps {
  siteId: string;
}

export function LiveHandshakeRadar({ siteId }: LiveHandshakeRadarProps) {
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
                ? `Live telemetry received (${totalEvents} events)`
                : 'Listening for first beacon from your site...'}
            </div>
            <div className="text-[13px] text-[var(--ink-secondary)]">
              {connected && lastSeen
                ? `Latest hit ingested at ${new Date(lastSeen).toLocaleString()}`
                : 'Paste the snippet into <head> and load one page to verify delivery automatically.'}
            </div>
          </div>
        </div>

        <Link href={`/app/sites/${siteId}`} className={connected ? 'btn-primary' : 'btn-secondary'}>
          {connected ? 'Open Site Observatory' : 'Open Observatory'}
        </Link>
      </div>
    </div>
  );
}
