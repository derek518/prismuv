'use client';

import React, { useId, useMemo, useState } from 'react';
import type { ReleasePin, TimeseriesBucket } from '@/lib/types';
import { formatCompact } from '@/lib/api';

interface DualTrackPrismChartProps {
  buckets: TimeseriesBucket[];
  releases?: ReleasePin[];
  height?: number;
  showSpectrumControls?: boolean;
  forcePrismSplit?: boolean;
}

export function DualTrackPrismChart({
  buckets,
  releases = [],
  height = 290,
  showSpectrumControls = true,
  forcePrismSplit = true,
}: DualTrackPrismChartProps) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [layers, setLayers] = useState({
    human: true,
    crawler: true,
    suspect: true,
    bot: true,
  });

  const width = 920;
  const padL = 46;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const safeBuckets = useMemo(() => {
    if (buckets.length > 0) return buckets;
    return [
      { bucket: '1', label: '00:00', total_pv: 0, clean_pv: 0, clean_uv: 0, crawler_pv: 0, suspect_pv: 0, bot_pv: 0 },
      { bucket: '2', label: '12:00', total_pv: 0, clean_pv: 0, clean_uv: 0, crawler_pv: 0, suspect_pv: 0, bot_pv: 0 },
    ];
  }, [buckets]);

  const maxVal = useMemo(() => {
    let m = 10;
    for (const b of safeBuckets) {
      const cap = Math.max(b.total_pv, b.clean_pv, b.crawler_pv, b.suspect_pv, b.bot_pv);
      if (cap > m) m = cap;
    }
    return Math.ceil(m * 1.12);
  }, [safeBuckets]);

  const xAt = (idx: number) => {
    if (safeBuckets.length <= 1) return padL + plotW / 2;
    return padL + (idx / (safeBuckets.length - 1)) * plotW;
  };
  const yAt = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;

  const buildPath = (getter: (b: TimeseriesBucket) => number) =>
    safeBuckets
      .map((b, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(getter(b)).toFixed(1)}`)
      .join(' ');

  const rawPath = buildPath((b) => b.total_pv);
  const humanPath = buildPath((b) => b.clean_pv);
  const crawlerPath = buildPath((b) => b.crawler_pv);
  const botPath = buildPath((b) => b.bot_pv);

  const humanAreaPath = useMemo(() => {
    if (!safeBuckets.length) return '';
    return `${humanPath} L ${xAt(safeBuckets.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  }, [humanPath, safeBuckets.length, plotH]);

  const noiseDeltaPath = useMemo(() => {
    if (!safeBuckets.length) return '';
    const top = safeBuckets.map((b, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(b.total_pv).toFixed(1)}`).join(' ');
    const bot = [...safeBuckets]
      .reverse()
      .map((b, revI) => {
        const origIdx = safeBuckets.length - 1 - revI;
        return `L ${xAt(origIdx).toFixed(1)} ${yAt(b.clean_pv).toFixed(1)}`;
      })
      .join(' ');
    return `${top} ${bot} Z`;
  }, [safeBuckets]);

  // Map release timestamps onto closest bucket index
  const releaseMarkers = useMemo(() => {
    if (!releases.length || safeBuckets.length < 2) return [];
    const times = safeBuckets.map((b) => Date.parse(b.bucket));
    return releases
      .map((rel) => {
        const rt = Date.parse(rel.deployed_at);
        if (Number.isNaN(rt)) return null;
        let bestIdx = 0;
        let bestDiff = Infinity;
        times.forEach((t, i) => {
          if (!Number.isNaN(t)) {
            const d = Math.abs(t - rt);
            if (d < bestDiff) {
              bestDiff = d;
              bestIdx = i;
            }
          }
        });
        return { ...rel, idx: bestIdx };
      })
      .filter((r): r is ReleasePin & { idx: number } => r !== null);
  }, [releases, safeBuckets]);

  const activeIdx = hoverIdx !== null ? hoverIdx : safeBuckets.length - 1;
  const activeBucket = safeBuckets[Math.min(Math.max(0, activeIdx), safeBuckets.length - 1)];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxVal * ratio));
  const labelStep = Math.max(1, Math.floor(safeBuckets.length / 6));

  return (
    <div className="w-full">
      {showSpectrumControls && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-3 text-[13px] font-medium">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
              <span className="inline-block h-[2px] w-4 border-t-2 border-dashed border-[var(--ink-muted)]" />
              Raw Envelope
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={layers.human}
                onChange={(e) => setLayers((p) => ({ ...p, human: e.target.checked }))}
                className="accent-[var(--spec-human)]"
              />
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--spec-human)' }} />
              Human Clean
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={layers.crawler}
                onChange={(e) => setLayers((p) => ({ ...p, crawler: e.target.checked }))}
                className="accent-[var(--spec-crawler)]"
              />
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--spec-crawler)' }} />
              AI & Search Crawlers
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={layers.bot}
                onChange={(e) => setLayers((p) => ({ ...p, bot: e.target.checked }))}
                className="accent-[var(--spec-bot)]"
              />
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--spec-bot)' }} />
              Bots & IVT
            </label>
          </div>

          <div className="tabular text-[13px] text-[var(--ink-secondary)]">
            {activeBucket && (
              <span>
                <strong className="text-[var(--ink-primary)]">{activeBucket.label}</strong> · Raw{' '}
                <strong className="text-[var(--ink-primary)]">{formatCompact(activeBucket.total_pv)}</strong> · Clean{' '}
                <strong style={{ color: 'var(--spec-human)' }}>{formatCompact(activeBucket.clean_pv)}</strong> · Bot{' '}
                <strong style={{ color: 'var(--spec-bot)' }}>{formatCompact(activeBucket.bot_pv)}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`humanGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--spec-human)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--spec-human)" stopOpacity="0.01" />
            </linearGradient>
            <pattern
              id={`noiseHatch-${uid}`}
              width="7"
              height="7"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="7" stroke="var(--spec-bot)" strokeWidth="1.2" strokeOpacity="0.18" />
            </pattern>
          </defs>

          {/* Horizontal Y gridlines */}
          {yTicks.map((tv) => {
            const y = yAt(tv);
            return (
              <g key={tv}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="tabular"
                  fill="var(--ink-muted)"
                  fontSize="11.5"
                >
                  {formatCompact(tv)}
                </text>
              </g>
            );
          })}

          {/* Noise delta hatch (only when prism split is active) */}
          {forcePrismSplit && layers.human && (
            <path d={noiseDeltaPath} fill={`url(#noiseHatch-${uid})`} />
          )}

          {/* Raw Total Envelope */}
          <path
            d={rawPath}
            fill="none"
            stroke="var(--ink-muted)"
            strokeWidth="1.6"
            strokeDasharray="5 4"
            strokeOpacity={forcePrismSplit ? 0.8 : 0.95}
          />

          {/* Human Clean Area + Line */}
          {forcePrismSplit && layers.human && (
            <>
              <path d={humanAreaPath} fill={`url(#humanGrad-${uid})`} />
              <path d={humanPath} fill="none" stroke="var(--spec-human)" strokeWidth="2.4" strokeLinejoin="round" />
            </>
          )}

          {/* AI Crawlers Line */}
          {forcePrismSplit && layers.crawler && (
            <path d={crawlerPath} fill="none" stroke="var(--spec-crawler)" strokeWidth="1.75" strokeLinejoin="round" />
          )}

          {/* Bots Line */}
          {forcePrismSplit && layers.bot && (
            <path d={botPath} fill="none" stroke="var(--spec-bot)" strokeWidth="1.75" strokeLinejoin="round" />
          )}

          {/* Release Deploy Pins */}
          {releaseMarkers.map((rel) => {
            const rx = xAt(rel.idx);
            const nearRight = rel.idx >= safeBuckets.length - 2;
            return (
              <g key={rel.release_tag + rel.idx}>
                <line
                  x1={rx}
                  y1={padT}
                  x2={rx}
                  y2={padT + plotH}
                  stroke="var(--spec-crawler)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  strokeOpacity="0.65"
                />
                <circle cx={rx} cy={padT + 4} r="3.5" fill="var(--spec-crawler)" />
                <text
                  x={nearRight ? rx - 7 : rx + 7}
                  y={padT + 8}
                  textAnchor={nearRight ? 'end' : 'start'}
                  fontSize="11"
                  fontWeight="600"
                  fill="var(--spec-crawler)"
                >
                  {rel.release_tag}
                </text>
              </g>
            );
          })}

          {/* X-axis tick labels */}
          {safeBuckets.map((b, i) => {
            if (i % labelStep !== 0 && i !== safeBuckets.length - 1) return null;
            return (
              <text
                key={b.bucket + i}
                x={xAt(i)}
                y={height - 10}
                textAnchor="middle"
                className="tabular"
                fill="var(--ink-muted)"
                fontSize="11.5"
              >
                {b.label}
              </text>
            );
          })}

          {/* Interactive Hover Crosshair */}
          {hoverIdx !== null && activeBucket && (
            <g>
              <line
                x1={xAt(hoverIdx)}
                y1={padT}
                x2={xAt(hoverIdx)}
                y2={padT + plotH}
                stroke="var(--ink-primary)"
                strokeWidth="1"
                strokeOpacity="0.35"
              />
              <circle cx={xAt(hoverIdx)} cy={yAt(activeBucket.total_pv)} r="4" fill="var(--ink-primary)" />
              {forcePrismSplit && layers.human && (
                <circle cx={xAt(hoverIdx)} cy={yAt(activeBucket.clean_pv)} r="4.5" fill="var(--spec-human)" />
              )}
              {forcePrismSplit && layers.bot && (
                <circle cx={xAt(hoverIdx)} cy={yAt(activeBucket.bot_pv)} r="4" fill="var(--spec-bot)" />
              )}
            </g>
          )}

          {/* Invisible hit columns for smooth pointer tracking */}
          {safeBuckets.map((b, i) => {
            const colW = plotW / Math.max(safeBuckets.length - 1, 1);
            const cx = xAt(i) - colW / 2;
            return (
              <rect
                key={`hit-${i}`}
                x={Math.max(padL, cx)}
                y={padT}
                width={colW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>

        {hoverIdx !== null && activeBucket && (
          <div
            className="pointer-events-none absolute top-2 z-20 hidden w-56 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 text-[13px] shadow-[var(--shadow-hud)] sm:block"
            style={{
              left: hoverIdx > safeBuckets.length / 2 ? '16px' : undefined,
              right: hoverIdx <= safeBuckets.length / 2 ? '16px' : undefined,
            }}
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-[var(--border-hairline)] pb-1 font-semibold">
              <span>{activeBucket.label}</span>
              <span className="tabular text-[var(--ink-muted)]">Raw {formatCompact(activeBucket.total_pv)}</span>
            </div>
            <div className="space-y-1 tabular">
              <div className="flex justify-between">
                <span style={{ color: 'var(--spec-human)' }}>Human Clean</span>
                <span className="font-semibold">{formatCompact(activeBucket.clean_pv)} ({formatCompact(activeBucket.clean_uv)} UV)</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--spec-crawler)' }}>AI & Search</span>
                <span className="font-semibold">{formatCompact(activeBucket.crawler_pv)}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--spec-suspect)' }}>Suspect</span>
                <span className="font-semibold">{formatCompact(activeBucket.suspect_pv)}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--spec-bot)' }}>Blocked Bots</span>
                <span className="font-semibold">{formatCompact(activeBucket.bot_pv)}</span>
              </div>
            </div>
            {activeBucket.top_signal && activeBucket.bot_pv > 0 && (
              <div className="mt-2 border-t border-[var(--border-hairline)] pt-1.5 text-[12px] text-[var(--ink-secondary)]">
                Signal: {activeBucket.top_signal}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
