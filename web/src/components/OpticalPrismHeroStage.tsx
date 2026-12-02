'use client';

import React, { useState } from 'react';
import type { DemoPayload } from '@/lib/types';
import { formatCompact } from '@/lib/api';
import { DualTrackPrismChart } from './DualTrackPrismChart';
import { OpticalPurityBar } from './OpticalPurityBar';

interface OpticalPrismHeroStageProps {
  demo: DemoPayload;
}

export function OpticalPrismHeroStage({ demo }: OpticalPrismHeroStageProps) {
  const [prismSplit, setPrismSplit] = useState(true);
  const [focusBand, setFocusBand] = useState<'all' | 'human' | 'crawler' | 'bot'>('all');

  const { summary, timeseries, releases } = demo;

  const displayedCount =
    focusBand === 'human'
      ? summary.clean_uv
      : focusBand === 'crawler'
      ? summary.crawler_pv
      : focusBand === 'bot'
      ? summary.bot_pv + summary.suspect_pv
      : summary.clean_uv;

  const focusLabel =
    focusBand === 'human'
      ? 'Verified Human UV'
      : focusBand === 'crawler'
      ? 'AI & Search Crawlers'
      : focusBand === 'bot'
      ? 'Filtered Suspect & Bot Hits'
      : prismSplit
      ? 'Verified Human UV (24h)'
      : 'Unfiltered Raw Requests (24h)';

  return (
    <div className="panel w-full overflow-hidden">
      <div className="prism-hairline w-full" />

      {/* Top Instrument Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink-primary)]">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--spec-human)]" />
            <span>{demo.site.domain}</span>
          </div>
          <span className="text-[13px] text-[var(--ink-secondary)]">Optical Telemetry Stream · 24h</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive Raw vs Prism Split Control */}
          <div
            role="group"
            aria-label="Optical dispersion filter"
            className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5 text-[13px]"
          >
            <button
              type="button"
              onClick={() => setPrismSplit(false)}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                !prismSplit
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Raw Stream
            </button>
            <button
              type="button"
              onClick={() => setPrismSplit(true)}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                prismSplit
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Prism Split
            </button>
          </div>
        </div>
      </div>

      {/* Architectural Metric Readout Row */}
      <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] border-b border-[var(--border-hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <button
          type="button"
          onClick={() => setFocusBand('all')}
          className="px-5 py-4 text-left transition-colors hover:bg-[var(--bg-inset)]"
        >
          <div className="text-[13px] text-[var(--ink-secondary)]">{focusLabel}</div>
          <div className="mt-1 font-display text-[1.625rem] font-bold tabular text-[var(--ink-primary)]">
            {prismSplit ? formatCompact(displayedCount) : formatCompact(summary.raw_pv)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusBand('human')}
          className="px-5 py-4 text-left transition-colors hover:bg-[var(--bg-inset)]"
        >
          <div className="text-[13px] text-[var(--ink-secondary)]">Optical Purity</div>
          <div className="mt-1 flex items-center gap-3">
            <span className="font-display text-[1.625rem] font-bold tabular" style={{ color: 'var(--spec-human)' }}>
              {summary.purity_pct}%
            </span>
          </div>
          <div className="mt-2">
            <OpticalPurityBar
              clean={summary.clean_pv}
              crawler={summary.crawler_pv}
              suspect={summary.suspect_pv}
              bot={summary.bot_pv}
              height={5}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusBand('crawler')}
          className="px-5 py-4 text-left transition-colors hover:bg-[var(--bg-inset)]"
        >
          <div className="text-[13px] text-[var(--ink-secondary)]">AI & Search Crawls</div>
          <div className="mt-1 font-display text-[1.625rem] font-bold tabular" style={{ color: 'var(--spec-crawler)' }}>
            {formatCompact(summary.edge_ai_crawls)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusBand('bot')}
          className="px-5 py-4 text-left transition-colors hover:bg-[var(--bg-inset)]"
        >
          <div className="text-[13px] text-[var(--ink-secondary)]">Shielded IVT Hits</div>
          <div className="mt-1 font-display text-[1.625rem] font-bold tabular" style={{ color: 'var(--spec-bot)' }}>
            {formatCompact(summary.bot_pv + summary.suspect_pv)}
          </div>
        </button>
      </div>

      {/* Main Optical Chart Stage */}
      <div className="px-4 py-5 sm:px-6">
        <DualTrackPrismChart
          buckets={timeseries}
          releases={releases}
          height={270}
          showSpectrumControls={true}
          forcePrismSplit={prismSplit}
        />
      </div>
    </div>
  );
}
